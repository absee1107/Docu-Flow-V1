"""Unit tests for monthly performance aggregations, error rate math, on-time %, and trend series."""
from datetime import datetime, timedelta

import pytest

import models
from routers.performance import monthly_metrics, trend_metrics, _month_bounds
from fastapi import HTTPException


def test_month_bounds_regular_and_december():
    start, end = _month_bounds("2026-06")
    assert start == datetime(2026, 6, 1)
    assert end == datetime(2026, 7, 1)

    dec_start, dec_end = _month_bounds("2026-12")
    assert dec_start == datetime(2026, 12, 1)
    assert dec_end == datetime(2027, 1, 1)


def test_month_bounds_invalid_raises_400():
    with pytest.raises(HTTPException) as exc:
        _month_bounds("invalid-date")
    assert exc.value.status_code == 400


def test_monthly_metrics_empty_month(db_session, three_users):
    res = monthly_metrics(month="2026-06", user_id=None, client=None, task_category=None, db=db_session)
    assert res["month"] == "2026-06"
    assert len(res["users"]) == 3
    for u in res["users"]:
        assert u.tickets_completed == 0
        assert u.error_rate_percent == 0.0
        assert u.on_time_completion_percent == 0.0
    assert res["team_totals"]["tickets_completed"] == 0
    assert res["team_totals"]["avg_error_rate_percent"] == 0.0


def test_monthly_metrics_counts_and_avg_minutes(db_session, three_users, make_ticket):
    clara, rahul, _ = three_users
    base = datetime(2026, 6, 10, 9, 0, 0)
    make_ticket(clara.id, status="Completed", created_at=base, duration_minutes=90)
    make_ticket(clara.id, status="Completed", created_at=base, duration_minutes=30)
    make_ticket(clara.id, status="Open", created_at=base, duration_minutes=0)
    make_ticket(clara.id, status="In Progress", created_at=base, duration_minutes=0)
    make_ticket(rahul.id, status="Blocked", created_at=base, duration_minutes=0)

    res = monthly_metrics(month="2026-06", user_id=None, client=None, task_category=None, db=db_session)
    by_name = {m.user_name: m for m in res["users"]}

    assert by_name["Clara Admin"].tickets_completed == 2
    assert by_name["Clara Admin"].tickets_open == 1
    assert by_name["Clara Admin"].tickets_in_progress == 1
    assert by_name["Clara Admin"].total_work_minutes == 120
    assert by_name["Clara Admin"].avg_work_minutes_per_ticket == 60.0
    assert by_name["Rahul Verma"].tickets_blocked == 1
    assert res["team_totals"]["tickets_completed"] == 2
    assert res["team_totals"]["tickets_blocked"] == 1


@pytest.mark.parametrize(
    "completed_count,error_count,expected_rate",
    [
        (0, 0, 0.0),
        (0, 3, 0.0),
        (4, 1, 25.0),
        (3, 1, 33.3),
        (5, 5, 100.0),
    ],
)
def test_error_rate_calculation(db_session, three_users, make_ticket, completed_count, error_count, expected_rate):
    clara = three_users[0]
    base = datetime(2026, 6, 5, 12, 0, 0)
    for _ in range(completed_count):
        make_ticket(clara.id, status="Completed", created_at=base)
    for i in range(error_count):
        db_session.add(
            models.ErrorRecord(
                user_id=clara.id,
                error_type="Content" if i % 2 == 0 else "Trigger",
                severity="Medium",
                description=f"Err {i}",
                detected_at=base,
            )
        )
    db_session.commit()

    res = monthly_metrics(month="2026-06", user_id=clara.id, client=None, task_category=None, db=db_session)
    metric = res["users"][0]
    assert metric.error_rate_percent == expected_rate
    assert metric.errors_total == error_count
    assert metric.errors_open == error_count


def test_on_time_completion_percent(db_session, three_users, make_ticket):
    rahul = three_users[1]
    base = datetime(2026, 6, 1, 8, 0, 0)
    # 2 on time, 1 late -> 66.7%
    make_ticket(rahul.id, status="Completed", created_at=base, due_date=base + timedelta(days=5), completed_at=base + timedelta(days=3))
    make_ticket(rahul.id, status="Completed", created_at=base, due_date=base + timedelta(days=5), completed_at=base + timedelta(days=5))
    make_ticket(rahul.id, status="Completed", created_at=base, due_date=base + timedelta(days=5), completed_at=base + timedelta(days=6))

    res = monthly_metrics(month="2026-06", user_id=rahul.id, client=None, task_category=None, db=db_session)
    assert res["users"][0].on_time_completion_percent == 66.7


def test_monthly_metrics_filters_by_client_and_category(db_session, three_users, make_ticket):
    priya = three_users[2]
    base = datetime(2026, 6, 12, 8, 0, 0)
    make_ticket(priya.id, created_at=base, client="Pfizer Inc.", task_category="Fax Form Builds")
    make_ticket(priya.id, created_at=base, client="Johnson & Johnson", task_category="Letter Content Tests")

    res = monthly_metrics(month="2026-06", user_id=priya.id, client="Pfizer Inc.", task_category="Fax Form Builds", db=db_session)
    assert res["users"][0].tickets_completed == 1


def test_trend_metrics_returns_requested_months(db_session, three_users):
    points = trend_metrics(months=6, user_id=None, db=db_session)
    assert len(points) == 6 * 3
    distinct_months = sorted({p.month for p in points})
    assert len(distinct_months) == 6
