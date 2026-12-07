"use client";
import { useState } from "react";
import { Bike, Plus, X } from "lucide-react";
import { useSession } from "@/lib/session";
import { useApi } from "@/lib/useApi";
import { api, fdate, gs } from "@/lib/api";
import type { ItemRow } from "@/lib/types";
import { Badge, Button, Card, ErrorBox, Field, Kpi, Loading, PageHeader, inputCls, num, td, th } from "@/components/ui";

type RO = {
  id: number; number: string; opened: string; customer: string; customer_ruc: string; phone: string; bike: string; plate: string; km: number;
  problem: string; mechanic: string; status: "received" | "in_progress" | "ready" | "delivered"; labour: number;
  parts: { id: number; sku: string; name: string; qty: number; price: number; total: number }[]; parts_total: number; total: number; invoice_id: number | null;
};
type WS = { orders: RO[]; parts: ItemRow[]; mechanics: string[] };
const ST = { received: ["Received", "slate"], in_progress: ["In repair", "blue"], ready: ["Ready for pickup", "amber"], delivered: ["Delivered & invoiced", "green"] } as const;

export default function WorkshopPage() {
  const { toast } = useSession();
  const { data, error, reload } = useApi<WS>("/workshop");
  const [sel, setSel] = useState<number | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  const o = data.orders.find((x) => x.id === sel) ?? null;
  const open = data.orders.filter((x) => x.status !== "delivered");

  async function run(path: string, json?: unknown, msg?: string) {
    setBusy(true);
    try {
      await api(path, { method: "POST", json });
      if (msg) toast(msg);
      reload();
    } catch (x) {
      toast((x as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Motorcycle workshop" subtitle="Repair orders: receive the bike, use parts from stock, charge labour, deliver and issue the e-invoice in one flow."
        actions={<Button onClick={() => setNewOpen(true)}><Plus className="h-4 w-4" /> New repair order</Button>} />
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="Open orders" value={open.length} />
        <Kpi label="In repair" value={data.orders.filter((x) => x.status === "in_progress").length} />
        <Kpi label="Ready for pickup" value={data.orders.filter((x) => x.status === "ready").length} tone="warn" />
        <Kpi label="Invoiced (period)" value={gs(data.orders.filter((x) => x.status === "delivered").reduce((a, x) => a + x.total, 0))} />
      </div>

      {newOpen && (
        <Card title="New repair order" className="mb-6" actions={<button onClick={() => setNewOpen(false)}><X className="h-4 w-4 text-slate-400" /></button>}>
          <form className="grid grid-cols-2 gap-4 xl:grid-cols-4" onSubmit={async (e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
            await run("/workshop", { ...f, km: Number(f.km || 0) }, "Repair order opened");
            setNewOpen(false);
          }}>
            <Field label="Customer"><input name="customer" required className={inputCls} placeholder="Nombre y apellido" /></Field>
            <Field label="RUC / C.I."><input name="customer_ruc" className={inputCls} placeholder="4567890-1" /></Field>
            <Field label="Phone"><input name="phone" className={inputCls} placeholder="0981 123 456" /></Field>
            <Field label="Mechanic"><select name="mechanic" className={inputCls}>{data.mechanics.map((m) => <option key={m}>{m}</option>)}</select></Field>
            <Field label="Motorcycle"><input name="bike" required className={inputCls} placeholder="Moto Street 150cc 2022" /></Field>
            <Field label="Plate"><input name="plate" required className={inputCls} placeholder="123 ABC" /></Field>
            <Field label="Km"><input name="km" type="number" className={inputCls} placeholder="12500" /></Field>
            <Field label="Problem reported"><input name="problem" required className={inputCls} placeholder="Service de 10.000 km" /></Field>
            <div><Button loading={busy}>Open order</Button></div>
          </form>
        </Card>
      )}

      <div className="grid gap-6 xl:grid-cols-5">
        <Card title="Repair orders" pad={false} className="xl:col-span-3">
          <table className="w-full">
            <thead className="border-b border-slate-100 bg-slate-50/60"><tr><th className={th}>Order</th><th className={th}>Customer / bike</th><th className={th}>Mechanic</th><th className={`${th} ${num}`}>Total</th><th className={th}>Status</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.orders.map((x) => (
                <tr key={x.id} onClick={() => setSel(x.id)} className={`cursor-pointer hover:bg-slate-50 ${sel === x.id ? "bg-blue-50/60" : ""}`}>
                  <td className={td}><div className="font-medium text-slate-900">{x.number}</div><div className="text-xs text-slate-500">{fdate(x.opened)}</div></td>
                  <td className={td}>{x.customer}<div className="text-xs text-slate-500">{x.bike} · {x.plate}</div></td>
                  <td className={`${td} text-xs`}>{x.mechanic}</td>
                  <td className={`${td} ${num}`}>{gs(x.total)}</td>
                  <td className={td}><Badge tone={ST[x.status][1]}>{ST[x.status][0]}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card title={o ? <span className="flex items-center gap-2"><Bike className="h-4 w-4 text-blue-700" /> {o.number}</span> : "Order detail"} className="xl:col-span-2">
          {!o ? <p className="text-sm text-slate-500">Select a repair order to see and update it.</p> : (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-2 text-slate-600">
                <div><span className="text-xs text-slate-400">Customer</span><div className="text-slate-900">{o.customer}</div><div className="text-xs">{o.customer_ruc} · {o.phone}</div></div>
                <div><span className="text-xs text-slate-400">Motorcycle</span><div className="text-slate-900">{o.bike}</div><div className="text-xs">{o.plate} · {o.km.toLocaleString("es-PY")} km</div></div>
                <div className="col-span-2"><span className="text-xs text-slate-400">Problem</span><div className="text-slate-900">{o.problem}</div></div>
              </div>
              <table className="w-full">
                <tbody className="divide-y divide-slate-100">
                  {o.parts.map((p) => <tr key={p.id}><td className="py-1.5">{p.qty} × {p.name}</td><td className="py-1.5 text-right tabular-nums">{gs(p.total)}</td></tr>)}
                  <tr><td className="py-1.5">Labour</td><td className="py-1.5 text-right tabular-nums">{gs(o.labour)}</td></tr>
                  <tr className="font-semibold"><td className="py-2">Total (IVA incl.)</td><td className="py-2 text-right tabular-nums">{gs(o.total)}</td></tr>
                </tbody>
              </table>
              {o.status !== "delivered" ? (
                <>
                  <form className="flex items-end gap-2" onSubmit={(e) => {
                    e.preventDefault(); const f = new FormData(e.currentTarget);
                    run(`/workshop/${o.id}/parts`, { item_id: Number(f.get("item")), qty: Number(f.get("qty")) }, "Part added · stock updated");
                  }}>
                    <Field label="Add part from stock" className="flex-1"><select name="item" className={inputCls}>{data.parts.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.qty} left)</option>)}</select></Field>
                    <Field label="Qty" className="w-16"><input name="qty" type="number" min={1} defaultValue={1} className={inputCls} /></Field>
                    <Button variant="secondary" loading={busy}>Add</Button>
                  </form>
                  <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(`/workshop/${o.id}/labour`, { labour: Number(new FormData(e.currentTarget).get("l")) }, "Labour updated"); }}>
                    <Field label="Labour (₲)" className="flex-1"><input name="l" type="number" min={0} defaultValue={o.labour} key={o.id} className={inputCls} /></Field>
                    <Button variant="secondary" loading={busy}>Save</Button>
                  </form>
                  <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                    {o.status !== "ready" && <Button variant="secondary" onClick={() => run(`/workshop/${o.id}/status`, { status: "ready" }, "Marked ready, customer can be notified")}>Mark ready</Button>}
                    <Button variant="success" loading={busy} onClick={() => run(`/workshop/${o.id}/deliver`, undefined, "Delivered · electronic invoice issued")}>Deliver & invoice</Button>
                  </div>
                </>
              ) : <Badge tone="green">Delivered · electronic invoice issued</Badge>}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
