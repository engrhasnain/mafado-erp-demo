"use client";
import { useState } from "react";
import { useSession } from "@/lib/session";
import { useApi } from "@/lib/useApi";
import { api, fdate, gs, gsM } from "@/lib/api";
import type { ItemRow } from "@/lib/types";
import { Badge, Button, Card, ErrorBox, Kpi, Loading, PageHeader, num, td, th } from "@/components/ui";

type Inv = { items: ItemRow[]; moves: { date: string; sku: string; name: string; qty: number; reference: string }[] };

export default function InventoryPage() {
  const { company, toast } = useSession();
  const { data, error, reload } = useApi<Inv>(`/inventory?company=${company}`);
  const [busy, setBusy] = useState("");
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  const cats = [...new Set(data.items.map((i) => i.category))];

  async function act(i: ItemRow, kind: "receive" | "sell") {
    let qty = 1;
    if (kind === "receive") {
      const s = prompt(`Quantity received for ${i.name}:`, String(Math.max(i.min_qty - i.qty, 10)));
      if (!s) return;
      qty = Number(s);
    }
    setBusy(`${kind}${i.id}`);
    try {
      const r = await api<ItemRow>(`/inventory/${i.id}/${kind}`, { method: "POST", json: { qty } });
      toast(kind === "sell" ? `Sale registered · stock ${r.qty} · customer invoice created` : `Received ${qty} ${i.unit} · stock ${r.qty} · supplier bill created`);
      reload();
    } catch (x) {
      toast((x as Error).message, "err");
    } finally {
      setBusy("");
    }
  }

  return (
    <>
      <PageHeader title="Inventory" subtitle="Construction materials, equipment, motorcycles and spare parts. Every movement is traced." />
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="Stock value" value={gsM(data.items.reduce((a, i) => a + i.value, 0))} />
        <Kpi label="Items" value={data.items.length} />
        <Kpi label="Below minimum" value={data.items.filter((i) => i.low).length} tone={data.items.some((i) => i.low) ? "bad" : "good"} />
        <Kpi label="Movements (recent)" value={data.moves.length} />
      </div>

      {cats.map((c) => (
        <Card key={c} title={c} pad={false} className="mb-6">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr><th className={th}>SKU</th><th className={th}>Item</th><th className={th}>Location</th><th className={`${th} ${num}`}>Qty</th><th className={`${th} ${num}`}>Min</th><th className={`${th} ${num}`}>Unit cost</th><th className={`${th} ${num}`}>Value</th><th className={th}>Status</th><th className={th}></th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.filter((i) => i.category === c).map((i) => (
                  <tr key={i.id}>
                    <td className={`${td} font-mono text-xs`}>{i.sku}</td>
                    <td className={`${td} font-medium text-slate-900`}>{i.name}</td>
                    <td className={td}>{i.location}</td>
                    <td className={`${td} ${num} font-medium ${i.low ? "text-red-600" : ""}`}>{i.qty.toLocaleString("es-PY")} {i.unit}</td>
                    <td className={`${td} ${num}`}>{i.min_qty.toLocaleString("es-PY")}</td>
                    <td className={`${td} ${num}`}>{gs(i.unit_cost)}</td>
                    <td className={`${td} ${num}`}>{gsM(i.value)}</td>
                    <td className={td}><Badge tone={i.low ? "red" : "green"}>{i.low ? "Reorder" : "OK"}</Badge></td>
                    <td className={`${td} whitespace-nowrap text-right`}>
                      {i.category === "Motorcycles" && <><Button size="sm" variant="secondary" loading={busy === `sell${i.id}`} onClick={() => act(i, "sell")}>Sell 1</Button>{" "}</>}
                      <Button size="sm" variant="secondary" loading={busy === `receive${i.id}`} onClick={() => act(i, "receive")}>Receive</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ))}

      <Card title="Stock movements" pad={false}>
        <table className="w-full"><tbody className="divide-y divide-slate-100">
          {data.moves.map((m, i) => (
            <tr key={i}>
              <td className={`${td} text-xs text-slate-500`}>{fdate(m.date)}</td>
              <td className={`${td} font-mono text-xs`}>{m.sku}</td><td className={td}>{m.name}</td>
              <td className={`${td} ${num} font-medium ${m.qty < 0 ? "text-red-600" : "text-emerald-600"}`}>{m.qty > 0 ? "+" : ""}{m.qty.toLocaleString("es-PY")}</td>
              <td className={td}>{m.reference}</td>
            </tr>
          ))}
        </tbody></table>
      </Card>
    </>
  );
}
