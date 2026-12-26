"""Splits the map into a fixed grid of tiles, so different users can share cached results.

Uses the same z/x/y numbering as map images: zoom 0 is one tile covering the
world, and each zoom level splits every tile into four.
"""

from math import asinh, atan, degrees, floor, log2, pi, radians, sinh, tan
from typing import NamedTuple

from app.schemas import BoundingBox

# The smallest tiles, about 1.5 km across in London.
MAX_ZOOM = 14

# Aim for a view up to this many tiles wide. Whole tiles are sent, so more tiles
# means less sent from outside the view, but more to look up.
TILES_ACROSS = 8

# The map projection stops here. Anything nearer a pole goes in the edge row.
_MAX_LAT = 85.05112878

# Tile edges are rounded slightly, so ask for a hair more than the exact area.
_EDGE_DEGREES = 1e-9


class Tile(NamedTuple):
    z: int
    x: int
    y: int


def _project(lat: float, lng: float) -> tuple[float, float]:
    """Position on the flat world map, from (0, 0) top left to (1, 1) bottom right."""
    lat = min(max(lat, -_MAX_LAT), _MAX_LAT)
    return (lng + 180) / 360, (1 - asinh(tan(radians(lat))) / pi) / 2


def _lat_of_edge(y: int, z: int) -> float:
    """Latitude of the top edge of row y."""
    return degrees(atan(sinh(pi * (1 - 2 * y / 2**z))))


def tile_at(lat: float, lng: float, z: int) -> Tile:
    count = 2**z
    x, y = _project(lat, lng)
    return Tile(z, min(max(int(x * count), 0), count - 1), min(max(int(y * count), 0), count - 1))


def zoom_for(bbox: BoundingBox) -> int:
    """The zoom level where the box is up to TILES_ACROSS tiles wide and tall.

    Depends only on the size of the box, so panning keeps using the same grid.
    """
    left, top = _project(bbox.max_lat, bbox.min_lng)
    right, bottom = _project(bbox.min_lat, bbox.max_lng)
    size = max(right - left, bottom - top, 1e-9)
    return min(max(floor(log2(TILES_ACROSS / size)), 0), MAX_ZOOM)


def tiles_covering(bbox: BoundingBox) -> list[Tile]:
    """Every tile the box touches, all at one zoom level."""
    z = zoom_for(bbox)
    first = tile_at(bbox.max_lat, bbox.min_lng, z)
    last = tile_at(bbox.min_lat, bbox.max_lng, z)
    return [
        Tile(z, x, y)
        for x in range(first.x, last.x + 1)
        for y in range(first.y, last.y + 1)
    ]


def area_of(tiles: list[Tile]) -> BoundingBox:
    """The smallest box containing all the tiles, which must share a zoom level."""
    z = tiles[0].z
    count = 2**z
    left, right = min(t.x for t in tiles), max(t.x for t in tiles) + 1
    top, bottom = min(t.y for t in tiles), max(t.y for t in tiles) + 1
    return BoundingBox(
        min_lng=max(left / count * 360 - 180 - _EDGE_DEGREES, -180),
        max_lng=min(right / count * 360 - 180 + _EDGE_DEGREES, 180),
        # The top and bottom rows stretch to the poles.
        max_lat=90 if top == 0 else _lat_of_edge(top, z) + _EDGE_DEGREES,
        min_lat=-90 if bottom == count else _lat_of_edge(bottom, z) - _EDGE_DEGREES,
    )
