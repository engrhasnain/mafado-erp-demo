"use client";
import { useState } from "react";
import { Download, FileText, Plus, X } from "lucide-react";
import { useSession } from "@/lib/session";
import { useApi } from "@/lib/useApi";
import { api, download, fdate, gs, gsM } from "@/lib/api";
import type { InvoiceRow } from "@/lib/types";
import { Badge, Button, Card, ErrorBox, Field, Kpi, Loading, PageHeader, inputCls, num, td, th } from "@/components/ui";
import { EInvoiceModal } from "@/components/EInvoiceModal";

const BUCKETS = ["current", "1-30", "31-60", "60+"] as const;
const BUCKET_LABEL = { current: "Current", "1-30": "1–30 days", "31-60": "31–60 days", "60+": "60+ days" };
const BUCKET_TONE = { current: "green", "1-30": "amber", "31-60": "red", "60+": "red" } as const;

export default function AccountingPage() {
  const { company, user, toast } = useSession();
  const { data, error, reload } = useApi<InvoiceRow[]>(`/invoices?company=${company}`);
  const [busy, setBusy] = useState<number | null>(null);
  const [view, setView] = useState<number | null>(null);
  const [issue, setIssue] = useState(false);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  const ar = data.filter((i) => i.kind === "ar");
  const ap = data.filter((i) => i.kind === "ap");
  const sum = (l: InvoiceRow[]) => l.reduce((a, i) => a + i.amount, 0);
  const coName = (id: string) => user?.companies.find((c) => c.id === id)?.name ?? id;

  async function pay(i: InvoiceRow) {
    setBusy(i.id);
    try {
      await api(`/invoices/${i.id}/pay`, { method: "POST" });
      toast(i.kind === "ar" ? `Receipt of ${gsM(i.amount)} from ${i.party} registered` : `Payment of ${gsM(i.amount)} to ${i.party} registered`);
      reload();
    } finally {
      setBusy(null);
    }
  }
  const exp = async (k: "ar" | "ap") => toast(`Downloaded ${await download(`/invoices/export?kind=${k}&company=${company}`)}`);

  const balances = (l: InvoiceRow[]) => Object.entries(l.reduce<Record<string, number>>((a, i) => ({ ...a, [i.party]: (a[i.party] ?? 0) + i.amount }), {})).sort((a, b) => b[1] - a[1]);

  const Table = ({ rows, kind }: { rows: InvoiceRow[]; kind: "ar" | "ap" }) => (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead className="border-b border-slate-100 bg-slate-50/60">
          <tr><th className={th}>{kind === "ar" ? "Customer" : "Supplier"}</th><th className={th}>Invoice</th><th className={th}>Due</th><th className={`${th} ${num}`}>Amount</th><th className={th}>Aging</th><th className={th}></th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((i) => (
            <tr key={i.id}>
              <td className={td}><div className="font-medium text-slate-900">{i.party}</div><div className="text-xs text-slate-500">RUC {i.party_ruc || "—"} · {coName(i.company_id)}{i.project_id ? ` · ${i.project_id}` : ""}</div></td>
              <td className={`${td} text-xs`}>{kind === "ar" ? <button onClick={() => setView(i.id)} className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"><FileText className="h-3.5 w-3.5" />{i.number}</button> : i.number}<div className="text-slate-400">Timbrado {i.timbrado}</div></td>
              <td className={`${td} whitespace-nowrap`}>{fdate(i.due)}</td>
              <td className={`${td} ${num} font-medium`}>{gs(i.amount)}</td>
              <td className={td}><Badge tone={BUCKET_TONE[i.aging]}>{BUCKET_LABEL[i.aging]}</Badge></td>
              <td className={`${td} text-right`}><Button size="sm" variant="secondary" loading={busy === i.id} onClick={() => pay(i)}>{kind === "ar" ? "Register receipt" : "Register payment"}</Button></td>
            </tr>
          ))}
          {!rows.length && <tr><td className={td} colSpan={6}>Nothing open.</td></tr>}
        </tbody>
      </table>
    </div>
  );

  return (
    <>
      <PageHeader title="Accounting" subtitle="Receivables and payables fed straight from operations. Approved site costs and stock purchases arrive here automatically."
        actions={<Button onClick={() => setIssue(true)}><Plus className="h-4 w-4" /> Issue e-invoice</Button>} />
      {view && <EInvoiceModal id={view} onClose={() => setView(null)} />}
      {issue && (
        <Card title="Issue electronic invoice (SIFEN – simulated)" className="mb-6" actions={<button onClick={() => setIssue(false)}><X className="h-4 w-4 text-slate-400" /></button>}>
          <form className="grid grid-cols-2 gap-4 xl:grid-cols-5" onSubmit={async (e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
            try {
              const r = await api<InvoiceRow>("/einvoice", { method: "POST", json: { company_id: f.company, party: f.party, party_ruc: f.ruc, amount: Number(f.amount), project_id: f.project || null } });
              toast(`E-invoice ${r.number} issued · SIFEN approved (simulated)`);
              setIssue(false); reload(); setView(r.id);
            } catch (x) { toast((x as Error).message, "err"); }
          }}>
            <Field label="Issuing company"><select name="company" className={inputCls} defaultValue={company === "all" ? "mafado" : company}>{user?.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
            <Field label="Customer"><input name="party" required className={inputCls} placeholder="Razón social" /></Field>
            <Field label="RUC"><input name="ruc" className={inputCls} placeholder="80012345-6" /></Field>
            <Field label="Amount, IVA incl. (₲)"><input name="amount" type="number" min={1} required className={inputCls} placeholder="110000000" /></Field>
            <Field label="Project (optional)"><input name="project" className={inputCls} placeholder="P-105" /></Field>
            <div><Button>Issue & send to SIFEN</Button></div>
          </form>
        </Card>
      )}
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="Accounts receivable" value={gsM(sum(ar))} sub={`${ar.length} open invoices`} />
        <Kpi label="Accounts payable" value={gsM(sum(ap))} sub={`${ap.length} open invoices`} />
        <Kpi label="Net position" value={gsM(sum(ar) - sum(ap))} tone={sum(ar) - sum(ap) < 0 ? "bad" : "good"} />
        <Kpi label="Overdue receivables" value={gsM(sum(ar.filter((i) => i.aging !== "current")))} tone="bad" />
      </div>

      <Card title="Aging summary" pad={false} className="mb-6">
        <table className="w-full">
          <thead className="border-b border-slate-100 bg-slate-50/60"><tr><th className={th}></th>{BUCKETS.map((b) => <th key={b} className={`${th} ${num}`}>{BUCKET_LABEL[b]}</th>)}<th className={`${th} ${num}`}>Total</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {([["Receivable", ar], ["Payable", ap]] as const).map(([l, rows]) => (
              <tr key={l}><td className={`${td} font-medium`}>{l}</td>
                {BUCKETS.map((b) => { const v = sum(rows.filter((i) => i.aging === b)); return <td key={b} className={`${td} ${num} ${b !== "current" && v ? "font-medium text-red-600" : ""}`}>{gsM(v)}</td>; })}
                <td className={`${td} ${num} font-semibold`}>{gsM(sum(rows))}</td></tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card title="Accounts receivable · customers" pad={false} className="mb-6" actions={<Button size="sm" variant="secondary" onClick={() => exp("ar")}><Download className="h-3.5 w-3.5" /> Excel</Button>}>
        <Table rows={ar} kind="ar" />
      </Card>
      <Card title="Accounts payable · suppliers" pad={false} className="mb-6" actions={<Button size="sm" variant="secondary" onClick={() => exp("ap")}><Download className="h-3.5 w-3.5" /> Excel</Button>}>
        <Table rows={ap} kind="ap" />
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        {([["Customer balances", ar], ["Supplier balances", ap]] as const).map(([t, rows]) => (
          <Card key={t} title={t} pad={false}>
            <table className="w-full"><tbody className="divide-y divide-slate-100">
              {balances([...rows]).map(([p, v]) => <tr key={p}><td className={td}>{p}</td><td className={`${td} ${num}`}>{gs(v)}</td></tr>)}
            </tbody></table>
          </Card>
        ))}
      </div>
    </>
  );
}
