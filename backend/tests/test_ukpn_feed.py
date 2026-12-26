"""Reading UK Power Networks' feed. The records are cut-down copies of real ones."""

from datetime import UTC, datetime

from app.importer.ukpn import parse_feed


def fault(**overrides: object) -> dict:
    return {
        "incidentreference": "INCD-1",
        "powercuttype": "Unplanned",
        "creationdatetime": "2026-12-26T13:31:26.007",
        "receiveddate": "2026-12-26T13:30:00",
        "restoreddatetime": None,
        "estimatedrestorationdate": "2026-12-27T03:00:00",
        "postcodesaffected": "HP22 5",
        "geopoint": {"lon": -0.7042, "lat": 51.69592},
    } | overrides


def group(**overrides: object) -> dict:
    return {
        "incidentreference": "MULT-1",
        "powercuttype": "Multiple",
        "creationdatetime": "0001-01-01T00:00:00",
        "restoredincidents": None,
        "unplannedincidents": "INCD-1;INCD-2",
        "geopoint": {"lon": -0.18639, "lat": 51.51058},
    } | overrides


def test_reads_an_ongoing_outage():
    [outage] = parse_feed([fault()])
    assert outage.source_ref == "INCD-1"
    assert (outage.lat, outage.lng) == (51.69592, -0.7042)
    assert outage.status == "ongoing"
    assert outage.area_label == "HP22 5"
    # The earlier of when it was received and created.
    assert outage.started_at == datetime(2026, 12, 26, 13, 30, tzinfo=UTC)
    assert outage.estimated_restore_at == datetime(2026, 12, 27, 3, tzinfo=UTC)
    assert outage.restored_at is None


def test_reads_a_restored_outage():
    [outage] = parse_feed(
        [fault(powercuttype="Restored", restoreddatetime="2026-12-26T15:36:07.323")]
    )
    assert outage.status == "restored"
    assert outage.restored_at == datetime(2026, 12, 26, 15, 36, 7, 323000, tzinfo=UTC)


def test_treats_times_as_uk_clock_time():
    summer = "2026-07-01T12:00:00"
    [outage] = parse_feed([fault(creationdatetime=summer, receiveddate=summer)])
    assert outage.started_at == datetime(2026, 7, 1, 11, tzinfo=UTC)


def test_uses_a_groups_location_without_adding_the_group():
    outages = parse_feed([group(), fault(geopoint=None)])
    assert [o.source_ref for o in outages] == ["INCD-1"]
    assert (outages[0].lat, outages[0].lng) == (51.51058, -0.18639)


def test_prefers_an_outages_own_location():
    [outage] = parse_feed([group(), fault()])
    assert outage.lat == 51.69592


def test_skips_what_it_cannot_show_and_keeps_the_rest():
    outages = parse_feed(
        [
            fault(incidentreference="no-place", geopoint=None),
            fault(incidentreference="no-date", creationdatetime="soon"),
            fault(incidentreference="planned", powercuttype="Planned"),
            fault(incidentreference="no-restored-time", powercuttype="Restored"),
            fault(incidentreference="good"),
        ]
    )
    assert [o.source_ref for o in outages] == ["good"]


def test_shortens_long_postcode_lists():
    [outage] = parse_feed([fault(postcodesaffected="N17 0;N17 7;N17 8;N18 2;N18 1")])
    assert outage.area_label == "N17 0, N17 7, N17 8 and 2 more"
