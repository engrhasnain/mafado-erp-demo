# Mafado Group – Operations Platform (demo)

A working demo for Mafado: construction project control, accounting, inventory and multi-company management.
All data is fictional but realistic for Paraguay: Spanish names, RUCs with valid check digits, the 001-001-0000000 invoice format with timbrado, IPS payroll, and months of history. No real company or person is used.

## Run it locally
Double-click `start-demo.bat`. It opens http://localhost:3000.

Or start the two parts yourself, from this folder:
```
uv run --project backend uvicorn api.index:app --port 8000   # API under /api
npm install && npm run dev                                   # web app; /api is forwarded to :8000
```

## Deploy to Vercel (one project)
The repository root is the Next.js app. The FastAPI back end runs as a Vercel Python function (`api/index.py`), and `vercel.json` sends every `/api/*` request to it.

1. Push this folder to GitHub and import the repository in Vercel. The framework (Next.js) is detected automatically.
2. Add a database: in the Vercel project, open **Storage → Create → Neon (Postgres)** and connect it. This sets `DATABASE_URL`.
3. In **Settings → Environment Variables**, add `MAFADO_SECRET` with a long random string.
4. Deploy. The first request creates the tables and loads the demo data.

Without a database the app still works, but it uses a temporary SQLite file that resets whenever Vercel starts a new instance. Use Neon for the client demo.

## Demo accounts (password `demo1234`)
| Email | Role | Sees |
|---|---|---|
| director@mafado.demo | Director | Everything, all companies |
| contabilidad@mafado.demo | Accountant | Dashboard, projects, approvals, accounting, group |
| obra@mafado.demo | Site supervisor | Field entry and projects (Mafado only) |
| taller@mafado.demo | Workshop | Repair orders, inventory, purchase requests (motorcycle business only) |

The director can reset all data from the sidebar ("Reset demo data"), or run `uv run python -m app.seed` in `backend`.

## Modules
Dashboard · Projects (budget by chapter, progress curve, schedule) · Approvals · Field entry · **Purchasing** (request → approve → order → receive) ·
Accounting (receivables and payables, aging, **electronic invoice view, SIFEN simulated**) · Inventory · **Motorcycle workshop** (repair orders) ·
**HR & payroll** (IPS 9% employee, 16.5% employer, aguinaldo provision) · Group overview.

> SIFEN is **simulated**: invoices get a 44-digit control code (CDC) and an "approved" status, but nothing is sent to SET. The QR is an illustration, not a scannable code.

## Stack
- **/** (root): Next.js 16 app. **api/index.py** is the Vercel entry point that serves the FastAPI app under `/api`.
- **backend/**: FastAPI and SQLAlchemy (Postgres on Vercel, SQLite locally), JWT login, role permissions per module and per company.
  - `app/calc.py`: project control maths (value of work done, cost and hours deviation, schedule gap, forecast final cost).
  - `app/seed.py`: the sample data.
- **src/**: Next.js App Router pages, TypeScript, Tailwind CSS 4, Recharts.

## Meeting script (5 min)
1. Log in as **Site supervisor**, open Field entry, and log a ₲ 50,000,000 cost on P-104 Villa Morra › Finishes, with a supplier.
2. Sign out and log in as **Director**. Approvals shows a badge and the warning "Exceeds chapter budget". Approve the cost.
3. On the **Dashboard**, the alerts, figures and activity feed have all updated.
4. Open **Villa Morra** to show the chapter budget, the progress curve and the schedule chart, then click Export to Excel.
5. Open **Accounting** to show the new supplier payable and the aging summary.
6. Open **Group overview**, then switch company to the motorcycle business and open Inventory › Sell 1.
