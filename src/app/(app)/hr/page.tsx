"use client";
import { useState } from "react";
import { Download, Search } from "lucide-react";
import { useSession } from "@/lib/session";
import { useApi } from "@/lib/useApi";
import { download, fdate, gs, gsM } from "@/lib/api";
import { Badge, Button, Card, ErrorBox, Kpi, Loading, PageHeader, inputCls, num, td, th } from "@/components/ui";

type Emp = {
  id: number; company_id: string; name: string; ci: string; position: string; department: string; hired: string; ips_number: string;
  project_id: string | null; phone: string; salary: number; ips_employee: number; ips_employer: number; net: number;
  aguinaldo_provision: number; employer_cost: number;
};
type HR = {
  employees: Emp[]; headcount: number; by_project: Record<string, number>;
  total: { salary: number; ips_employee: number; ips_employer: number; net: number; aguinaldo_provision: number; employer_cost: number };
};

export default function HRPage() {
  const { company, user, toast } = useSession();
  const { data, error } = useApi<HR>(`/hr?company=${company}`);
  const [q, setQ] = useState("");
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  const t = data.total;
  const coName = (id: string) => user?.companies.find((c) => c.id === id)?.name.split(" – ")[0] ?? id;
  const rows = data.employees.filter((e) => `${e.name} ${e.position} ${e.ci} ${e.department}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <PageHeader title="HR & payroll" subtitle="Shared HR across the group: staff, monthly payroll with IPS contributions, and labour cost by project."
        actions={<Button variant="secondary" onClick={async () => toast(`Downloaded ${await download(`/hr/payroll/export?company=${company}`)}`)}><Download className="h-4 w-4" /> Payroll (Excel)</Button>} />
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-5">
        <Kpi label="Headcount" value={data.headcount} />
        <Kpi label="Gross payroll (month)" value={gsM(t.salary)} />
        <Kpi label="IPS employee 9%" value={gsM(t.ips_employee)} sub="withheld from salaries" />
        <Kpi label="IPS employer 16,5%" value={gsM(t.ips_employer)} sub="paid by the company" />
        <Kpi label="Total employer cost" value={gsM(t.employer_cost)} sub="incl. aguinaldo provision (1/12)" />
      </div>

      <div className="mb-6 grid gap-6 xl:grid-cols-3">
        <Card title="December 2026 payroll summary" className="xl:col-span-1">
          <dl className="space-y-2 text-sm">
            {[["Gross salaries", t.salary], ["– IPS employee (9%)", -t.ips_employee], ["Net to pay staff", t.net], ["IPS employer (16,5%)", t.ips_employer],
              ["Aguinaldo provision", t.aguinaldo_provision], ["Total cost to the company", t.employer_cost]].map(([l, v], i) => (
              <div key={l as string} className={`flex justify-between ${i === 2 || i === 5 ? "border-t border-slate-200 pt-2 font-semibold text-slate-900" : "text-slate-600"}`}>
                <dt>{l}</dt><dd className="tabular-nums">{gs(v as number)}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">IPS (Instituto de Previsión Social) amounts are calculated automatically. In production this file is generated in the format accepted by the IPS REI system.</p>
        </Card>
        <Card title="Labour cost charged to projects (month)" className="xl:col-span-2" pad={false}>
          <table className="w-full"><tbody className="divide-y divide-slate-100">
            {Object.entries(data.by_project).sort((a, b) => b[1] - a[1]).map(([p, v]) => (
              <tr key={p}><td className={`${td} font-medium`}>{p}</td>
                <td className={`${td} w-1/2`}><div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-blue-600" style={{ width: `${(v / Math.max(...Object.values(data.by_project))) * 100}%` }} /></div></td>
                <td className={`${td} ${num}`}>{gs(v)}</td></tr>
            ))}
          </tbody></table>
        </Card>
      </div>

      <Card title="Staff" pad={false} actions={
        <div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, C.I., position…" className={`${inputCls} w-64 py-1.5 pl-8`} /></div>}>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr><th className={th}>Employee</th><th className={th}>C.I. / N° IPS</th><th className={th}>Position</th><th className={th}>Company</th><th className={th}>Assigned to</th>
                <th className={th}>Hired</th><th className={`${th} ${num}`}>Gross salary</th><th className={`${th} ${num}`}>IPS 9%</th><th className={`${th} ${num}`}>Net</th><th className={`${th} ${num}`}>IPS 16,5%</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((e) => (
                <tr key={e.id}>
                  <td className={td}><div className="font-medium text-slate-900">{e.name}</div><div className="text-xs text-slate-500">{e.phone}</div></td>
                  <td className={`${td} text-xs`}>{e.ci}<div className="text-slate-500">IPS {e.ips_number}</div></td>
                  <td className={td}>{e.position}<div className="text-xs text-slate-500">{e.department}</div></td>
                  <td className={td}><Badge tone="slate">{coName(e.company_id)}</Badge></td>
                  <td className={td}>{e.project_id ? <Badge tone="blue">{e.project_id}</Badge> : <span className="text-xs text-slate-400">Office</span>}</td>
                  <td className={`${td} whitespace-nowrap text-xs`}>{fdate(e.hired)}</td>
                  <td className={`${td} ${num} font-medium`}>{gs(e.salary)}</td>
                  <td className={`${td} ${num} text-slate-500`}>{gs(e.ips_employee)}</td>
                  <td className={`${td} ${num}`}>{gs(e.net)}</td>
                  <td className={`${td} ${num} text-slate-500`}>{gs(e.ips_employer)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
