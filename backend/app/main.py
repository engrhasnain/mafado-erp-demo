import csv
import io
from datetime import datetime, timedelta

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import calc
from .db import get_db
from .models import (Activity, Chapter, Company, Expense, HoursEntry, Invoice, Item, MonthlyResult, Project,
                     StockMove, User)
from .security import PERMISSIONS, current_user, make_token, require, verify_password

app = FastAPI(title="Mafado Group Operations Platform", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
                   allow_methods=["*"], allow_headers=["*"], expose_headers=["Content-Disposition"])


@app.get("/health")
def health():
    from .db import IS_SQLITE
    return {"ok": True, "database": "sqlite" if IS_SQLITE else "postgres"}


# ---------------- helpers ----------------
def get_or_404(db: Session, model, key):
    obj = db.get(model, key)
    if obj is None:
        raise HTTPException(404, "Not found")
    return obj


def scope(db: Session, user: User, company: str) -> list[str]:
    allowed = user.company_ids([c.id for c in db.scalars(select(Company))])
    if company == "all":
        return allowed
    if company not in allowed:
        raise HTTPException(403, "No access to this company")
    return [company]


def log(db: Session, user: User, company: str, msg: str):
    db.add(Activity(at=datetime.now(), user=user.name, company_id=company, message=msg))


def fmt_m(v: float) -> str:
    return f"₲ {v / 1e6:,.0f} M".replace(",", ".")


def inv_out(i: Invoice) -> dict:
    return {"id": i.id, "kind": i.kind, "company_id": i.company_id, "party": i.party, "number": i.number,
            "issued": i.issued, "due": i.due, "amount": i.amount, "project_id": i.project_id, "aging": calc.aging_bucket(i),
            "party_ruc": i.party_ruc, "timbrado": i.timbrado, "sifen_status": i.sifen_status}


def item_out(i: Item) -> dict:
    return {"id": i.id, "company_id": i.company_id, "category": i.category, "sku": i.sku, "name": i.name, "qty": i.qty,
            "min_qty": i.min_qty, "unit": i.unit, "unit_cost": i.unit_cost, "location": i.location,
            "value": i.qty * i.unit_cost, "low": i.qty < i.min_qty}


def exp_out(e: Expense) -> dict:
    ch = e.chapter
    return {"id": e.id, "project_id": ch.project_id, "project": ch.project.name, "chapter_id": ch.id, "chapter": ch.name,
            "date": e.date, "category": e.category, "description": e.description, "supplier": e.supplier,
            "amount": e.amount, "status": e.status, "created_by": e.created_by, "decided_by": e.decided_by}


# ---------------- auth ----------------
class LoginIn(BaseModel):
    email: str
    password: str


@app.post("/auth/login")
def login(body: LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.strip().lower()))
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(401, "Wrong email or password")
    return {"token": make_token(user), "user": me(user, db)}


@app.get("/me")
def me(user: User = Depends(current_user), db: Session = Depends(get_db)):
    companies = list(db.scalars(select(Company)))
    ids = user.company_ids([c.id for c in companies])
    return {"id": user.id, "email": user.email, "name": user.name, "role": user.role,
            "modules": sorted(PERMISSIONS[user.role]),
            "companies": [{"id": c.id, "name": c.name} for c in companies if c.id in ids],
            "all_companies": user.companies == "*"}


