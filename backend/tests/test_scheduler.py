"""Unit tests for the APScheduler background tracker sync module."""
import scheduler


def test_scheduler_disabled_by_default(monkeypatch):
    monkeypatch.setenv("TRACKER_SYNC_ENABLED", "false")
    scheduler.stop_scheduler()
    assert scheduler.is_enabled() is False
    assert scheduler.start_scheduler() is None
    status = scheduler.get_scheduler_status()
    assert status["enabled"] is False
    assert status["running"] is False
    assert status["next_run_time"] is None


def test_scheduler_starts_and_stops_cleanly(monkeypatch):
    monkeypatch.setenv("TRACKER_SYNC_ENABLED", "true")
    monkeypatch.setenv("TRACKER_SYNC_INTERVAL_MINUTES", "30")
    monkeypatch.setenv("TRACKER_SOURCE", "mock")
    try:
        sched = scheduler.start_scheduler()
        assert sched is not None
        status = scheduler.get_scheduler_status()
        assert status["enabled"] is True
        assert status["running"] is True
        assert status["interval_minutes"] == 30
        assert status["source"] == "mock"
        assert status["next_run_time"] is not None
    finally:
        scheduler.stop_scheduler()

    after = scheduler.get_scheduler_status()
    assert after["running"] is False
