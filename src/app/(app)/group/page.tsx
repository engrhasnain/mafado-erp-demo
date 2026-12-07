"use client";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/session";
import { useApi } from "@/lib/useApi";
import { gsM } from "@/lib/api";
import { Badge, Card, ErrorBox, Loading, PageHeader, num, td, th } from "@/components/ui";

type Group = {
  companies: { id: string; name: string; revenue: number; cost: number; receivable: number; payable: number }[];
  users: { name: string; email: string; role: string; companies: string; modules: string[] }[];
};

export default function GroupPage() {
  const { setCompany } = useSession();
  const router = useRouter();
  const { data, error } = useApi<Group>("/group");
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  const T = data.companies.reduce((a, c) => ({ revenue: a.revenue + c.revenue, cost: a.cost + c.cost, receivable: a.receivable + c.receivable, payable: a.payable + c.payable }), { revenue: 0, cost: 0, receivable: 0, payable: 0 });
  const name = (id: string) => data.companies.find((c) => c.id === id)?.name ?? id;

  return (
    <>
      <PageHeader title="Group overview" subtitle="One platform with separate books per company, and shared directors, accountant and HR." />
      <div className="mb-6 rounded-xl border border-blue-100 bg-blue-50 px-5 py-3 text-sm text-blue-900">
        Each company keeps its own accounting, inventory and reports. <b>Intercompany</b> work, such as Pietra renting a crane to Mafado, is entered once and appears as a receivable in Pietra and a payable in Mafado.
      </div>

      <Card title="Last 6 months by company" pad={false} className="mb-6">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr><th className={th}>Company</th><th className={`${th} ${num}`}>Revenue</th><th className={`${th} ${num}`}>Cost</th><th className={`${th} ${num}`}>Margin</th><th className={th}>Share of group revenue</th><th className={`${th} ${num}`}>Receivable</th><th className={`${th} ${num}`}>Payable</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.companies.map((c) => (
                <tr key={c.id} className="cursor-pointer hover:bg-slate-50" onClick={() => { setCompany(c.id); router.push("/dashboard"); }}>
                  <td className={`${td} font-medium text-slate-900`}>{c.name}</td>
                  <td className={`${td} ${num}`}>{gsM(c.revenue)}</td><td className={`${td} ${num}`}>{gsM(c.cost)}</td>
                  <td className={`${td} ${num} font-medium text-emerald-600`}>{(((c.revenue - c.cost) / c.revenue) * 100).toFixed(1)}%</td>
                  <td className={`${td} w-56`}><div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-blue-600" style={{ width: `${(c.revenue / T.revenue) * 100}%` }} /></div><div className="mt-1 text-xs text-slate-500">{((c.revenue / T.revenue) * 100).toFixed(1)}%</div></td>
                  <td className={`${td} ${num}`}>{gsM(c.receivable)}</td><td className={`${td} ${num}`}>{gsM(c.payable)}</td>
                </tr>
              ))}
              <tr className="bg-slate-50 font-semibold">
                <td className={td}>Group total</td><td className={`${td} ${num}`}>{gsM(T.revenue)}</td><td className={`${td} ${num}`}>{gsM(T.cost)}</td>
                <td className={`${td} ${num}`}>{(((T.revenue - T.cost) / T.revenue) * 100).toFixed(1)}%</td><td className={td}></td>
                <td className={`${td} ${num}`}>{gsM(T.receivable)}</td><td className={`${td} ${num}`}>{gsM(T.payable)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Users & permissions" pad={false}>
        <table className="w-full">
          <thead className="border-b border-slate-100 bg-slate-50/60"><tr><th className={th}>User</th><th className={th}>Companies</th><th className={th}>Modules</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {data.users.map((u) => (
              <tr key={u.email}>
                <td className={td}><div className="font-medium text-slate-900">{u.name}</div><div className="text-xs text-slate-500">{u.email}</div></td>
                <td className={td}>{u.companies === "*" ? "All companies" : u.companies.split(",").map(name).join(", ")}</td>
                <td className={td}><div className="flex flex-wrap gap-1">{u.modules.map((m) => <Badge key={m} tone="slate">{m}</Badge>)}</div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
