from datetime import date, datetime

from sqlalchemy import Date, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


class Company(Base):
    __tablename__ = "companies"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String)
    kind: Mapped[str] = mapped_column(String)  # construction, logistics, retail, sole
    legal_name: Mapped[str] = mapped_column(String, default="")
    ruc: Mapped[str] = mapped_column(String, default="")
    address: Mapped[str] = mapped_column(String, default="")
    timbrado: Mapped[str] = mapped_column(String, default="")
    point: Mapped[str] = mapped_column(String, default="001-001")  # establishment-expedition point


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(String, unique=True)
    name: Mapped[str] = mapped_column(String)
    role: Mapped[str] = mapped_column(String)  # director, accountant, supervisor, workshop
    companies: Mapped[str] = mapped_column(String)  # "*" or comma separated ids
    password_hash: Mapped[str] = mapped_column(String)

    def company_ids(self, all_ids: list[str]) -> list[str]:
        return all_ids if self.companies == "*" else self.companies.split(",")


class Project(Base):
    __tablename__ = "projects"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id"))
    name: Mapped[str] = mapped_column(String)
    client: Mapped[str] = mapped_column(String)
    cost_center: Mapped[str] = mapped_column(String)
    est_hours: Mapped[float] = mapped_column(Float)
    base_hours: Mapped[float] = mapped_column(Float, default=0)  # hours before the system went live
    chapters: Mapped[list["Chapter"]] = relationship(back_populates="project", order_by="Chapter.id")


class Chapter(Base):
    __tablename__ = "chapters"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"))
    name: Mapped[str] = mapped_column(String)
    budget: Mapped[float] = mapped_column(Float)
    base_spent: Mapped[float] = mapped_column(Float, default=0)  # cost before the system went live
    progress: Mapped[float] = mapped_column(Float, default=0)
    plan_start: Mapped[float] = mapped_column(Float)  # month index, Jan 2026 = 0
    plan_end: Mapped[float] = mapped_column(Float)
    project: Mapped[Project] = relationship(back_populates="chapters")


class Expense(Base):
    __tablename__ = "expenses"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    chapter_id: Mapped[int] = mapped_column(ForeignKey("chapters.id"))
    date: Mapped[date] = mapped_column(Date)
    category: Mapped[str] = mapped_column(String)
    description: Mapped[str] = mapped_column(String)
    supplier: Mapped[str] = mapped_column(String, default="")
    amount: Mapped[float] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String, default="pending")  # pending, approved, rejected
    created_by: Mapped[str] = mapped_column(String)
    decided_by: Mapped[str] = mapped_column(String, default="")
    chapter: Mapped[Chapter] = relationship()


class HoursEntry(Base):
    __tablename__ = "hours"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"))
    date: Mapped[date] = mapped_column(Date)
    crew: Mapped[str] = mapped_column(String)
    hours: Mapped[float] = mapped_column(Float)


class Invoice(Base):
    __tablename__ = "invoices"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    kind: Mapped[str] = mapped_column(String)  # ar (customer) / ap (supplier)
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id"))
    party: Mapped[str] = mapped_column(String)
    party_ruc: Mapped[str] = mapped_column(String, default="")
    timbrado: Mapped[str] = mapped_column(String, default="")
    cdc: Mapped[str] = mapped_column(String, default="")  # e-invoice control code (simulated SIFEN)
    sifen_status: Mapped[str] = mapped_column(String, default="")  # "", approved
    number: Mapped[str] = mapped_column(String)
    issued: Mapped[date] = mapped_column(Date)
    due: Mapped[date] = mapped_column(Date)
    amount: Mapped[float] = mapped_column(Float)
    project_id: Mapped[str | None] = mapped_column(String, nullable=True)
    paid_on: Mapped[date | None] = mapped_column(Date, nullable=True)


