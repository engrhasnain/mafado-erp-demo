export type Company = { id: string; name: string };
export type User = {
  id: number; email: string; name: string; role: "director" | "accountant" | "supervisor" | "workshop";
  modules: string[]; companies: Company[]; all_companies: boolean;
};
export type Status = "on_track" | "at_risk" | "critical";

export type ProjectSummary = {
  id: string; company_id: string; name: string; client: string; cost_center: string;
  budget: number; spent: number; earned: number; progress: number; planned_progress: number; schedule_gap: number;
  cost_deviation: number; cost_deviation_pct: number; est_hours: number; actual_hours: number; earned_hours: number;
  hours_deviation_pct: number; forecast: number; forecast_margin: number; start: number; end: number; status: Status;
  pending_approvals: number;
};
export type Chapter = {
  id: number; name: string; budget: number; spent: number; progress: number; planned_progress: number; earned: number;
  deviation_pct: number; forecast: number; plan_start: number; plan_end: number; behind: boolean;
};
export type ExpenseRow = {
  id: number; project_id: string; project: string; chapter_id: number; chapter: string; date: string; category: string;
  description: string; supplier: string; amount: number; status: "pending" | "approved" | "rejected";
  created_by: string; decided_by: string; chapter_left?: number;
};
export type InvoiceRow = {
  id: number; kind: "ar" | "ap"; company_id: string; party: string; number: string; issued: string; due: string;
  amount: number; project_id: string | null; aging: "current" | "1-30" | "31-60" | "60+";
  party_ruc: string; timbrado: string; sifen_status: string;
};
export type ProjectDetail = ProjectSummary & {
  chapters: Chapter[]; now: number;
  curve: { m: number; planned: number; actual?: number; cost?: number }[];
  expenses: ExpenseRow[]; hours: { date: string; crew: string; hours: number }[]; invoices: InvoiceRow[];
};
export type ItemRow = {
  id: number; company_id: string; category: string; sku: string; name: string; qty: number; min_qty: number;
  unit: string; unit_cost: number; location: string; value: number; low: boolean;
};
export type Alert = { level: "critical" | "warning" | "info"; type: string; text: string; link: string };
export type Dashboard = {
  kpis: {
    projects: number; projects_attention: number; budget: number; spent: number; overrun: number; receivable: number;
    receivable_overdue: number; payable: number; payable_soon: number; stock_value: number;
  };
  alerts: Alert[]; projects: ProjectSummary[];
  monthly: { month: string; revenue: number; cost: number }[];
  activity: { at: string; user: string; message: string }[];
};

export type EInvoice = InvoiceRow & {
  cdc: string; iva10: number; simulated: boolean;
  issuer: { name: string; ruc: string; address: string; timbrado: string };
};
