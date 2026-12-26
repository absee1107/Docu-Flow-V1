"""
Tracker Connector — pulls ticket updates from Jira, ServiceNow, Azure DevOps,
or deterministic Mock data for demo without external credentials.
"""
import os
import random
from abc import ABC, abstractmethod
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional

import httpx
from sqlalchemy.orm import Session

import models


class TrackerConnector(ABC):
    @abstractmethod
    def fetch_tickets(self, since: Optional[datetime] = None) -> List[Dict[str, Any]]:
        ...


class MockConnector(TrackerConnector):
    STATUSES = ["Completed", "Completed", "Completed", "In Progress", "Open", "Blocked", "Reopened"]
    PRIORITIES = ["Low", "Medium", "High"]
    TASK_CATEGORIES = [
        "FAX Forms Content Tests", "Fax Form Trigger Tests", "Fax Form Builds",
        "Letter Builds/Edit", "Letter Content Tests", "Letter Trigger Tests",
        "Med Policy Builds", "Med Policy Content Tests", "Med Policy Trigger Tests",
        "Other Items",
    ]
    CLIENTS = ["Johnson & Johnson", "Pfizer Inc.", "Everest Clinical Care"]
    SCENARIOS = ["Denial", "Approval", "Split Decision", "IRE Review", "Dismissal", "Withdrawal"]

    def __init__(self, seed: Optional[int] = None):
        self.rng = random.Random(seed)

    def fetch_tickets(self, since: Optional[datetime] = None) -> List[Dict[str, Any]]:
        now = datetime.utcnow()
        base = since or (now - timedelta(days=20))
        tickets: List[Dict[str, Any]] = []
        n = self.rng.randint(6, 12)
        for _ in range(n):
            status = self.rng.choice(self.STATUSES)
            created = base + timedelta(days=self.rng.randint(0, 18), hours=self.rng.randint(0, 20))
            if created > now:
                created = now - timedelta(hours=self.rng.randint(1, 72))
            due = created + timedelta(days=self.rng.randint(2, 10))
            completed = (
                created + timedelta(days=self.rng.randint(1, 8))
                if status == "Completed"
                else None
            )
            num = self.rng.randint(4000, 9999)
            cat = self.rng.choice(self.TASK_CATEGORIES)
            cl = self.rng.choice(self.CLIENTS)
            tickets.append({
                "ticket_number": f"DF-{num}",
                "tracker_source": "Mock",
                "title": f"{cat} for {cl}",
                "status": status,
                "priority": self.rng.choice(self.PRIORITIES),
                "task_category": cat,
                "client": cl,
                "scenario_group": self.rng.choice(self.SCENARIOS),
                "created_at": created,
                "completed_at": completed,
                "due_date": due,
                "external_url": f"https://mock-tracker.local/ticket/DF-{num}",
            })
        return tickets


class JiraConnector(TrackerConnector):
    def __init__(self):
        self.base_url = os.getenv("JIRA_BASE_URL", "").rstrip("/")
        self.email = os.getenv("JIRA_EMAIL", "")
        self.token = os.getenv("JIRA_API_TOKEN", "")
        self.project = os.getenv("JIRA_PROJECT_KEY", "DF")

    def fetch_tickets(self, since: Optional[datetime] = None) -> List[Dict[str, Any]]:
        if not (self.base_url and self.email and self.token):
            raise RuntimeError("Jira credentials not configured (JIRA_BASE_URL, JIRA_EMAIL, JIRA_API_TOKEN)")
        since_str = (since or (datetime.utcnow() - timedelta(days=30))).strftime("%Y-%m-%d %H:%M")
        jql = f'project = "{self.project}" AND updated >= "{since_str}" ORDER BY updated DESC'
        url = f"{self.base_url}/rest/api/3/search"
        with httpx.Client(timeout=20) as client:
            r = client.get(url, params={"jql": jql, "maxResults": 100}, auth=(self.email, self.token), headers={"Accept": "application/json"})
            r.raise_for_status()
            data = r.json()
        status_map = {
            "done": "Completed", "closed": "Completed", "resolved": "Completed",
            "in progress": "In Progress", "in review": "In Progress",
            "blocked": "Blocked", "reopened": "Reopened", "to do": "Open", "open": "Open",
        }
        results: List[Dict[str, Any]] = []
        for issue in data.get("issues", []):
            fields = issue.get("fields", {})
            raw_status = (fields.get("status", {}).get("name") or "Open").lower()
            status = status_map.get(raw_status, "Open")
            created = fields.get("created")
            completed = fields.get("resolutiondate")
            due = fields.get("duedate")
            assignee = fields.get("assignee") or {}
            results.append({
                "ticket_number": issue.get("key"),
                "tracker_source": "Jira",
                "title": fields.get("summary", ""),
                "status": status,
                "priority": (fields.get("priority") or {}).get("name", "Medium"),
                "task_category": (fields.get("labels") or [""])[0] if fields.get("labels") else "",
                "client": fields.get("customfield_10010") or "",
                "scenario_group": fields.get("customfield_10011") or "",
                "created_at": datetime.fromisoformat(created.replace("Z", "+00:00")).replace(tzinfo=None) if created else datetime.utcnow(),
                "completed_at": datetime.fromisoformat(completed.replace("Z", "+00:00")).replace(tzinfo=None) if completed else None,
                "due_date": datetime.fromisoformat(due).replace(tzinfo=None) if due else None,
                "external_url": f"{self.base_url}/browse/{issue.get('key')}",
                "assignee_name": assignee.get("displayName") or "",
            })
        return results


