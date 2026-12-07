"use client";
import { useState } from "react";
import { Camera, Clock, PackageMinus, Receipt, TrendingUp } from "lucide-react";
import { useSession } from "@/lib/session";
import { useApi } from "@/lib/useApi";
import { api, fdate, gs, gsM } from "@/lib/api";
import type { ExpenseRow, ItemRow } from "@/lib/types";
import { Badge, Button, Card, ErrorBox, Field, Loading, PageHeader, inputCls, num, td } from "@/components/ui";

type Opts = { projects: { id: string; name: string; chapters: { id: number; name: string; progress: number }[] }[]; items: ItemRow[] };

function ProjectChapter({ opts, value, onChange }: { opts: Opts; value: { p: string; c: number }; onChange: (v: { p: string; c: number }) => void }) {
  const proj = opts.projects.find((x) => x.id === value.p)!;
  return (
    <>
      <Field label="Project">
        <select className={inputCls} value={value.p} onChange={(e) => { const p = opts.projects.find((x) => x.id === e.target.value)!; onChange({ p: p.id, c: p.chapters[0].id }); }}>
          {opts.projects.map((p) => <option key={p.id} value={p.id}>{p.id} – {p.name}</option>)}
        </select>
      </Field>
      <Field label="Chapter">
        <select className={inputCls} value={value.c} onChange={(e) => onChange({ ...value, c: Number(e.target.value) })}>
          {proj.chapters.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.progress}%)</option>)}
        </select>
      </Field>
    </>
  );
}

