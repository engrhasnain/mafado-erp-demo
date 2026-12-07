"""Project control maths: earned value, schedule, hours and forecast."""
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .models import Chapter, Expense, HoursEntry, Invoice, Project


def today() -> date:
    return date.today()


def month_index(d: date) -> float:
    """Jan 2026 = 0.0"""
    return (d.year - 2026) * 12 + (d.month - 1) + (d.day - 1) / 30


def clamp(x: float) -> float:
    return max(0.0, min(1.0, x))


def chapter_spent(db: Session, ch: Chapter) -> float:
    extra = db.scalar(
        select(func.coalesce(func.sum(Expense.amount), 0)).where(
            Expense.chapter_id == ch.id, Expense.status == "approved"
        )
    )
    return ch.base_spent + extra


def planned_pct(p: Project, m: float) -> float:
    budget = sum(c.budget for c in p.chapters)
    return sum(c.budget * clamp((m - c.plan_start) / (c.plan_end - c.plan_start)) for c in p.chapters) / budget * 100


def status(cost_dev: float, sched: float, hours_dev: float) -> str:
    if cost_dev > 10 or sched < -10 or hours_dev > 15:
        return "critical"
    if cost_dev > 3 or sched < -4 or hours_dev > 5:
        return "at_risk"
    return "on_track"


def project_summary(db: Session, p: Project, detail: bool = False) -> dict:
    now = month_index(today())
    chapters = []
    for c in p.chapters:
        spent = chapter_spent(db, c)
        earned = c.budget * c.progress / 100
        plan = clamp((now - c.plan_start) / (c.plan_end - c.plan_start)) * 100
        chapters.append(
            {
                "id": c.id,
                "name": c.name,
                "budget": c.budget,
                "spent": spent,
                "progress": c.progress,
                "planned_progress": plan,
                "earned": earned,
                "deviation_pct": ((spent - earned) / earned * 100) if earned else (100.0 if spent else 0.0),
                "forecast": spent / c.progress * 100 if c.progress else c.budget,
                "plan_start": c.plan_start,
                "plan_end": c.plan_end,
                "behind": c.progress < plan - 10,
            }
        )
    budget = sum(c["budget"] for c in chapters)
    spent = sum(c["spent"] for c in chapters)
    earned = sum(c["earned"] for c in chapters)
    progress = earned / budget * 100
    plan = planned_pct(p, now)
    hours = p.base_hours + (
        db.scalar(select(func.coalesce(func.sum(HoursEntry.hours), 0)).where(HoursEntry.project_id == p.id)) or 0
    )
    earned_hours = p.est_hours * progress / 100
    cost_dev = (spent - earned) / earned * 100 if earned else 0
    hours_dev = (hours - earned_hours) / earned_hours * 100 if earned_hours else 0
    sched = progress - plan
    forecast = spent / progress * 100 if progress else budget
    out = {
        "id": p.id,
        "company_id": p.company_id,
        "name": p.name,
        "client": p.client,
        "cost_center": p.cost_center,
        "budget": budget,
        "spent": spent,
        "earned": earned,
        "progress": progress,
        "planned_progress": plan,
        "schedule_gap": sched,
        "cost_deviation": spent - earned,
        "cost_deviation_pct": cost_dev,
        "est_hours": p.est_hours,
        "actual_hours": hours,
        "earned_hours": earned_hours,
        "hours_deviation_pct": hours_dev,
        "forecast": forecast,
        "forecast_margin": budget - forecast,
        "start": min(c.plan_start for c in p.chapters),
        "end": max(c.plan_end for c in p.chapters),
        "status": status(cost_dev, sched, hours_dev),
        "pending_approvals": db.scalar(
            select(func.count(Expense.id))
            .join(Chapter)
            .where(Chapter.project_id == p.id, Expense.status == "pending")
        ),
    }
    if detail:
        out["chapters"] = chapters
        out["now"] = now
        # S-curve: plan over whole project; actual & cost shaped on plan up to today
        steps, start, end = 40, out["start"], out["end"]
        plan_now = plan or 1
        curve = []
        for i in range(steps + 1):
            m = start + (end - start) * i / steps
            pl = planned_pct(p, m)
            row = {"m": round(m, 2), "planned": round(pl, 1)}
            if m <= now:
                f = pl / plan_now
                row["actual"] = round(min(progress, progress * f), 1)
                row["cost"] = round(min(spent / budget * 100, spent / budget * 100 * f), 1)
            curve.append(row)
        curve.append({"m": round(now, 2), "planned": round(plan, 1), "actual": round(progress, 1), "cost": round(spent / budget * 100, 1)})
        out["curve"] = sorted(curve, key=lambda r: r["m"])
    return out


def aging_bucket(inv: Invoice) -> str:
    days = (today() - inv.due).days
    if days <= 0:
        return "current"
    if days <= 30:
        return "1-30"
    if days <= 60:
        return "31-60"
    return "60+"
