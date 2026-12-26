"""Shared pytest fixtures using an isolated in-memory SQLite database."""
import os
import sys
from datetime import datetime, timedelta

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from database import Base  # noqa: E402
import models  # noqa: E402


@pytest.fixture()
def db_session():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = TestingSession()
    try:
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


@pytest.fixture()
def three_users(db_session):
    users = [
        models.UserProfile(name="Clara Admin", role="Admin", team="Compliance Ops", email="clara@test.local"),
        models.UserProfile(name="Rahul Verma", role="Ops User", team="Compliance Ops", email="rahul@test.local"),
        models.UserProfile(name="Priya Nair", role="Ops User", team="Compliance Ops", email="priya@test.local"),
    ]
    db_session.add_all(users)
    db_session.commit()
    for u in users:
        db_session.refresh(u)
    return users


@pytest.fixture()
def make_ticket(db_session):
    counter = {"n": 1}

    def _create(
        assignee_id,
        status="Completed",
        created_at=None,
        completed_at=None,
        due_date=None,
        client="Johnson & Johnson",
        task_category="Letter Builds/Edit",
        scenario_group="Denial",
        ticket_number=None,
        duration_minutes=60,
    ):
        now = datetime(2026, 6, 15, 10, 0, 0)
        created = created_at or now
        due = due_date or (created + timedelta(days=5))
        completed = completed_at
        if status == "Completed" and completed is None:
            completed = created + timedelta(days=2)
        tnum = ticket_number or f"TEST-{counter['n']:04d}"
        counter["n"] += 1

        ticket = models.TrackerTicket(
            ticket_number=tnum,
            tracker_source="Test",
            title=f"{task_category} - {client}",
            assignee_id=assignee_id,
            status=status,
            priority="Medium",
            task_category=task_category,
            client=client,
            scenario_group=scenario_group,
            created_at=created,
            due_date=due,
            completed_at=completed,
            external_url=f"https://example.local/{tnum}",
        )
        db_session.add(ticket)
        db_session.flush()
        if duration_minutes and status == "Completed":
            db_session.add(
                models.WorkLog(
                    user_id=assignee_id,
                    ticket_id=ticket.id,
                    action_type="Build",
                    duration_minutes=duration_minutes,
                    processed_at=completed or created,
                    notes="Unit test work log",
                )
            )
        db_session.commit()
        db_session.refresh(ticket)
        return ticket

    return _create
