"""HR & payroll, motorcycle workshop, purchasing and (simulated) electronic invoicing."""
import random
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import calc
from .db import get_db
from .main import csv_response, fmt_m, get_or_404, inv_out, item_out, log, scope
from .models import (Chapter, Company, Employee, Expense, Invoice, Item, Project, PurchaseOrder, RepairLine, RepairOrder,
                     StockMove, User)
from .security import PERMISSIONS, require

router = APIRouter()

IPS_EMPLOYEE = 0.09   # employee contribution to IPS
IPS_EMPLOYER = 0.165  # employer contribution to IPS
PARTS_MARKUP = 1.6


# ================================================================ HR & payroll
def payroll_row(e: Employee) -> dict:
    ips_e, ips_r = e.salary * IPS_EMPLOYEE, e.salary * IPS_EMPLOYER
    return {"id": e.id, "company_id": e.company_id, "name": e.name, "ci": e.ci, "position": e.position, "department": e.department,
            "hired": e.hired, "ips_number": e.ips_number, "project_id": e.project_id, "phone": e.phone, "salary": e.salary,
            "ips_employee": ips_e, "ips_employer": ips_r, "net": e.salary - ips_e, "aguinaldo_provision": e.salary / 12,
            "employer_cost": e.salary + ips_r + e.salary / 12}


@router.get("/hr")
def hr(company: str = "all", user: User = Depends(require("hr")), db: Session = Depends(get_db)):
    cos = scope(db, user, company)
    rows = [payroll_row(e) for e in db.scalars(select(Employee).where(Employee.company_id.in_(cos)).order_by(Employee.company_id, Employee.department, Employee.salary.desc()))]
    total = {k: sum(r[k] for r in rows) for k in ("salary", "ips_employee", "ips_employer", "net", "aguinaldo_provision", "employer_cost")}
    by_project: dict[str, float] = {}
    for r in rows:
        if r["project_id"]:
            by_project[r["project_id"]] = by_project.get(r["project_id"], 0) + r["employer_cost"]
    return {"employees": rows, "total": total, "headcount": len(rows), "by_project": by_project,
            "rates": {"ips_employee": IPS_EMPLOYEE, "ips_employer": IPS_EMPLOYER}}


@router.get("/hr/payroll/export")
def payroll_export(company: str = "all", user: User = Depends(require("hr")), db: Session = Depends(get_db)):
    data = hr(company, user, db)
    rows = [["Empresa", "Nombre", "C.I.", "N° IPS", "Cargo", "Salario bruto", "IPS 9% (empleado)", "Neto a cobrar", "IPS 16,5% (empleador)"]]
    rows += [[r["company_id"], r["name"], r["ci"], r["ips_number"], r["position"], r["salary"], round(r["ips_employee"]), round(r["net"]), round(r["ips_employer"])]
             for r in data["employees"]]
    return csv_response(rows, "planilla_sueldos.csv")


# ================================================================ workshop
def ro_out(o: RepairOrder) -> dict:
    parts = [{"id": ln.id, "sku": ln.item.sku, "name": ln.item.name, "qty": ln.qty, "price": ln.price, "total": ln.qty * ln.price} for ln in o.lines]
    pt = sum(p["total"] for p in parts)
    return {"id": o.id, "number": o.number, "opened": o.opened, "customer": o.customer, "customer_ruc": o.customer_ruc, "phone": o.phone,
            "bike": o.bike, "plate": o.plate, "km": o.km, "problem": o.problem, "mechanic": o.mechanic, "status": o.status,
            "labour": o.labour, "parts": parts, "parts_total": pt, "total": pt + o.labour, "invoice_id": o.invoice_id}


@router.get("/workshop")
def workshop(user: User = Depends(require("workshop")), db: Session = Depends(get_db)):
    scope(db, user, "moto")
    orders = [ro_out(o) for o in db.scalars(select(RepairOrder).order_by(RepairOrder.id.desc()))]
    parts = [item_out(i) for i in db.scalars(select(Item).where(Item.company_id == "moto", Item.category == "Spare parts"))]
    mechanics = [e.name for e in db.scalars(select(Employee).where(Employee.company_id == "moto", Employee.department == "Taller"))]
    return {"orders": orders, "parts": parts, "mechanics": mechanics}