# ---------------- dashboard ----------------
@app.get("/dashboard")
def dashboard(company: str = "all", user: User = Depends(require("dashboard")), db: Session = Depends(get_db)):
    cos = scope(db, user, company)
    projects = [calc.project_summary(db, p) for p in db.scalars(select(Project).where(Project.company_id.in_(cos)))]
    invs = [inv_out(i) for i in db.scalars(select(Invoice).where(Invoice.company_id.in_(cos), Invoice.paid_on.is_(None)))]
    ar = [i for i in invs if i["kind"] == "ar"]
    ap = [i for i in invs if i["kind"] == "ap"]
    items = [item_out(i) for i in db.scalars(select(Item).where(Item.company_id.in_(cos)))]
    pending = [exp_out(e) for e in db.scalars(select(Expense).join(Chapter).join(Project)
                                              .where(Expense.status == "pending", Project.company_id.in_(cos)))]
    alerts = []
    for p in projects:
        if p["cost_deviation_pct"] > 3:
            alerts.append({"level": "critical" if p["cost_deviation_pct"] > 10 else "warning", "type": "Cost",
                           "text": f"{p['name']}: cost {p['cost_deviation_pct']:+.1f}% vs work done ({fmt_m(p['cost_deviation'])} over)",
                           "link": f"/projects/{p['id']}"})
        if p["schedule_gap"] < -4:
            alerts.append({"level": "critical" if p["schedule_gap"] < -10 else "warning", "type": "Schedule",
                           "text": f"{p['name']}: {abs(p['schedule_gap']):.0f} pts behind plan", "link": f"/projects/{p['id']}"})
        if p["hours_deviation_pct"] > 5:
            alerts.append({"level": "critical" if p["hours_deviation_pct"] > 15 else "warning", "type": "Hours",
                           "text": f"{p['name']}: hours {p['hours_deviation_pct']:+.0f}% over estimate", "link": f"/projects/{p['id']}"})
    for i in ar:
        if i["aging"] != "current":
            alerts.append({"level": "critical", "type": "Collect", "text": f"Overdue invoice {i['party']} – {fmt_m(i['amount'])} ({i['aging']} days)", "link": "/accounting"})
    if pending:
        alerts.append({"level": "info", "type": "Approve", "text": f"{len(pending)} site costs waiting for approval", "link": "/approvals"})
    for i in items:
        if i["low"]:
            alerts.append({"level": "warning", "type": "Reorder", "text": f"Low stock {i['name']} – {i['qty']:.0f} of min {i['min_qty']:.0f}", "link": "/inventory"})

    months: dict[str, dict] = {}
    for r in db.scalars(select(MonthlyResult).where(MonthlyResult.company_id.in_(cos)).order_by(MonthlyResult.month)):
        m = months.setdefault(r.month, {"month": r.month, "revenue": 0, "cost": 0})
        m["revenue"] += r.revenue
        m["cost"] += r.cost
    soon = calc.today() + timedelta(days=10)
    activity = db.scalars(select(Activity).where(Activity.company_id.in_(cos)).order_by(Activity.at.desc()).limit(10))
    return {
        "kpis": {
            "projects": len(projects),
            "projects_attention": sum(p["status"] != "on_track" for p in projects),
            "budget": sum(p["budget"] for p in projects),
            "spent": sum(p["spent"] for p in projects),
            "overrun": sum(max(0, p["cost_deviation"]) for p in projects),
            "receivable": sum(i["amount"] for i in ar),
            "receivable_overdue": sum(i["amount"] for i in ar if i["aging"] != "current"),
            "payable": sum(i["amount"] for i in ap),
            "payable_soon": sum(i["amount"] for i in ap if i["due"] <= soon),
            "stock_value": sum(i["value"] for i in items),
        },
        "alerts": alerts,
        "projects": projects,
        "monthly": list(months.values()),
        "activity": [{"at": a.at, "user": a.user, "message": a.message} for a in activity],
    }


# ---------------- projects ----------------
@app.get("/projects")
def projects(company: str = "all", user: User = Depends(require("projects")), db: Session = Depends(get_db)):
    cos = scope(db, user, company)
    return [calc.project_summary(db, p) for p in db.scalars(select(Project).where(Project.company_id.in_(cos)))]


@app.get("/projects/{pid}")
def project(pid: str, user: User = Depends(require("projects")), db: Session = Depends(get_db)):
    p = db.get(Project, pid)
    if not p:
        raise HTTPException(404)
    scope(db, user, p.company_id)
    out = calc.project_summary(db, p, detail=True)
    out["expenses"] = [exp_out(e) for e in db.scalars(select(Expense).join(Chapter).where(Chapter.project_id == pid).order_by(Expense.date.desc(), Expense.id.desc()))]
    out["hours"] = [{"date": h.date, "crew": h.crew, "hours": h.hours} for h in db.scalars(select(HoursEntry).where(HoursEntry.project_id == pid).order_by(HoursEntry.date.desc(), HoursEntry.id.desc()))]
    out["invoices"] = [inv_out(i) for i in db.scalars(select(Invoice).where(Invoice.project_id == pid, Invoice.kind == "ar", Invoice.paid_on.is_(None)))]
    return out


