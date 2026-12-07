"use client";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Banknote, Boxes, HardHat, Receipt, TrendingDown, Wallet } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useSession } from "@/lib/session";
import { useApi } from "@/lib/useApi";
import { gsM, ym } from "@/lib/api";
import type { Dashboard } from "@/lib/types";
import { Badge, Card, ErrorBox, Kpi, Loading, PageHeader } from "@/components/ui";
import { ProjectTable } from "@/components/ProjectTable";

const LEVEL = { critical: "red", warning: "amber", info: "blue" } as const;

export default function DashboardPage() {
  const { company, user } = useSession();
  const { data, error } = useApi<Dashboard>(`/dashboard?company=${company}`);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  const k = data.kpis;
  const coName = company === "all" ? "All companies" : user?.companies.find((c) => c.id === company)?.name;
  const monthly = data.monthly.map((m) => ({ month: ym(m.month), Revenue: Math.round(m.revenue / 1e6), Cost: Math.round(m.cost / 1e6) }));
  const last = data.monthly.at(-1);

  return (
    <>
      <PageHeader title="Management dashboard" subtitle={`${coName} · live figures, no manual consolidation`} />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi icon={HardHat} label="Active projects" value={k.projects} sub={`${k.projects_attention} need attention`} tone={k.projects_attention ? "warn" : undefined} />
        <Kpi icon={Banknote} label="Contracted budget" value={gsM(k.budget)} sub={`spent ${gsM(k.spent)}`} />
        <Kpi icon={TrendingDown} label="Cost overrun" value={gsM(k.overrun)} sub="vs value of work done" tone={k.overrun ? "bad" : "good"} />
        <Kpi icon={Receipt} label="Receivable" value={gsM(k.receivable)} sub={<span className="text-red-600">{gsM(k.receivable_overdue)} overdue</span>} />
        <Kpi icon={Wallet} label="Payable" value={gsM(k.payable)} sub={`${gsM(k.payable_soon)} due in 10 days`} />
        <Kpi icon={Boxes} label="Stock value" value={gsM(k.stock_value)} />
      </div>

      <div className="mb-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2" pad={false}
          title={<span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-amber-500" /> What needs attention today</span>}
          actions={<Badge tone="slate">{data.alerts.length}</Badge>}>
          <ul className="divide-y divide-slate-100">
            {data.alerts.length === 0 && <li className="px-5 py-4 text-sm text-slate-500">All clear.</li>}
            {data.alerts.map((a, i) => (
              <li key={i}>
                <Link href={a.link} className="group flex items-center gap-3 px-5 py-3 text-sm hover:bg-slate-50">
                  <Badge tone={LEVEL[a.level]} className="w-20 justify-center">{a.type}</Badge>
                  <span className="flex-1 text-slate-700">{a.text}</span>
                  <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-slate-500" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Recent activity" pad={false}>
          <ul className="max-h-[420px] divide-y divide-slate-100 overflow-auto">
            {data.activity.map((a, i) => (
              <li key={i} className="px-5 py-3">
                <div className="text-sm text-slate-700">{a.message}</div>
                <div className="mt-0.5 text-xs text-slate-400">{new Date(a.at).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })} · {a.user}</div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card title="Project portfolio" pad={false} className="mb-6" actions={<Link href="/projects" className="text-sm font-medium text-blue-700 hover:underline">All projects →</Link>}>
        <ProjectTable projects={data.projects} />
      </Card>

      <Card title="Revenue vs cost · last 6 months (₲ millions)"
        actions={last && <span className="text-sm text-slate-500">December margin <b className="text-slate-900">{(((last.revenue - last.cost) / last.revenue) * 100).toFixed(1)}%</b></span>}>
        <div className="h-72">
          <ResponsiveContainer>
            <BarChart data={monthly} barGap={4}>
              <CartesianGrid vertical={false} stroke="#eef1f5" />
              <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#64748b" }} />
              <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#64748b" }} />
              <Tooltip formatter={(v) => `₲ ${Number(v).toLocaleString("es-PY")} M`} cursor={{ fill: "#f1f5f9" }} />
              <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Revenue" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Cost" fill="#93c5fd" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </>
  );
}