class RepairIn(BaseModel):
    customer: str = Field(min_length=2)
    customer_ruc: str = ""
    phone: str = ""
    bike: str
    plate: str
    km: int = 0
    problem: str = Field(min_length=2)
    mechanic: str


@router.post("/workshop")
def open_order(body: RepairIn, user: User = Depends(require("workshop")), db: Session = Depends(get_db)):
    scope(db, user, "moto")
    last = db.scalar(select(RepairOrder.number).order_by(RepairOrder.id.desc()).limit(1)) or "OT-000000"
    o = RepairOrder(number=f"OT-{int(last[3:]) + 1:06d}", opened=calc.today(), **body.model_dump())
    db.add(o)
    log(db, user, "moto", f"Abrió {o.number} – {body.bike} ({body.plate}) de {body.customer}: {body.problem}")
    db.commit()
    return ro_out(o)


class PartIn(BaseModel):
    item_id: int
    qty: float = Field(gt=0)


@router.post("/workshop/{oid}/parts")
def add_part(oid: int, body: PartIn, user: User = Depends(require("workshop")), db: Session = Depends(get_db)):
    o, it = get_or_404(db, RepairOrder, oid), get_or_404(db, Item, body.item_id)
    if o.status == "delivered":
        raise HTTPException(400, "Order already delivered")
    if body.qty > it.qty:
        raise HTTPException(400, f"Not enough stock – only {it.qty:g} {it.unit}")
    it.qty -= body.qty
    db.add(RepairLine(order_id=o.id, item_id=it.id, qty=body.qty, price=round(it.unit_cost * PARTS_MARKUP, -3)))
    db.add(StockMove(item_id=it.id, date=calc.today(), qty=-body.qty, reference=f"Consumo taller – {o.number}"))
    if o.status == "received":
        o.status = "in_progress"
    log(db, user, "moto", f"{o.number}: usó {body.qty:g} × {it.name} (stock {it.qty:g})")
    db.commit()
    db.refresh(o)
    return ro_out(o)


class LabourIn(BaseModel):
    labour: float = Field(ge=0)


@router.post("/workshop/{oid}/labour")
def set_labour(oid: int, body: LabourIn, user: User = Depends(require("workshop")), db: Session = Depends(get_db)):
    o = get_or_404(db, RepairOrder, oid)
    o.labour = body.labour
    db.commit()
    return ro_out(o)


class StatusIn(BaseModel):
    status: str = Field(pattern="^(received|in_progress|ready)$")


@router.post("/workshop/{oid}/status")
def set_status(oid: int, body: StatusIn, user: User = Depends(require("workshop")), db: Session = Depends(get_db)):
    o = get_or_404(db, RepairOrder, oid)
    o.status = body.status
    log(db, user, "moto", f"{o.number}: estado → {body.status.replace('_', ' ')}")
    db.commit()
    return ro_out(o)


@router.post("/workshop/{oid}/deliver")
def deliver(oid: int, user: User = Depends(require("workshop")), db: Session = Depends(get_db)):
    o = get_or_404(db, RepairOrder, oid)
    if o.status == "delivered":
        raise HTTPException(400, "Already delivered")
    total = ro_out(o)["total"]
    if total <= 0:
        raise HTTPException(400, "Add labour or parts before invoicing")
    inv = issue_invoice(db, "moto", o.customer, o.customer_ruc, total, None, paid=True)
    o.status, o.invoice_id = "delivered", inv.id
    log(db, user, "moto", f"Entregó {o.number} y emitió factura electrónica {inv.number} – {fmt_m(total)}")
    db.commit()
    return {"order": ro_out(o), "invoice_id": inv.id}


