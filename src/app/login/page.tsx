"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, HardHat, Calculator, Wrench, ShieldCheck } from "lucide-react";
import { HOME, useSession } from "@/lib/session";
import { Button, Field, inputCls } from "@/components/ui";

const DEMO = [
  { email: "director@mafado.demo", role: "Director", desc: "All companies, all modules, approvals", icon: ShieldCheck },
  { email: "contabilidad@mafado.demo", role: "Accountant", desc: "E-invoices, receivables, payables, payroll", icon: Calculator },
  { email: "obra@mafado.demo", role: "Site supervisor", desc: "Logs costs, hours, progress, purchase requests", icon: HardHat },
  { email: "taller@mafado.demo", role: "Workshop", desc: "Repair orders, motorcycles & parts stock", icon: Wrench },
];

export default function Login() {
  const { login } = useSession();
  const router = useRouter();
  const [email, setEmail] = useState("director@mafado.demo");
  const [password, setPassword] = useState("demo1234");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e?: React.FormEvent, as?: string) {
    e?.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const u = await login(as ?? email, as ? "demo1234" : password);
      router.replace(HOME[u.role]);
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-gradient-to-br from-slate-900 via-blue-950 to-blue-800 p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/10"><Building2 className="h-5 w-5" /></div>
          <span className="text-lg font-semibold">Mafado Group</span>
        </div>
        <div>
          <h1 className="text-4xl font-semibold leading-tight">One platform for projects, money and stock.</h1>
          <p className="mt-4 max-w-md text-blue-100/80">
            Budgets, hours and progress for every construction project, plus receivables, payables and inventory for every company in the group, in real time and without spreadsheet consolidation.
          </p>
          <div className="mt-10 grid max-w-md grid-cols-3 gap-4 text-sm">
            {[["5", "companies"], ["1", "source of truth"], ["0", "re-typing"]].map(([n, l]) => (
              <div key={l} className="rounded-lg bg-white/5 p-3"><div className="text-2xl font-semibold">{n}</div><div className="text-blue-100/70">{l}</div></div>
            ))}
          </div>
        </div>
        <p className="text-xs text-blue-100/50">Demo environment · fictional sample data</p>
      </div>

      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <h2 className="text-2xl font-semibold text-slate-900">Sign in</h2>
          <p className="mt-1 text-sm text-slate-500">Use your company account.</p>
          <form onSubmit={submit} className="mt-6 space-y-4">
            <Field label="Email"><input className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></Field>
            <Field label="Password"><input className={inputCls} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></Field>
            {err && <p className="text-sm text-red-600">{err}</p>}
            <Button className="w-full" loading={busy}>Sign in</Button>
          </form>

          <div className="mt-8">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Demo accounts · one click</p>
            <div className="grid gap-2">
              {DEMO.map((d) => (
                <button key={d.email} onClick={() => submit(undefined, d.email)} disabled={busy}
                  className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-3 text-left transition hover:border-blue-600 hover:bg-blue-50/40">
                  <d.icon className="h-5 w-5 text-blue-700" />
                  <div className="flex-1"><div className="text-sm font-medium text-slate-900">{d.role}</div><div className="text-xs text-slate-500">{d.desc}</div></div>
                  <span className="text-xs text-slate-400">{d.email}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