export default function FieldPage() {
  const { toast } = useSession();
  const { data: opts, error, reload } = useApi<Opts>("/field/options");
  const { data: mine, reload: reloadMine } = useApi<ExpenseRow[]>("/my-entries");
  const first = opts?.projects[0];
  const [exp, setExp] = useState<{ p: string; c: number } | null>(null);
  const [mat, setMat] = useState<{ p: string; c: number } | null>(null);
  const [prog, setProg] = useState<{ p: string; c: number } | null>(null);
  const [busy, setBusy] = useState("");

  if (error) return <ErrorBox error={error} />;
  if (!opts || !first) return <Loading />;
  const def = { p: first.id, c: first.chapters[0].id };

  async function send(kind: string, path: string, json: unknown, msg: (r: never) => string, form: HTMLFormElement) {
    setBusy(kind);
    try {
      const r = await api<never>(path, { method: "POST", json });
      toast(msg(r));
      form.reset();
      reload();
      reloadMine();
    } catch (x) {
      toast((x as Error).message, "err");
    } finally {
      setBusy("");
    }
  }
  const val = (f: HTMLFormElement, n: string) => (f.elements.namedItem(n) as HTMLInputElement).value;

  return (
    <>
      <PageHeader title="Field entry" subtitle="For site supervisors, on a phone or PC. Enter it once, and it reaches projects, accounting and inventory." />
      <div className="mb-6 rounded-xl border border-blue-100 bg-blue-50 px-5 py-3 text-sm text-blue-900">
        Today this information travels by WhatsApp, email and Excel and gets re-typed several times. Here it is captured <b>once, at the source</b>, with who and when, ready for approval.
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title={<span className="flex items-center gap-2"><Receipt className="h-4 w-4 text-blue-700" /> Log a cost</span>}>
          <form className="grid grid-cols-2 gap-4" onSubmit={(e) => {
            e.preventDefault(); const f = e.currentTarget; const v = exp ?? def;
            send("exp", "/expenses", { chapter_id: v.c, category: val(f, "cat"), description: val(f, "desc"), supplier: val(f, "sup"), amount: Number(val(f, "amt")) },
              () => "Sent to management for approval", f);
          }}>
            <ProjectChapter opts={opts} value={exp ?? def} onChange={setExp} />
            <Field label="Type"><select name="cat" className={inputCls}>{["Materials", "Labour", "Subcontract", "Equipment", "Other"].map((c) => <option key={c}>{c}</option>)}</select></Field>
            <Field label="Amount (₲)"><input name="amt" type="number" min={1} required className={inputCls} placeholder="18000000" /></Field>
            <Field label="Description" className="col-span-2"><input name="desc" required minLength={2} className={inputCls} placeholder="e.g. 200 bags of cement" /></Field>
            <Field label="Supplier"><input name="sup" className={inputCls} placeholder="e.g. Cementera Nacional" /></Field>
            <Field label="Invoice photo"><label className={`${inputCls} flex cursor-pointer items-center gap-2 text-slate-500`}><Camera className="h-4 w-4" /> Attach<input type="file" accept="image/*" className="hidden" /></label></Field>
            <div className="col-span-2"><Button loading={busy === "exp"}>Send for approval</Button></div>
          </form>
        </Card>

        <div className="space-y-6">
          <Card title={<span className="flex items-center gap-2"><Clock className="h-4 w-4 text-blue-700" /> Log hours worked</span>}>
            <form className="grid grid-cols-3 items-end gap-4" onSubmit={(e) => {
              e.preventDefault(); const f = e.currentTarget;
              send("hrs", "/hours", { project_id: val(f, "p"), crew: val(f, "crew"), hours: Number(val(f, "h")) }, () => "Hours saved · project hours updated", f);
            }}>
              <Field label="Project"><select name="p" className={inputCls}>{opts.projects.map((p) => <option key={p.id} value={p.id}>{p.id} – {p.name}</option>)}</select></Field>
              <Field label="Crew / worker"><input name="crew" required className={inputCls} placeholder="Crew B (5 workers)" /></Field>
              <Field label="Hours"><input name="h" type="number" min={1} required className={inputCls} placeholder="40" /></Field>
              <div><Button loading={busy === "hrs"}>Save hours</Button></div>
            </form>
          </Card>

          <Card title={<span className="flex items-center gap-2"><TrendingUp className="h-4 w-4 text-blue-700" /> Update progress</span>}>
            <form className="grid grid-cols-3 items-end gap-4" onSubmit={(e) => {
              e.preventDefault(); const f = e.currentTarget; const v = prog ?? def;
              send("prog", "/progress", { chapter_id: v.c, progress: Number(val(f, "v")) }, () => "Progress updated · dashboards recalculated", f);
            }}>
              <ProjectChapter opts={opts} value={prog ?? def} onChange={setProg} />
              <Field label="Progress %"><input name="v" type="number" min={0} max={100} required className={inputCls} placeholder="65" /></Field>
              <div><Button loading={busy === "prog"}>Update</Button></div>
            </form>
          </Card>
        </div>

        <Card title={<span className="flex items-center gap-2"><PackageMinus className="h-4 w-4 text-blue-700" /> Materials taken from stock</span>}>
          <form className="grid grid-cols-2 gap-4" onSubmit={(e) => {
            e.preventDefault(); const f = e.currentTarget; const v = mat ?? def;
            send("mat", "/stock/issue", { item_id: Number(val(f, "item")), chapter_id: v.c, qty: Number(val(f, "q")) },
              (r: { value: number; stock_left: number; low: boolean }) => `Stock reduced · ${gs(r.value)} charged to the project${r.low ? " · below minimum, reorder!" : ""}`, f);
          }}>
            <ProjectChapter opts={opts} value={mat ?? def} onChange={setMat} />
            <Field label="Item"><select name="item" className={inputCls}>{opts.items.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.qty.toLocaleString("es-PY")} {i.unit} in stock)</option>)}</select></Field>
            <Field label="Quantity"><input name="q" type="number" min={1} required className={inputCls} placeholder="50" /></Field>
            <div className="col-span-2"><Button loading={busy === "mat"}>Issue to project</Button></div>
          </form>
        </Card>

        <Card title="My recent entries" pad={false}>
          <table className="w-full"><tbody className="divide-y divide-slate-100">
            {mine?.map((e) => (
              <tr key={e.id}>
                <td className={`${td} text-xs text-slate-500`}>{fdate(e.date)}</td>
                <td className={td}><div>{e.description}</div><div className="text-xs text-slate-500">{e.project_id} · {e.chapter}</div></td>
                <td className={`${td} ${num}`}>{gsM(e.amount)}</td>
                <td className={td}><Badge tone={e.status === "approved" ? "green" : e.status === "rejected" ? "red" : "amber"}>{e.status}</Badge></td>
              </tr>
            ))}
          </tbody></table>
        </Card>
      </div>
    </>
  );
}
