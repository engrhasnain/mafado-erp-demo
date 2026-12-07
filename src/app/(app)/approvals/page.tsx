"use client";
import { useState } from "react";
import Link from "next/link";
import { Check, X } from "lucide-react";
import { useSession } from "@/lib/session";
import { useApi } from "@/lib/useApi";
import { api, fdate, gs, gsM } from "@/lib/api";
import type { ExpenseRow } from "@/lib/types";
import { Badge, Button, Card, ErrorBox, Loading, PageHeader, num, td, th } from "@/components/ui";

export default function ApprovalsPage() {
  const { company, toast } = useSession();
  const { data, error, reload } = useApi<{ pending: ExpenseRow[]; decided: ExpenseRow[] }>(`/approvals?company=${company}`);
  const [busy, setBusy] = useState<number | null>(null);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;

  async function decide(e: ExpenseRow, action: "approve" | "reject") {
    setBusy(e.id);
    try {
      await api(`/expenses/${e.id}/${action}`, { method: "POST" });
      toast(action === "approve" ? `Approved · ${gsM(e.amount)} posted to ${e.project_id}${e.supplier ? " and to accounts payable" : ""}` : "Rejected · supervisor notified");
      reload();
    } catch (x) {
      toast((x as Error).message, "err");
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHeader title="Approvals" subtitle="Costs logged on site wait here. One click posts them to the project budget and to accounts payable, with nothing typed twice." />
      <Card title="Waiting for approval" actions={<Badge tone="amber">{data.pending.length}</Badge>} pad={false} className="mb-6">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr><th className={th}>Logged</th><th className={th}>Project / chapter</th><th className={th}>Description</th><th className={`${th} ${num}`}>Amount</th><th className={th}>Budget check</th><th className={th}></th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.pending.map((e) => {
                const over = e.amount > (e.chapter_left ?? 0);
                return (
                  <tr key={e.id}>
                    <td className={td}><div className="whitespace-nowrap">{fdate(e.date)}</div><div className="text-xs text-slate-500">{e.created_by}</div></td>
                    <td className={td}><Link href={`/projects/${e.project_id}`} className="font-medium text-slate-900 hover:underline">{e.project}</Link><div className="text-xs text-slate-500">{e.chapter}</div></td>
                    <td className={td}>{e.description}<div className="text-xs text-slate-500">{e.supplier || e.category}</div></td>
                    <td className={`${td} ${num} font-medium`}>{gs(e.amount)}</td>
                    <td className={td}>
                      {over
                        ? <Badge tone="red">Exceeds chapter budget by {gsM(e.amount - (e.chapter_left ?? 0))}</Badge>
                        : <Badge tone="green">Within budget · {gsM(e.chapter_left ?? 0)} left</Badge>}
                    </td>
                    <td className={`${td} whitespace-nowrap text-right`}>
                      <Button size="sm" variant="success" loading={busy === e.id} onClick={() => decide(e, "approve")}><Check className="h-3.5 w-3.5" /> Approve</Button>{" "}
                      <Button size="sm" variant="danger" disabled={busy === e.id} onClick={() => decide(e, "reject")}><X className="h-3.5 w-3.5" /> Reject</Button>
                    </td>
                  </tr>
                );
              })}
              {!data.pending.length && <tr><td className={td} colSpan={6}>Nothing waiting. Everything is up to date.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Recently decided" pad={false}>
        <table className="w-full"><tbody className="divide-y divide-slate-100">
          {data.decided.map((e) => (
            <tr key={e.id}>
              <td className={`${td} text-xs text-slate-500`}>{fdate(e.date)}</td>
              <td className={td}>{e.project} · {e.chapter}</td><td className={td}>{e.description}</td>
              <td className={`${td} ${num}`}>{gs(e.amount)}</td>
              <td className={td}><Badge tone={e.status === "approved" ? "green" : "red"}>{e.status}</Badge></td>
              <td className={`${td} text-xs text-slate-500`}>{e.decided_by}</td>
            </tr>
          ))}
        </tbody></table>
      </Card>
    </>
  );
}
