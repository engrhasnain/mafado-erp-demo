"use client";
import { useState } from "react";
import { Check, PackageCheck, Plus, X } from "lucide-react";
import { useSession } from "@/lib/session";
import { useApi } from "@/lib/useApi";
import { api, fdate, gs, gsM } from "@/lib/api";
import { Badge, Button, Card, ErrorBox, Field, Kpi, Loading, PageHeader, inputCls, num, td, th } from "@/components/ui";

type PO = {
  id: number; number: string; company_id: string; requested: string; requested_by: string; supplier: string; supplier_ruc: string;
  description: string; qty: number; unit: string; unit_price: number; total: number; status: "requested" | "ordered" | "received" | "rejected";
  approved_by: string; destination: string;
};
type Data = {
  orders: PO[]; can_approve: boolean;
  options: { chapters: { id: number; label: string }[]; items: { id: number; label: string; unit: string; unit_cost: number }[]; suppliers: { name: string; ruc: string }[] };
};
const ST = { requested: ["Waiting approval", "amber"], ordered: ["Ordered", "blue"], received: ["Received", "green"], rejected: ["Rejected", "red"] } as const;
const STEPS = ["requested", "ordered", "received"] as const;

export default function PurchasingPage() {
  const { company, toast } = useSession();
  const { data, error, reload } = useApi<Data>(`/purchases?company=${company}`);
  const [open, setOpen] = useState(false);
  const [dest, setDest] = useState<"chapter" | "item">("chapter");
  const [busy, setBusy] = useState<string>("");
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  const sum = (s: PO["status"]) => data.orders.filter((o) => o.status === s).reduce((a, o) => a + o.total, 0);

  async function act(o: PO, action: string, msg: string) {
    setBusy(`${action}${o.id}`);
    try {
      await api(`/purchases/${o.id}/${action}`, { method: "POST" });
      toast(msg);
      reload();
    } catch (x) {
      toast((x as Error).message, "err");
    } finally {
      setBusy("");
    }
  }

  return (
    <>
      <PageHeader title="Purchasing" subtitle="Request → approve → order → receive. Receiving updates stock or the project cost and registers the supplier invoice."
        actions={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> New purchase request</Button>} />
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="Waiting approval" value={gsM(sum("requested"))} sub={`${data.orders.filter((o) => o.status === "requested").length} requests`} tone="warn" />
        <Kpi label="Ordered, not received" value={gsM(sum("ordered"))} sub={`${data.orders.filter((o) => o.status === "ordered").length} purchase orders`} />
        <Kpi label="Received" value={gsM(sum("received"))} />
        <Kpi label="Suppliers on file" value={data.options.suppliers.length} />
      </div>

      {open && (
        <Card title="New purchase request" className="mb-6" actions={<button onClick={() => setOpen(false)}><X className="h-4 w-4 text-slate-400" /></button>}>
          <form className="grid grid-cols-2 gap-4 xl:grid-cols-4" onSubmit={async (e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
            const sup = data.options.suppliers.find((s) => s.name === f.supplier);
            setBusy("new");
            try {
              await api("/purchases", { method: "POST", json: {
                supplier: f.supplier, supplier_ruc: sup?.ruc ?? "", description: f.description, qty: Number(f.qty), unit: f.unit || "u", unit_price: Number(f.price),
                chapter_id: dest === "chapter" ? Number(f.target) : null, item_id: dest === "item" ? Number(f.target) : null } });
              toast("Request sent for approval");
              setOpen(false);
              reload();
            } catch (x) { toast((x as Error).message, "err"); } finally { setBusy(""); }
          }}>
            <Field label="For"><select className={inputCls} value={dest} onChange={(e) => setDest(e.target.value as "chapter" | "item")}><option value="chapter">A project (direct to site)</option><option value="item">Warehouse stock</option></select></Field>
            <Field label={dest === "chapter" ? "Project / chapter" : "Stock item"} className="col-span-1 xl:col-span-3">
              <select name="target" className={inputCls} key={dest}>{(dest === "chapter" ? data.options.chapters : data.options.items).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select>
            </Field>
            <Field label="Supplier"><input name="supplier" list="sup" required className={inputCls} placeholder="Start typing…" /><datalist id="sup">{data.options.suppliers.map((s) => <option key={s.name} value={s.name}>{s.ruc}</option>)}</datalist></Field>
            <Field label="Description"><input name="description" required className={inputCls} placeholder="Cemento Portland 50 kg" /></Field>
            <Field label="Quantity / unit"><div className="flex gap-2"><input name="qty" type="number" min={1} required className={`${inputCls} w-24`} placeholder="100" /><input name="unit" className={`${inputCls} w-24`} placeholder="bolsa" /></div></Field>
            <Field label="Unit price (₲)"><input name="price" type="number" min={1} required className={inputCls} placeholder="62000" /></Field>
            <div><Button loading={busy === "new"}>Send for approval</Button></div>
          </form>
        </Card>
      )}

      <Card title="Purchase requests & orders" pad={false}>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr><th className={th}>N° / date</th><th className={th}>Item</th><th className={th}>Supplier</th><th className={th}>Destination</th><th className={`${th} ${num}`}>Total</th><th className={th}>Progress</th><th className={th}></th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.orders.map((o) => (
                <tr key={o.id}>
                  <td className={td}><div className="font-medium text-slate-900">{o.number || "Request"}</div><div className="text-xs text-slate-500">{fdate(o.requested)} · {o.requested_by}</div></td>
                  <td className={td}>{o.description}<div className="text-xs text-slate-500">{o.qty.toLocaleString("es-PY")} {o.unit} × {gs(o.unit_price)}</div></td>
                  <td className={td}>{o.supplier}<div className="text-xs text-slate-500">RUC {o.supplier_ruc}</div></td>
                  <td className={`${td} text-xs`}>{o.destination}</td>
                  <td className={`${td} ${num} font-medium`}>{gs(o.total)}</td>
                  <td className={td}>
                    {o.status === "rejected" ? <Badge tone="red">Rejected</Badge> : (
                      <div className="flex items-center gap-1">
                        {STEPS.map((s, i) => <div key={s} className={`h-1.5 w-8 rounded-full ${STEPS.indexOf(o.status as typeof STEPS[number]) >= i ? "bg-blue-600" : "bg-slate-200"}`} />)}
                        <span className="ml-2"><Badge tone={ST[o.status][1]}>{ST[o.status][0]}</Badge></span>
                      </div>
                    )}
                  </td>
                  <td className={`${td} whitespace-nowrap text-right`}>
                    {o.status === "requested" && data.can_approve && <>
                      <Button size="sm" variant="success" loading={busy === `approve${o.id}`} onClick={() => act(o, "approve", "Approved · purchase order issued to supplier")}><Check className="h-3.5 w-3.5" /> Approve</Button>{" "}
                      <Button size="sm" variant="danger" onClick={() => act(o, "reject", "Request rejected")}><X className="h-3.5 w-3.5" /></Button></>}
                    {o.status === "ordered" && <Button size="sm" variant="secondary" loading={busy === `receive${o.id}`} onClick={() => act(o, "receive", "Received · stock/project cost and supplier invoice updated")}><PackageCheck className="h-3.5 w-3.5" /> Receive</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