@app.get("/projects/{pid}/export")
def project_export(pid: str, user: User = Depends(require("projects")), db: Session = Depends(get_db)):
    p = project(pid, user, db)
    rows = [["Chapter", "Budget", "Spent", "Progress %", "Value of work", "Deviation %", "Forecast"]]
    rows += [[c["name"], c["budget"], c["spent"], c["progress"], c["earned"], round(c["deviation_pct"], 1), round(c["forecast"])] for c in p["chapters"]]
    return csv_response(rows, f"{pid}_budget.csv")


# ---------------- field entry ----------------
class ExpenseIn(BaseModel):
    chapter_id: int
    category: str
    description: str = Field(min_length=2)
    supplier: str = ""
    amount: float = Field(gt=0)


@app.post("/expenses")
def add_expense(body: ExpenseIn, user: User = Depends(require("field")), db: Session = Depends(get_db)):
    ch = get_or_404(db, Chapter, body.chapter_id)
    scope(db, user, ch.project.company_id)
    e = Expense(**body.model_dump(), date=calc.today(), status="pending", created_by=user.name)
    db.add(e)
    log(db, user, ch.project.company_id, f"Logged {fmt_m(body.amount)} – {body.description} on {ch.project_id} (waiting for approval)")
    db.commit()
    return exp_out(e)


class HoursIn(BaseModel):
    project_id: str
    crew: str
    hours: float = Field(gt=0, le=2000)


@app.post("/hours")
def add_hours(body: HoursIn, user: User = Depends(require("field")), db: Session = Depends(get_db)):
    p = get_or_404(db, Project, body.project_id)
    scope(db, user, p.company_id)
    db.add(HoursEntry(project_id=p.id, date=calc.today(), crew=body.crew, hours=body.hours))
    log(db, user, p.company_id, f"Logged {body.hours:g} h for {body.crew} on {p.id}")
    db.commit()
    return {"ok": True}


class ProgressIn(BaseModel):
    chapter_id: int
    progress: float = Field(ge=0, le=100)


@app.post("/progress")
def set_progress(body: ProgressIn, user: User = Depends(require("field")), db: Session = Depends(get_db)):
    ch = get_or_404(db, Chapter, body.chapter_id)
    scope(db, user, ch.project.company_id)
    old, ch.progress = ch.progress, body.progress
    log(db, user, ch.project.company_id, f"Progress {ch.project_id} / {ch.name}: {old:g}% → {body.progress:g}%")
    db.commit()
    return {"ok": True}


class IssueIn(BaseModel):
    item_id: int
    chapter_id: int
    qty: float = Field(gt=0)


@app.post("/stock/issue")
def issue_stock(body: IssueIn, user: User = Depends(require("field")), db: Session = Depends(get_db)):
    it, ch = db.get(Item, body.item_id), db.get(Chapter, body.chapter_id)
    if not it or not ch:
        raise HTTPException(404)
    scope(db, user, ch.project.company_id)
    if body.qty > it.qty:
        raise HTTPException(400, f"Not enough stock – only {it.qty:g} {it.unit}")
    it.qty -= body.qty
    value = body.qty * it.unit_cost
    ref = f"Issued to {ch.project_id} / {ch.name}"
    db.add(StockMove(item_id=it.id, date=calc.today(), qty=-body.qty, reference=ref))
    db.add(Expense(chapter_id=ch.id, date=calc.today(), category="Materials", description=f"{body.qty:g} × {it.name} (from stock)",
                   amount=value, status="approved", created_by=user.name, decided_by="automatic (stock issue)"))
    log(db, user, ch.project.company_id, f"Issued {body.qty:g} {it.unit} {it.name} to {ch.project_id} → {fmt_m(value)} charged, stock now {it.qty:g}")
    db.commit()
    return {"value": value, "stock_left": it.qty, "low": it.qty < it.min_qty}


