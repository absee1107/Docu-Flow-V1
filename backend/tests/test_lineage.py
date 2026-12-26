"""Tests for full lineage graph resolution across template, versions, comparisons, linked docs, tickets, work logs & errors."""
from datetime import datetime

import models
from routers.lineage import get_template_lineage, unified_registry


def test_lineage_graph_populates_all_sections(db_session, three_users):
    rahul = three_users[1]
    tpl = models.TemplateDocument(
        file_name="MEDICAID_HPH_LBE_Denial_Denied_FTP_JJ_v2.docx",
        lob="MEDICAID",
        task_category="Letter Builds/Edit",
        task_code="LBE",
        scenario_group="Denial",
        status_tag="Denied",
        delivery_channel="FTP",
        client="Johnson & Johnson",
        folder_group="Letters",
        current_version="v2",
    )
    db_session.add(tpl)
    db_session.commit()
    db_session.refresh(tpl)

    ticket = models.TrackerTicket(
        ticket_number="DF-7777",
        tracker_source="Jira",
        title="Revise Denial wording",
        assignee_id=rahul.id,
        status="Completed",
        task_category=tpl.task_category,
        client=tpl.client,
        scenario_group=tpl.scenario_group,
        completed_at=datetime.utcnow(),
    )
    db_session.add(ticket)
    db_session.commit()
    db_session.refresh(ticket)

    db_session.add(models.DocumentVersion(
        document_id=tpl.id, version="v1", effective_date="2026-01-01",
        raw_content="old", ticket_number="DF-7777", content_hash="abc", chain_hash="def",
    ))
    db_session.add(models.VersionComparison(
        document_id=tpl.id, document_name=tpl.file_name, client=tpl.client,
        folder_group=tpl.folder_group, old_version="v1", new_version="v2",
        delta_percent=18.5, compared_date="2026-01-10", ticket_number="DF-7777", diff_json="{}",
    ))
    db_session.add(models.LinkedDocument(
        template_id=tpl.id, file_name="MEDICAID_HPH_LBE_Denial_Denied_FTP_JJ_v2_Inst1.docx",
        client=tpl.client, scenario_group=tpl.scenario_group, delivery_channel="FTP",
        lob="MEDICAID", ticket_number="DF-7777",
    ))
    db_session.add(models.WorkLog(
        user_id=rahul.id, ticket_id=ticket.id, template_id=tpl.id,
        action_type="Edit", duration_minutes=45,
    ))
    db_session.add(models.ErrorRecord(
        user_id=rahul.id, ticket_id=ticket.id, template_id=tpl.id,
        error_type="Translation", severity="High", description="Missing Spanish footer",
    ))
    db_session.commit()

    lineage = get_template_lineage(tpl.id, authorization=None, db=db_session)
    assert lineage["template"]["id"] == tpl.id
    assert len(lineage["versions"]) == 1
    assert len(lineage["comparisons"]) == 1
    assert len(lineage["linked_documents"]) == 1
    assert len(lineage["tickets"]) == 1 and lineage["tickets"][0]["ticket_number"] == "DF-7777"
    assert len(lineage["work_logs"]) == 1
    assert len(lineage["errors"]) == 1 and lineage["errors"][0]["error_type"] == "Translation"

    reg = unified_registry(search=None, client=None, task_category=None, db=db_session)
    assert reg["total"] == 2
    assert {item["type"] for item in reg["items"]} == {"template", "linked_document"}
