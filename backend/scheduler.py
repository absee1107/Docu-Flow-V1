"""
APScheduler-based background tracker sync module.
Controlled via TRACKER_SYNC_ENABLED, TRACKER_SYNC_INTERVAL_MINUTES, TRACKER_SOURCE.
"""
import logging
import os
from typing import Optional

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.interval import IntervalTrigger

from database import SessionLocal
from tracker_connector import sync_tracker
from lifecycle_worker import run_lifecycle_pass

logger = logging.getLogger("docuflow.scheduler")

_scheduler: Optional[BackgroundScheduler] = None
JOB_ID = "tracker_sync_job"
LIFECYCLE_JOB_ID = "lifecycle_pass_job"


def _run_sync():
    source = os.getenv("TRACKER_SOURCE", "mock")
    db = SessionLocal()
    try:
        logger.info("Running scheduled tracker sync (source=%s)", source)
        res = sync_tracker(db, source=source)
        logger.info("Scheduled sync done: %s", res.get("message"))
    except Exception as exc:
        logger.exception("Scheduled sync failed: %s", exc)
    finally:
        db.close()


def _run_lifecycle():
    db = SessionLocal()
    try:
        res = run_lifecycle_pass(db)
        logger.info("Scheduled lifecycle pass done: %s", res)
    except Exception as exc:
        logger.exception("Scheduled lifecycle pass failed: %s", exc)
    finally:
        db.close()


def is_enabled() -> bool:
    return os.getenv("TRACKER_SYNC_ENABLED", "false").lower() == "true"


def start_scheduler() -> Optional[BackgroundScheduler]:
    global _scheduler
    if not is_enabled():
        return None
    if _scheduler and _scheduler.running:
        return _scheduler
    interval = int(os.getenv("TRACKER_SYNC_INTERVAL_MINUTES", "15"))
    _scheduler = BackgroundScheduler(timezone="UTC")
    _scheduler.add_job(
        _run_sync,
        trigger=IntervalTrigger(minutes=interval),
        id=JOB_ID,
        name="Tracker Sync",
        replace_existing=True,
        max_instances=1,
        coalesce=True,
    )
    _scheduler.add_job(
        _run_lifecycle,
        trigger=IntervalTrigger(hours=24),
        id=LIFECYCLE_JOB_ID,
        name="Daily Storage Lifecycle Pass",
        replace_existing=True,
        max_instances=1,
        coalesce=True,
    )
    _scheduler.start()
    return _scheduler


def stop_scheduler() -> None:
    global _scheduler
    if _scheduler and _scheduler.running:
        _scheduler.shutdown(wait=False)
    _scheduler = None


def get_scheduler_status() -> dict:
    running = bool(_scheduler and _scheduler.running)
    next_run = None
    if running:
        job = _scheduler.get_job(JOB_ID)
        if job and job.next_run_time:
            next_run = job.next_run_time.isoformat()
    return {
        "enabled": is_enabled(),
        "running": running,
        "interval_minutes": int(os.getenv("TRACKER_SYNC_INTERVAL_MINUTES", "15")),
        "source": os.getenv("TRACKER_SOURCE", "mock"),
        "next_run_time": next_run,
    }