@app.get("/field/options")
def field_options(user: User = Depends(require("field")), db: Session = Depends(get_db)):
    cos = scope(db, user, "all")
    ps = db.scalars(select(Project).where(Project.company_id.in_(cos)))
    items = db.scalars(select(Item).where(Item.company_id.in_(cos), Item.category == "Construction materials"))
    return {"projects": [{"id": p.id, "name": p.name, "chapters": [{"id": c.id, "name": c.name, "progress": c.progress} for c in p.chapters]} for p in ps],
            "items": [item_out(i) for i in items]}


@app.get("/my-entries")
def my_entries(user: User = Depends(require("field")), db: Session = Depends(get_db)):
    q = select(Expense).where(Expense.created_by == user.name).order_by(Expense.id.desc()).limit(10)
    return [exp_out(e) for e in db.scalars(q)]


# ---------------- approvals ----------------
@app.get("/approvals")
def approvals(company: str = "all", user: User = Depends(require("approvals")), db: Session = Depends(get_db)):
    cos = scope(db, user, company)
    base = select(Expense).join(Chapter).join(Project).where(Project.company_id.in_(cos))
    pending = []
    for e in db.scalars(base.where(Expense.status == "pending").order_by(Expense.date)):
        o = exp_out(e)
        o["chapter_left"] = e.chapter.budget - calc.chapter_spent(db, e.chapter)
        pending.append(o)
    decided = [exp_out(e) for e in db.scalars(base.where(Expense.status != "pending", Expense.decided_by != "automatic (stock issue)").order_by(Expense.id.desc()).limit(8))]
    return {"pending": pending, "decided": decided}


@app.post("/expenses/{eid}/{action}")
def decide(eid: int, action: str, user: User = Depends(require("approvals")), db: Session = Depends(get_db)):
    e = db.get(Expense, eid)
    if not e or action not in ("approve", "reject"):
        raise HTTPException(404)
    p = e.chapter.project
    scope(db, user, p.company_id)
    if e.status != "pending":
        raise HTTPException(400, "Already decided")
    e.status, e.decided_by = ("approved" if action == "approve" else "rejected"), user.name
    if action == "approve":
        if e.supplier:
            db.add(Invoice(kind="ap", company_id=p.company_id, party=e.supplier, number="(invoice to receive)",
                           issued=calc.today(), due=calc.today() + timedelta(days=30), amount=e.amount))
        log(db, user, p.company_id, f"Approved {fmt_m(e.amount)} – {e.description} on {p.id} → posted to budget" + (" and payables" if e.supplier else ""))
    else:
        log(db, user, p.company_id, f"Rejected {e.description} on {p.id}")
    db.commit()
    return exp_out(e)


# ---------------- accounting ----------------
@app.get("/invoices")
def invoices(company: str = "all", user: User = Depends(require("accounting")), db: Session = Depends(get_db)):
    cos = scope(db, user, company)
    return [inv_out(i) for i in db.scalars(select(Invoice).where(Invoice.company_id.in_(cos), Invoice.paid_on.is_(None)).order_by(Invoice.due))]


@app.post("/invoices/{iid}/pay")
def pay(iid: int, user: User = Depends(require("accounting")), db: Session = Depends(get_db)):
    i = get_or_404(db, Invoice, iid)
    scope(db, user, i.company_id)
    i.paid_on = calc.today()
    log(db, user, i.company_id, f"{'Received' if i.kind == 'ar' else 'Paid'} {fmt_m(i.amount)} – {i.party} ({i.number})")
    db.commit()
    return {"ok": True}


@app.get("/invoices/export")
def invoices_export(kind: str = Query(pattern="^(ar|ap)$"), company: str = "all", user: User = Depends(require("accounting")), db: Session = Depends(get_db)):
    rows = [["Customer" if kind == "ar" else "Supplier", "Company", "Number", "Issued", "Due", "Amount", "Aging"]]
    rows += [[i["party"], i["company_id"], i["number"], i["issued"], i["due"], i["amount"], i["aging"]] for i in invoices(company, user, db) if i["kind"] == kind]
    return csv_response(rows, "receivables.csv" if kind == "ar" else "payables.csv")


