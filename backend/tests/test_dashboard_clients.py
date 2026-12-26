"""Tests for Client CRUD and Client-Scoped Dashboard (single / multiple / all modes)."""
import models
from main import get_dashboard, create_client, update_client, list_clients
import schemas


def _make_admin(db_session):
    u = models.UserAccount(
        user_code="ADMIN-T",
        full_name="Test Admin",
        email="admin@test.local",
        password_hash="salt$hash",
        role="Admin",
        requested_role="Admin",
        status="active",
        permissions_json="[]",
    )
    db_session.add(u)
    db_session.commit()
    db_session.refresh(u)
    return u


def _seed_clients_and_docs(db_session):
    c1 = models.ClientEntity(name="Johnson & Johnson", code="JJ", protocol="FTP", active=True)
    c2 = models.ClientEntity(name="Pfizer Inc.", code="PFIZER", protocol="FTP", active=True)
    c3 = models.ClientEntity(name="BCBS", code="BCBS", protocol="FTP", active=True)
    db_session.add_all([c1, c2, c3])

    t1 = models.TemplateDocument(
        file_name="MEDICAID_HPH_LBE_Den_Denied_FTP_JJ_v1.docx", lob="MEDICAID",
        task_category="Letter Builds/Edit", task_code="LBE", scenario_group="Denial",
        status_tag="Denied", delivery_channel="FTP", client="Johnson & Johnson", folder_group="Letters",
    )
    t2 = models.TemplateDocument(
        file_name="COMMERCIAL_HPH_LBE_App_Approved_FTP_PFIZER_v1.docx", lob="COMMERCIAL",
        task_category="Letter Builds/Edit", task_code="LBE", scenario_group="Approval",
        status_tag="Approved", delivery_channel="FAX", client="Pfizer Inc.", folder_group="Letters",
    )
    db_session.add_all([t1, t2])
    db_session.commit()
    db_session.refresh(t1)
    db_session.refresh(t2)

    db_session.add(models.LinkedDocument(
        template_id=t1.id, file_name="JJ_BAD_NAME.docx", convention_matches=False,
        client="Johnson & Johnson", scenario_group="Denial", delivery_channel="FTP", lob="MEDICAID",
    ))
    db_session.add(models.LinkedDocument(
        template_id=t2.id, file_name="PFIZER_GOOD.docx", convention_matches=True,
        client="Pfizer Inc.", scenario_group="Approval", delivery_channel="FAX", lob="COMMERCIAL",
    ))
    db_session.add(models.VersionComparison(
        document_id=t1.id, document_name=t1.file_name, client="Johnson & Johnson",
        folder_group="Letters", old_version="v1", new_version="v2",
        delta_percent=42.0, audit_status="Pending Review", compared_date="2026-06-01", diff_json="{}",
    ))
    db_session.commit()


def test_dashboard_single_multiple_all_and_zero_template_client(db_session):
    _seed_clients_and_docs(db_session)

    # All mode
    all_res = get_dashboard(clients=None, client=None, authorization=None, db=db_session)
    assert all_res["selection_mode"] == "all"
    assert all_res["kpis"]["total_templates"] == 2
    assert all_res["kpis"]["linked_documents"] == 2
    assert all_res["kpis"]["convention_mismatches"] == 1
    assert len(all_res["client_health_index"]) == 3

    bcbs = next(c for c in all_res["client_health_index"] if c["client"] == "BCBS")
    assert bcbs["templates"] == 0
    assert bcbs["stability_percent"] == 98.4

    # Single mode
    single = get_dashboard(clients="Johnson & Johnson", client=None, authorization=None, db=db_session)
    assert single["selection_mode"] == "single"
    assert single["selected_clients"] == ["Johnson & Johnson"]
    assert single["kpis"]["total_templates"] == 1
    assert single["kpis"]["linked_documents"] == 1
    assert single["kpis"]["convention_mismatches"] == 1
    assert single["kpis"]["high_delta_count"] == 1
    assert len(single["per_client_breakdown"]) == 1

    # Multiple mode
    multi = get_dashboard(clients="Johnson & Johnson,Pfizer Inc.", client=None, authorization=None, db=db_session)
    assert multi["selection_mode"] == "multiple"
    assert multi["kpis"]["total_templates"] == 2
    assert len(multi["per_client_breakdown"]) == 2
    assert {r["client"] for r in multi["per_client_breakdown"]} == {"Johnson & Johnson", "Pfizer Inc."}


def test_clients_create_and_update(db_session):
    admin = _make_admin(db_session)
    created = create_client(
        schemas.ClientCreate(name="Aetna Health", code="AETNA", protocol="FTP", active=True),
        actor_role="Admin",
        admin=admin,
        db=db_session,
    )
    assert created.code == "AETNA"
    assert created.active is True

    updated = update_client(
        created.id,
        schemas.ClientUpdate(active=False),
        admin=admin,
        db=db_session,
    )
    assert updated.active is False
    active_list = list_clients(include_inactive=False, db=db_session)
    assert all(c.id != created.id for c in active_list)
    all_list = list_clients(include_inactive=True, db=db_session)
    assert any(c.id == created.id for c in all_list)
