"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Download } from "lucide-react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useSession } from "@/lib/session";
import { useApi } from "@/lib/useApi";
import { download, fdate, gs, gsM, monthLabel, pct } from "@/lib/api";
import type { ProjectDetail } from "@/lib/types";
import { Badge, Button, Card, ErrorBox, Kpi, Loading, PageHeader, Progress, StatusBadge, devTone, num, td, th } from "@/components/ui";

const EXP_TONE = { pending: "amber", approved: "green", rejected: "red" } as const;

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useSession();
  const { data: p, error } = useApi<ProjectDetail>(`/projects/${id}`);
  if (error) return <ErrorBox error={error} />;
  if (!p) return <Loading />;

  const span = p.end - p.start;
  const x = (m: number) => ((m - p.start) / span) * 100;

  return (
    <>
      <Link href="/projects" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" /> All projects</Link>
      <PageHeader
        title={<span className="flex items-center gap-3">{p.name} <StatusBadge status={p.status} /></span>}
        subtitle={`${p.id} · Client: ${p.client} · ${p.cost_center} · ${monthLabel(p.start)} → ${monthLabel(p.end)}`}
        actions={<Button variant="secondary" onClick={async () => toast(`Downloaded ${await download(`/projects/${p.id}/export`)}`)}><Download className="h-4 w-4" /> Export to Excel</Button>}
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4 xl:grid-cols-7">
        <Kpi label="Budget" value={gsM(p.budget)} />
        <Kpi label="Spent to date" value={gsM(p.spent)} sub={`${((p.spent / p.budget) * 100).toFixed(0)}% of budget`} />
        <Kpi label="Value of work done" value={gsM(p.earned)} sub={`${p.progress.toFixed(1)}% complete`} />
        <Kpi label="Cost deviation" value={gsM(p.cost_deviation)} sub={pct(p.cost_deviation_pct)} tone={p.cost_deviation_pct > 10 ? "bad" : p.cost_deviation_pct > 3 ? "warn" : "good"} />
        <Kpi label="Schedule" value={`${p.schedule_gap >= 0 ? "+" : ""}${p.schedule_gap.toFixed(0)} pts`} sub={`plan today ${p.planned_progress.toFixed(0)}%`} tone={p.schedule_gap < -10 ? "bad" : p.schedule_gap < -4 ? "warn" : "good"} />
        <Kpi label="Hours (actual / earned)" value={Math.round(p.actual_hours).toLocaleString("es-PY")} sub={`vs ${Math.round(p.earned_hours).toLocaleString("es-PY")} earned · ${pct(p.hours_deviation_pct, 0)}`} tone={p.hours_deviation_pct > 15 ? "bad" : p.hours_deviation_pct > 5 ? "warn" : "good"} />
        <Kpi label="Forecast final cost" value={gsM(p.forecast)} sub={`${p.forecast > p.budget ? "over" : "under"} budget by ${gsM(Math.abs(p.forecast_margin))}`} tone={p.forecast > p.budget ? "bad" : "good"} />
      </div>

      <Card title="Budget by chapter · estimated vs actual" pad={false} className="mb-6">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr>
                <th className={th}>Chapter</th><th className={`${th} ${num}`}>Budget</th><th className={`${th} ${num}`}>Spent</th>
                <th className={th}>Progress vs plan</th><th className={`${th} ${num}`}>Value of work</th>
                <th className={`${th} ${num}`}>Deviation</th><th className={`${th} ${num}`}>Forecast</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {p.chapters.map((c) => (
                <tr key={c.id}>
                  <td className={`${td} font-medium text-slate-900`}>{c.name}</td>
                  <td className={`${td} ${num}`}>{gsM(c.budget)}</td>
                  <td className={`${td} ${num}`}>{gsM(c.spent)}</td>
                  <td className={`${td} w-52`}><Progress value={c.progress} plan={c.planned_progress} danger={c.behind} /><div className="mt-1 text-xs text-slate-500">{c.progress}% · plan {c.planned_progress.toFixed(0)}%</div></td>
                  <td className={`${td} ${num}`}>{gsM(c.earned)}</td>
                  <td className={`${td} ${num} font-medium ${devTone(c.deviation_pct)}`}>{c.spent || c.earned ? pct(c.deviation_pct) : "—"}</td>
                  <td className={`${td} ${num} ${c.forecast > c.budget * 1.03 ? "font-medium text-red-600" : ""}`}>{gsM(c.forecast)}</td>
                </tr>
              ))}
              <tr className="bg-slate-50 font-semibold">
                <td className={td}>Total</td><td className={`${td} ${num}`}>{gsM(p.budget)}</td><td className={`${td} ${num}`}>{gsM(p.spent)}</td>
                <td className={td}>{p.progress.toFixed(0)}%</td><td className={`${td} ${num}`}>{gsM(p.earned)}</td>
                <td className={`${td} ${num} ${devTone(p.cost_deviation_pct)}`}>{pct(p.cost_deviation_pct)}</td><td className={`${td} ${num}`}>{gsM(p.forecast)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mb-6 grid gap-6 xl:grid-cols-2">
        <Card title="Progress curve · plan vs actual">
          <div className="h-72">
            <ResponsiveContainer>
              <LineChart data={p.curve}>
                <CartesianGrid stroke="#eef1f5" />
                <XAxis dataKey="m" type="number" domain={[p.start, p.end]} tickFormatter={monthLabel} tick={{ fontSize: 11, fill: "#64748b" }} tickCount={7} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip labelFormatter={(m) => monthLabel(Number(m))} formatter={(v) => `${v}%`} />
                <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} />
                <ReferenceLine x={p.now} stroke="#f97316" strokeDasharray="4 3" label={{ value: "today", fill: "#f97316", fontSize: 11, position: "insideTopRight" }} />
                <Line dataKey="planned" name="Planned progress" stroke="#94a3b8" strokeDasharray="6 4" dot={false} strokeWidth={2} />
                <Line dataKey="actual" name="Actual progress" stroke="#1d4ed8" dot={false} strokeWidth={2.5} connectNulls />
                <Line dataKey="cost" name="Cost spent (% of budget)" stroke="#dc2626" dot={false} strokeWidth={2} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-xs text-slate-500">When the red line is above the blue one, money is being spent faster than work is being done.</p>
        </Card>

        <Card title="Schedule by chapter">
          <div className="space-y-1">
            {p.chapters.map((c) => (
              <div key={c.id} className="flex items-center gap-3 border-b border-slate-50 py-1.5">
                <div className="w-40 shrink-0 text-sm text-slate-700">{c.name} <span className="text-xs text-slate-400">{c.progress}%</span></div>
                <div className="relative h-6 flex-1">
                  <div className="absolute top-1.5 h-3 overflow-hidden rounded bg-slate-200" style={{ left: `${x(c.plan_start)}%`, width: `${x(c.plan_end) - x(c.plan_start)}%` }}
                    title={`${monthLabel(c.plan_start)} → ${monthLabel(c.plan_end)} · plan ${c.planned_progress.toFixed(0)}% · actual ${c.progress}%`}>
                    <div className={`h-full ${c.behind ? "bg-red-500" : "bg-blue-600"}`} style={{ width: `${c.progress}%` }} />
                  </div>
                  <div className="absolute inset-y-0 w-0.5 bg-orange-500" style={{ left: `${x(p.now)}%` }} />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500">
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-blue-600" /> Done</span>
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-slate-200" /> Remaining</span>
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-red-500" /> Behind plan</span>
            <span className="flex items-center gap-1.5"><i className="h-3 w-0.5 bg-orange-500" /> Today</span>
          </div>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Costs registered" pad={false}>
          <table className="w-full">
            <tbody className="divide-y divide-slate-100">
              {p.expenses.map((e) => (
                <tr key={e.id}>
                  <td className={`${td} whitespace-nowrap text-xs text-slate-500`}>{fdate(e.date)}</td>
                  <td className={td}><div className="text-slate-900">{e.description}</div><div className="text-xs text-slate-500">{e.chapter} · {e.supplier || e.category}</div></td>
                  <td className={`${td} ${num}`}>{gs(e.amount)}</td>
                  <td className={td}><Badge tone={EXP_TONE[e.status]}>{e.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <div className="space-y-6">
          <Card title="Hours logged" pad={false}>
            <table className="w-full"><tbody className="divide-y divide-slate-100">
              {p.hours.map((h, i) => (
                <tr key={i}><td className={`${td} text-xs text-slate-500`}>{fdate(h.date)}</td><td className={td}>{h.crew}</td><td className={`${td} ${num}`}>{h.hours} h</td></tr>
              ))}
              {!p.hours.length && <tr><td className={td}>No entries yet</td></tr>}
            </tbody></table>
          </Card>
          <Card title="Open client invoices" pad={false}>
            <table className="w-full"><tbody className="divide-y divide-slate-100">
              {p.invoices.map((i) => (
                <tr key={i.id}><td className={td}>{i.number}</td><td className={`${td} text-xs text-slate-500`}>due {fdate(i.due)}</td><td className={`${td} ${num}`}>{gsM(i.amount)}</td>
                  <td className={td}><Badge tone={i.aging === "current" ? "green" : "red"}>{i.aging === "current" ? "Current" : `${i.aging} days late`}</Badge></td></tr>
              ))}
              {!p.invoices.length && <tr><td className={td}>No open invoices</td></tr>}
            </tbody></table>
          </Card>
        </div>
      </div>
    </>
  );
}
