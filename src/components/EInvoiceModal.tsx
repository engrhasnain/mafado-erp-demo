"use client";
import { X } from "lucide-react";
import { useApi } from "@/lib/useApi";
import { fdate, gs } from "@/lib/api";
import type { EInvoice } from "@/lib/types";
import { Loading } from "./ui";

/** Deterministic QR-looking pattern from the CDC. Illustration only: it is not a scannable code. */
function PseudoQR({ seed }: { seed: string }) {
  const n = 25;
  const cells: React.ReactElement[] = [];
  let h = 0;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const finder = (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
      let on: boolean;
      if (finder) {
        const fx = x >= n - 7 ? x - (n - 7) : x, fy = y >= n - 7 ? y - (n - 7) : y;
        on = fx === 0 || fx === 6 || fy === 0 || fy === 6 || (fx >= 2 && fx <= 4 && fy >= 2 && fy <= 4);
      } else {
        h = (h * 31 + seed.charCodeAt((x * n + y) % seed.length) + x * 7 + y) % 1009;
        on = h % 3 === 0;
      }
      if (on) cells.push(<rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} />);
    }
  return <svg viewBox={`-1 -1 ${n + 2} ${n + 2}`} className="h-32 w-32" fill="#0f172a">{cells}</svg>;
}

export function EInvoiceModal({ id, onClose }: { id: number; onClose: () => void }) {
  const { data: e } = useApi<EInvoice>(`/invoices/${id}/einvoice`);
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-2xl overflow-auto rounded-xl bg-white shadow-2xl" onClick={(x) => x.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-3">
          <span className="text-sm font-semibold text-slate-700">Electronic invoice (KuDE)</span>
          <button onClick={onClose}><X className="h-5 w-5 text-slate-400" /></button>
        </div>
        {!e ? <Loading /> : (
          <div className="p-6 text-sm">
            <div className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">DEMO: simulated document. Not sent to SET / SIFEN.</div>
            <div className="grid grid-cols-2 gap-4 border-b border-slate-200 pb-4">
              <div>
                <div className="text-lg font-semibold text-slate-900">{e.issuer.name}</div>
                <div className="text-slate-600">RUC {e.issuer.ruc}</div>
                <div className="text-xs text-slate-500">{e.issuer.address}</div>
              </div>
              <div className="rounded-lg border border-slate-300 p-3 text-right">
                <div className="text-xs text-slate-500">Timbrado N° {e.issuer.timbrado}</div>
                <div className="font-semibold text-slate-900">FACTURA ELECTRÓNICA</div>
                <div className="font-mono text-slate-800">N° {e.number}</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 border-b border-slate-200 py-4 text-slate-700">
              <div><span className="text-xs text-slate-400">Fecha de emisión</span><div>{fdate(e.issued)}</div></div>
              <div><span className="text-xs text-slate-400">Condición</span><div>{e.due === e.issued ? "Contado" : "Crédito 30 días"}</div></div>
              <div><span className="text-xs text-slate-400">Cliente</span><div>{e.party}</div></div>
              <div><span className="text-xs text-slate-400">RUC / C.I.</span><div>{e.party_ruc || "—"}</div></div>
            </div>
            <table className="my-4 w-full">
              <thead><tr className="border-b border-slate-200 text-left text-xs text-slate-500"><th className="py-1.5">Descripción</th><th className="py-1.5 text-right">Gravada 10%</th></tr></thead>
              <tbody>
                <tr><td className="py-2">{e.project_id ? `Certificado de obra – proyecto ${e.project_id}` : "Venta de bienes / servicios"}</td><td className="py-2 text-right tabular-nums">{gs(e.amount)}</td></tr>
              </tbody>
            </table>
            <div className="ml-auto w-64 space-y-1 border-t border-slate-200 pt-2">
              <div className="flex justify-between"><span>Total</span><b className="tabular-nums">{gs(e.amount)}</b></div>
              <div className="flex justify-between text-slate-500"><span>Liquidación IVA 10%</span><span className="tabular-nums">{gs(e.iva10)}</span></div>
            </div>
            <div className="mt-6 flex items-center gap-4 rounded-lg bg-slate-50 p-4">
              <PseudoQR seed={e.cdc} />
              <div className="min-w-0 text-xs text-slate-600">
                <div className="font-medium text-slate-800">CDC</div>
                <div className="break-all font-mono">{e.cdc.replace(/(.{4})/g, "$1 ")}</div>
                <div className="mt-2">SIFEN status: <span className="font-semibold text-emerald-700">Approved (simulated)</span></div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