class ServiceNowConnector(TrackerConnector):
    def __init__(self):
        self.instance = os.getenv("SNOW_INSTANCE", "")
        self.user = os.getenv("SNOW_USER", "")
        self.password = os.getenv("SNOW_PASSWORD", "")

    def fetch_tickets(self, since: Optional[datetime] = None) -> List[Dict[str, Any]]:
        if not (self.instance and self.user and self.password):
            raise RuntimeError("ServiceNow credentials not configured")
        url = f"https://{self.instance}.service-now.com/api/now/table/incident"
        since_str = (since or (datetime.utcnow() - timedelta(days=30))).strftime("%Y-%m-%d %H:%M:%S")
        with httpx.Client(timeout=20) as client:
            r = client.get(url, params={"sysparm_query": f"sys_updated_on>={since_str}", "sysparm_limit": 100}, auth=(self.user, self.password))
            r.raise_for_status()
            data = r.json()
        results: List[Dict[str, Any]] = []
        for row in data.get("result", []):
            state = (row.get("state") or "").lower()
            status = "Completed" if state in ("resolved", "closed") else "In Progress" if state == "in progress" else "Open"
            results.append({
                "ticket_number": row.get("number"),
                "tracker_source": "ServiceNow",
                "title": row.get("short_description", ""),
                "status": status,
                "priority": row.get("priority", "Medium"),
                "task_category": row.get("category", ""),
                "client": row.get("company", ""),
                "scenario_group": row.get("subcategory", ""),
                "created_at": datetime.utcnow(),
                "completed_at": datetime.utcnow() if status == "Completed" else None,
                "due_date": None,
                "external_url": f"https://{self.instance}.service-now.com/nav_to.do?uri=incident.do?sys_id={row.get('sys_id')}",
                "assignee_name": row.get("assigned_to", ""),
            })
        return results


class AzureDevOpsConnector(TrackerConnector):
    def __init__(self):
        self.org = os.getenv("AZDO_ORG", "")
        self.project = os.getenv("AZDO_PROJECT", "")
        self.pat = os.getenv("AZDO_PAT", "")

    def fetch_tickets(self, since: Optional[datetime] = None) -> List[Dict[str, Any]]:
        if not (self.org and self.project and self.pat):
            raise RuntimeError("Azure DevOps credentials not configured")
        wiql_url = f"https://dev.azure.com/{self.org}/{self.project}/_apis/wit/wiql?api-version=7.0"
        since_str = (since or (datetime.utcnow() - timedelta(days=30))).isoformat()
        query = {"query": f"SELECT [System.Id] FROM WorkItems WHERE [System.ChangedDate] >= '{since_str}' ORDER BY [System.ChangedDate] DESC"}
        with httpx.Client(timeout=20) as client:
            r = client.post(wiql_url, json=query, auth=("", self.pat))
            r.raise_for_status()
            ids = [w["id"] for w in r.json().get("workItems", [])][:100]
            if not ids:
                return []
            detail_url = f"https://dev.azure.com/{self.org}/{self.project}/_apis/wit/workitems?ids={','.join(map(str, ids))}&api-version=7.0"
            r2 = client.get(detail_url, auth=("", self.pat))
            r2.raise_for_status()
            items = r2.json().get("value", [])
        results: List[Dict[str, Any]] = []
        for wi in items:
            f = wi.get("fields", {})
            state = (f.get("System.State") or "").lower()
            status = "Completed" if state in ("done", "closed", "resolved") else "In Progress" if state == "active" else "Open"
            assigned = f.get("System.AssignedTo")
            results.append({
                "ticket_number": str(f.get("System.Id")),
                "tracker_source": "Azure DevOps",
                "title": f.get("System.Title", ""),
                "status": status,
                "priority": str(f.get("Microsoft.VSTS.Common.Priority", "Medium")),
                "task_category": f.get("System.WorkItemType", ""),
                "client": f.get("System.AreaPath", ""),
                "scenario_group": f.get("System.IterationPath", ""),
                "created_at": datetime.utcnow(),
                "completed_at": datetime.utcnow() if status == "Completed" else None,
                "due_date": None,
                "external_url": f"https://dev.azure.com/{self.org}/{self.project}/_workitems/edit/{f.get('System.Id')}",
                "assignee_name": assigned.get("displayName", "") if isinstance(assigned, dict) else "",
            })
        return results