class Item(Base):
    __tablename__ = "items"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id"))
    category: Mapped[str] = mapped_column(String)
    sku: Mapped[str] = mapped_column(String, unique=True)
    name: Mapped[str] = mapped_column(String)
    qty: Mapped[float] = mapped_column(Float)
    min_qty: Mapped[float] = mapped_column(Float)
    unit: Mapped[str] = mapped_column(String)
    unit_cost: Mapped[float] = mapped_column(Float)
    location: Mapped[str] = mapped_column(String)


class StockMove(Base):
    __tablename__ = "stock_moves"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id"))
    date: Mapped[date] = mapped_column(Date)
    qty: Mapped[float] = mapped_column(Float)
    reference: Mapped[str] = mapped_column(String)
    item: Mapped[Item] = relationship()


class MonthlyResult(Base):
    __tablename__ = "monthly_results"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id"))
    month: Mapped[str] = mapped_column(String)  # "2026-07"
    revenue: Mapped[float] = mapped_column(Float)
    cost: Mapped[float] = mapped_column(Float)


class Activity(Base):
    __tablename__ = "activity"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    at: Mapped[datetime] = mapped_column(DateTime)
    user: Mapped[str] = mapped_column(String)
    company_id: Mapped[str] = mapped_column(String)
    message: Mapped[str] = mapped_column(String)


class Employee(Base):
    __tablename__ = "employees"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id"))
    name: Mapped[str] = mapped_column(String)
    ci: Mapped[str] = mapped_column(String)
    position: Mapped[str] = mapped_column(String)
    department: Mapped[str] = mapped_column(String)
    salary: Mapped[float] = mapped_column(Float)
    hired: Mapped[date] = mapped_column(Date)
    ips_number: Mapped[str] = mapped_column(String)
    project_id: Mapped[str | None] = mapped_column(String, nullable=True)
    phone: Mapped[str] = mapped_column(String, default="")


class RepairOrder(Base):
    __tablename__ = "repair_orders"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    number: Mapped[str] = mapped_column(String)
    opened: Mapped[date] = mapped_column(Date)
    customer: Mapped[str] = mapped_column(String)
    customer_ruc: Mapped[str] = mapped_column(String, default="")
    phone: Mapped[str] = mapped_column(String, default="")
    bike: Mapped[str] = mapped_column(String)
    plate: Mapped[str] = mapped_column(String)
    km: Mapped[int] = mapped_column(Integer, default=0)
    problem: Mapped[str] = mapped_column(String)
    mechanic: Mapped[str] = mapped_column(String)
    labour: Mapped[float] = mapped_column(Float, default=0)
    status: Mapped[str] = mapped_column(String, default="received")  # received, in_progress, ready, delivered
    invoice_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    lines: Mapped[list["RepairLine"]] = relationship(order_by="RepairLine.id")


class RepairLine(Base):
    __tablename__ = "repair_lines"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("repair_orders.id"))
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id"))
    qty: Mapped[float] = mapped_column(Float)
    price: Mapped[float] = mapped_column(Float)
    item: Mapped[Item] = relationship()


class PurchaseOrder(Base):
    __tablename__ = "purchase_orders"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    number: Mapped[str] = mapped_column(String, default="")
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id"))
    requested: Mapped[date] = mapped_column(Date)
    requested_by: Mapped[str] = mapped_column(String)
    supplier: Mapped[str] = mapped_column(String)
    supplier_ruc: Mapped[str] = mapped_column(String, default="")
    chapter_id: Mapped[int | None] = mapped_column(ForeignKey("chapters.id"), nullable=True)
    item_id: Mapped[int | None] = mapped_column(ForeignKey("items.id"), nullable=True)
    description: Mapped[str] = mapped_column(String)
    qty: Mapped[float] = mapped_column(Float)
    unit: Mapped[str] = mapped_column(String, default="u")
    unit_price: Mapped[float] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String, default="requested")  # requested, ordered, received, rejected
    approved_by: Mapped[str] = mapped_column(String, default="")
    chapter: Mapped[Chapter | None] = relationship()
    item: Mapped[Item | None] = relationship()