# ---------------- inventory ----------------
@app.get("/inventory")
def inventory(company: str = "all", user: User = Depends(require("inventory")), db: Session = Depends(get_db)):
    cos = scope(db, user, company)
    items = [item_out(i) for i in db.scalars(select(Item).where(Item.company_id.in_(cos)).order_by(Item.category, Item.sku))]
    moves = db.scalars(select(StockMove).join(Item).where(Item.company_id.in_(cos)).order_by(StockMove.id.desc()).limit(15))
    return {"items": items, "moves": [{"date": m.date, "sku": m.item.sku, "name": m.item.name, "qty": m.qty, "reference": m.reference} for m in moves]}


class QtyIn(BaseModel):
    qty: float = Field(gt=0)


@app.post("/inventory/{iid}/receive")
def receive(iid: int, body: QtyIn, user: User = Depends(require("inventory")), db: Session = Depends(get_db)):
    it = get_or_404(db, Item, iid)
    scope(db, user, it.company_id)
    it.qty += body.qty
    db.add(StockMove(item_id=it.id, date=calc.today(), qty=body.qty, reference="Purchase received"))
    db.add(Invoice(kind="ap", company_id=it.company_id, party=f"Supplier – {it.name}", number="(invoice to receive)",
                   issued=calc.today(), due=calc.today() + timedelta(days=30), amount=body.qty * it.unit_cost))
    log(db, user, it.company_id, f"Received {body.qty:g} {it.unit} {it.name} → stock {it.qty:g}, payable {fmt_m(body.qty * it.unit_cost)} created")
    db.commit()
    return item_out(it)


@app.post("/inventory/{iid}/sell")
def sell(iid: int, body: QtyIn, user: User = Depends(require("inventory")), db: Session = Depends(get_db)):
    it = get_or_404(db, Item, iid)
    scope(db, user, it.company_id)
    if body.qty > it.qty:
        raise HTTPException(400, "Not enough stock")
    it.qty -= body.qty
    price = round(it.unit_cost * 1.28 * body.qty)
    n = db.scalar(select(Invoice.id).order_by(Invoice.id.desc()).limit(1)) or 0
    db.add(StockMove(item_id=it.id, date=calc.today(), qty=-body.qty, reference=f"Sale – ₲ {price:,.0f}".replace(",", ".")))
    db.add(Invoice(kind="ar", company_id=it.company_id, party="Credit sales – customers", number=f"003-001-{1300 + n:07d}",
                   issued=calc.today(), due=calc.today() + timedelta(days=30), amount=price))
    log(db, user, it.company_id, f"Sold {body.qty:g} × {it.name} for {fmt_m(price)} → stock {it.qty:g}, receivable created")
    db.commit()
    return item_out(it)


# ---------------- group ----------------
@app.get("/group")
def group(user: User = Depends(require("group")), db: Session = Depends(get_db)):
    out = []
    for c in db.scalars(select(Company)):
        res = list(db.scalars(select(MonthlyResult).where(MonthlyResult.company_id == c.id)))
        invs = list(db.scalars(select(Invoice).where(Invoice.company_id == c.id, Invoice.paid_on.is_(None))))
        out.append({"id": c.id, "name": c.name, "revenue": sum(r.revenue for r in res), "cost": sum(r.cost for r in res),
                    "receivable": sum(i.amount for i in invs if i.kind == "ar"), "payable": sum(i.amount for i in invs if i.kind == "ap"),
                    "projects": db.scalar(select(Project.id).where(Project.company_id == c.id).limit(1)) is not None})
    users = [{"name": u.name, "email": u.email, "role": u.role, "companies": u.companies, "modules": sorted(PERMISSIONS[u.role])} for u in db.scalars(select(User))]
    return {"companies": out, "users": users}


# ---------------- admin ----------------
@app.post("/admin/reset")
def reset(user: User = Depends(require("admin")), db: Session = Depends(get_db)):
    # Release this request's own session first: on Postgres its open read lock on "users"
    # would otherwise block DROP TABLE inside seed() forever.
    db.close()
    from .db import seed_lock
    from .seed import seed
    with seed_lock():
        seed()
    return {"ok": True}


def csv_response(rows: list[list], name: str) -> StreamingResponse:
    buf = io.StringIO()
    buf.write("﻿")
    csv.writer(buf, delimiter=";").writerows(rows)
    buf.seek(0)
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition": f'attachment; filename="{name}"'})


from .modules import router as modules_router  # noqa: E402

app.include_router(modules_router)