# ================================================================ purchasing
def po_out(p: PurchaseOrder) -> dict:
    ch = p.chapter
    return {"id": p.id, "number": p.number, "company_id": p.company_id, "requested": p.requested, "requested_by": p.requested_by,
            "supplier": p.supplier, "supplier_ruc": p.supplier_ruc, "description": p.description, "qty": p.qty, "unit": p.unit,
            "unit_price": p.unit_price, "total": p.qty * p.unit_price, "status": p.status, "approved_by": p.approved_by,
            "destination": f"{ch.project_id} / {ch.name}" if ch else (f"Stock – {p.item.location}" if p.item else "—"),
            "project_id": ch.project_id if ch else None}


@router.get("/purchases")
def purchases(company: str = "all", user: User = Depends(require("purchasing")), db: Session = Depends(get_db)):
    cos = scope(db, user, company)
    rows = [po_out(p) for p in db.scalars(select(PurchaseOrder).where(PurchaseOrder.company_id.in_(cos)).order_by(PurchaseOrder.id.desc()))]
    projects = db.scalars(select(Project).where(Project.company_id.in_(cos)))
    items = db.scalars(select(Item).where(Item.company_id.in_(cos), Item.category.in_(["Construction materials", "Spare parts"])))
    suppliers = sorted({(i.party, i.party_ruc) for i in db.scalars(select(Invoice).where(Invoice.kind == "ap", Invoice.company_id.in_(cos)))
                        if "interempresa" not in i.party and not i.party.startswith("Supplier")})
    return {"orders": rows, "can_approve": "purchasing_approve" in PERMISSIONS[user.role],
            "options": {"chapters": [{"id": c.id, "label": f"{p.id} – {p.name} / {c.name}", "company_id": p.company_id} for p in projects for c in p.chapters],
                        "items": [{"id": i.id, "label": f"{i.name} (stock {i.qty:g} {i.unit})", "unit": i.unit, "unit_cost": i.unit_cost, "company_id": i.company_id} for i in items],
                        "suppliers": [{"name": n, "ruc": r} for n, r in suppliers]}}


class PurchaseIn(BaseModel):
    supplier: str = Field(min_length=2)
    supplier_ruc: str = ""
    chapter_id: int | None = None
    item_id: int | None = None
    description: str = Field(min_length=2)
    qty: float = Field(gt=0)
    unit: str = "u"
    unit_price: float = Field(gt=0)


@router.post("/purchases")
def request_purchase(body: PurchaseIn, user: User = Depends(require("purchasing")), db: Session = Depends(get_db)):
    if body.chapter_id:
        co = get_or_404(db, Chapter, body.chapter_id).project.company_id
    elif body.item_id:
        co = get_or_404(db, Item, body.item_id).company_id
    else:
        raise HTTPException(400, "Choose a project chapter or a stock item")
    scope(db, user, co)
    p = PurchaseOrder(company_id=co, requested=calc.today(), requested_by=user.name, status="requested", **body.model_dump())
    db.add(p)
    log(db, user, co, f"Solicitó compra: {body.description} x {body.qty:g} – {body.supplier} ({fmt_m(body.qty * body.unit_price)})")
    db.commit()
    return po_out(p)


