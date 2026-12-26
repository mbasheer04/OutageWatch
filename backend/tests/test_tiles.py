import pytest

from app.cache.tiles import MAX_ZOOM, Tile, area_of, tile_at, tiles_covering, zoom_for
from app.schemas import BoundingBox

LONDON = BoundingBox(min_lng=-0.5, min_lat=51.3, max_lng=0.2, max_lat=51.7)


def test_matches_standard_map_tile_numbers():
    assert tile_at(51.5074, -0.1278, 10) == Tile(10, 511, 340)


def test_covers_the_whole_box():
    tiles = tiles_covering(LONDON)
    area = area_of(tiles)
    assert area.min_lng <= LONDON.min_lng and area.max_lng >= LONDON.max_lng
    assert area.min_lat <= LONDON.min_lat and area.max_lat >= LONDON.max_lat
    assert len(tiles) <= 81


def test_a_small_pan_reuses_most_tiles():
    moved = LONDON.model_copy(update={"min_lng": -0.45, "max_lng": 0.25})
    before, after = set(tiles_covering(LONDON)), set(tiles_covering(moved))
    assert len(before & after) >= len(after) / 2


def test_zoom_stays_in_range():
    world = BoundingBox(min_lng=-180, min_lat=-90, max_lng=180, max_lat=90)
    point = BoundingBox(min_lng=0, min_lat=0, max_lng=0, max_lat=0)
    assert len(tiles_covering(world)) <= 81
    assert zoom_for(point) == MAX_ZOOM


@pytest.mark.parametrize(("lat", "lng"), [(90, 180), (-90, -180), (0, 0), (51.5, -0.1)])
def test_every_point_is_inside_its_own_tile(lat: float, lng: float):
    for z in range(MAX_ZOOM + 1):
        assert area_of([tile_at(lat, lng, z)]).contains(lat, lng)