def get_connector(source: str) -> TrackerConnector:
    src = (source or "mock").lower()
    if src == "jira":
        return JiraConnector()
    if src in ("snow", "servicenow"):
        return ServiceNowConnector()
    if src in ("azdo", "azure"):
        return AzureDevOpsConnector()
    return MockConnector()


def sync_tracker(db: Session, source: str = "mock", since: Optional[datetime] = None) -> Dict[str, Any]:
    connector = get_connector(source)
    users = db.query(models.UserProfile).all()
    if not users:
        users = [
            models.UserProfile(name="Clara Admin", role="Admin", team="Compliance Ops", email="clara@docuflow.local"),
            models.UserProfile(name="Rahul Verma", role="Ops User", team="Compliance Ops", email="rahul@docuflow.local"),
            models.UserProfile(name="Priya Nair", role="Ops User", team="Compliance Ops", email="priya@docuflow.local"),
        ]
        db.add_all(users)
        db.commit()
        users = db.query(models.UserProfile).all()

    try:
        tickets = connector.fetch_tickets(since=since)
    except Exception as e:
        log = models.TrackerSyncLog(tracker_source=source, tickets_fetched=0, tickets_updated=0, status="Failed", message=str(e))
        db.add(log)
        db.commit()
        return {
            "source": source, "tickets_fetched": 0, "tickets_updated": 0,
            "status": "Failed", "message": str(e), "synced_at": datetime.utcnow(),
        }

    fetched = 0
    updated = 0
    for t in tickets:
        fetched += 1
        ticket_number = str(t.get("ticket_number"))
        existing = db.query(models.TrackerTicket).filter_by(ticket_number=ticket_number).first()

        assignee_id = existing.assignee_id if (existing and existing.assignee_id) else None
        if not assignee_id and t.get("assignee_name"):
            match = next((u for u in users if u.name.lower() == t["assignee_name"].lower()), None)
            assignee_id = match.id if match else None
        if not assignee_id:
            assignee_id = users[fetched % len(users)].id

        if existing:
            existing.status = t.get("status", existing.status)
            existing.priority = t.get("priority", existing.priority)
            existing.task_category = t.get("task_category", existing.task_category)
            existing.client = t.get("client", existing.client)
            existing.scenario_group = t.get("scenario_group", existing.scenario_group)
            existing.completed_at = t.get("completed_at") or existing.completed_at
            existing.due_date = t.get("due_date") or existing.due_date
            existing.external_url = t.get("external_url", existing.external_url)
            existing.assignee_id = assignee_id
            updated += 1
        else:
            new_ticket = models.TrackerTicket(
                ticket_number=ticket_number,
                tracker_source=t.get("tracker_source", source),
                title=t.get("title", ""),
                assignee_id=assignee_id,
                status=t.get("status", "Open"),
                priority=t.get("priority", "Medium"),
                task_category=t.get("task_category", ""),
                client=t.get("client", ""),
                scenario_group=t.get("scenario_group", ""),
                created_at=t.get("created_at") or datetime.utcnow(),
                completed_at=t.get("completed_at"),
                due_date=t.get("due_date"),
                external_url=t.get("external_url", ""),
            )
            db.add(new_ticket)
            db.flush()
            if new_ticket.status == "Completed" and new_ticket.completed_at:
                db.add(models.WorkLog(
                    user_id=new_ticket.assignee_id,
                    ticket_id=new_ticket.id,
                    action_type="Build",
                    duration_minutes=60,
                    processed_at=new_ticket.completed_at,
                    notes=f"Synced completion from {source}",
                ))
            updated += 1

    db.commit()
    log = models.TrackerSyncLog(
        tracker_source=source,
        tickets_fetched=fetched,
        tickets_updated=updated,
        status="Success",
        message=f"Fetched {fetched}, upserted {updated}",
    )
    db.add(log)
    db.commit()
    return {
        "source": source,
        "tickets_fetched": fetched,
        "tickets_updated": updated,
        "status": "Success",
        "message": log.message,
        "synced_at": log.synced_at,
    }