@router.post("/purchases/{pid}/{action}")
def purchase_action(pid: int, action: str, user: User = Depends(require("purchasing")), db: Session = Depends(get_db)):
    p = get_or_404(db, PurchaseOrder, pid)
    scope(db, user, p.company_id)
    total = p.qty * p.unit_price
    if action in ("approve", "reject"):
        if "purchasing_approve" not in PERMISSIONS[user.role]:
            raise HTTPException(403, "Only management or accounting can approve purchases")
        if p.status != "requested":
            raise HTTPException(400, "Already decided")
        if action == "approve":
            last = db.scalar(select(PurchaseOrder.number).where(PurchaseOrder.number != "").order_by(PurchaseOrder.number.desc()).limit(1)) or "OC-2026-0400"
            p.number, p.status, p.approved_by = f"OC-2026-{int(last[-4:]) + 1:04d}", "ordered", user.name
            log(db, user, p.company_id, f"Aprobó {p.number} – {p.description} ({fmt_m(total)}) a {p.supplier}")
        else:
            p.status, p.approved_by = "rejected", user.name
            log(db, user, p.company_id, f"Rechazó solicitud de compra: {p.description}")
    elif action == "receive":
        if p.status != "ordered":
            raise HTTPException(400, "Only ordered purchases can be received")
        p.status = "received"
        if p.item_id:
            p.item.qty += p.qty
            db.add(StockMove(item_id=p.item_id, date=calc.today(), qty=p.qty, reference=f"Recepción {p.number} – {p.supplier}"))
        if p.chapter_id:
            db.add(Expense(chapter_id=p.chapter_id, date=calc.today(), category="Materials", description=f"{p.description} x {p.qty:g} {p.unit} ({p.number})",
                           supplier=p.supplier, amount=total, status="approved", created_by=user.name, decided_by=f"{p.approved_by} ({p.number})"))
        db.add(Invoice(kind="ap", company_id=p.company_id, party=p.supplier, party_ruc=p.supplier_ruc,
                       number=f"001-001-{random.randint(1000, 99999):07d}", timbrado=str(random.randint(15_000_000, 16_999_999)),
                       issued=calc.today(), due=calc.today() + timedelta(days=30), amount=total))
        log(db, user, p.company_id, f"Recibió {p.number} – {p.description}: " +
            ("stock actualizado, " if p.item_id else f"costo cargado a {p.chapter.project_id}, ") + "factura de proveedor registrada")
    else:
        raise HTTPException(404)
    db.commit()
    return po_out(p)


# ================================================================ electronic invoicing (SIMULATED)
def next_number(db: Session, co: Company) -> str:
    nums = [n for n in db.scalars(select(Invoice.number).where(Invoice.company_id == co.id, Invoice.kind == "ar", Invoice.number.like(f"{co.point}-%")))]
    last = max((int(n.split("-")[-1]) for n in nums), default=0)
    return f"{co.point}-{last + 1:07d}"


def issue_invoice(db: Session, company_id: str, party: str, party_ruc: str, amount: float, project_id: str | None, paid=False) -> Invoice:
    co = db.get(Company, company_id)
    today = calc.today()
    inv = Invoice(kind="ar", company_id=co.id, party=party, party_ruc=party_ruc, number=next_number(db, co), timbrado=co.timbrado,
                  cdc="01" + "".join(str(random.randint(0, 9)) for _ in range(42)), sifen_status="approved", issued=today,
                  due=today if paid else today + timedelta(days=30), amount=amount, project_id=project_id, paid_on=today if paid else None)
    db.add(inv)
    db.flush()
    return inv


class EInvoiceIn(BaseModel):
    company_id: str
    party: str = Field(min_length=2)
    party_ruc: str = ""
    amount: float = Field(gt=0)
    project_id: str | None = None


@router.post("/einvoice")
def new_einvoice(body: EInvoiceIn, user: User = Depends(require("accounting")), db: Session = Depends(get_db)):
    scope(db, user, body.company_id)
    inv = issue_invoice(db, body.company_id, body.party, body.party_ruc, body.amount, body.project_id)
    log(db, user, body.company_id, f"Emitió factura electrónica {inv.number} a {body.party} – {fmt_m(body.amount)} (SIFEN: aprobado, simulado)")
    db.commit()
    return inv_out(inv)


@router.get("/invoices/{iid}/einvoice")
def einvoice(iid: int, user: User = Depends(require("accounting")), db: Session = Depends(get_db)):
    i = get_or_404(db, Invoice, iid)
    scope(db, user, i.company_id)
    if i.kind != "ar":
        raise HTTPException(400, "Only issued (sales) invoices are electronic documents")
    co = db.get(Company, i.company_id)
    return {**inv_out(i), "cdc": i.cdc, "issuer": {"name": co.legal_name, "ruc": co.ruc, "address": co.address, "timbrado": co.timbrado},
            "iva10": round(i.amount / 11), "simulated": True}
