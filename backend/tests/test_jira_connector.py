"""Integration tests for JiraConnector and MockConnector against the local sandbox."""
import models  # noqa: F401
from tracker_connector import JiraConnector, MockConnector, sync_tracker
from tests.jira_sandbox import start_jira_sandbox


def test_jira_connector_fetches_and_maps_statuses(monkeypatch, db_session, three_users):
    server, base_url = start_jira_sandbox()
    try:
        monkeypatch.setenv("JIRA_BASE_URL", base_url)
        monkeypatch.setenv("JIRA_EMAIL", "bot@docuflow.local")
        monkeypatch.setenv("JIRA_API_TOKEN", "sandbox-token")
        monkeypatch.setenv("JIRA_PROJECT_KEY", "DF")

        connector = JiraConnector()
        tickets = connector.fetch_tickets()
        assert len(tickets) == 2

        by_key = {t["ticket_number"]: t for t in tickets}
        assert by_key["DF-901"]["status"] == "Completed"
        assert by_key["DF-901"]["client"] == "Johnson & Johnson"
        assert by_key["DF-901"]["assignee_name"] == "Rahul Verma"
        assert by_key["DF-902"]["status"] == "In Progress"

        # End-to-end sync writes tickets, work log for completed issue, and sync log
        res = sync_tracker(db_session, source="jira")
        assert res["status"] == "Success"
        assert res["tickets_fetched"] == 2
        assert res["tickets_updated"] == 2

        assert db_session.query(models.TrackerTicket).count() == 2
        assert db_session.query(models.WorkLog).count() == 1
        assert db_session.query(models.TrackerSyncLog).filter_by(status="Success").count() == 1
    finally:
        server.shutdown()
        server.server_close()


def test_jira_connector_logs_failure_when_missing_creds(monkeypatch, db_session, three_users):
    monkeypatch.delenv("JIRA_BASE_URL", raising=False)
    monkeypatch.delenv("JIRA_EMAIL", raising=False)
    monkeypatch.delenv("JIRA_API_TOKEN", raising=False)

    res = sync_tracker(db_session, source="jira")
    assert res["status"] == "Failed"
    assert db_session.query(models.TrackerSyncLog).filter_by(status="Failed").count() == 1


def test_mock_connector_is_deterministic_with_seed():
    c1 = MockConnector(seed=42)
    c2 = MockConnector(seed=42)
    t1 = c1.fetch_tickets()
    t2 = c2.fetch_tickets()
    assert len(t1) == len(t2)
    assert [x["ticket_number"] for x in t1] == [x["ticket_number"] for x in t2]
