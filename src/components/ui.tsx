"use client";
import clsx from "clsx";
import { Loader2 } from "lucide-react";
import type { Status } from "@/lib/types";

export function PageHeader({ title, subtitle, actions }: { title: React.ReactNode; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, actions, children, className, pad = true }: { title?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={clsx("rounded-xl border border-slate-200 bg-white shadow-sm", className)}>
      {title && (
        <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <h2 className="text-[15px] font-semibold text-slate-800">{title}</h2>
          {actions}
        </header>
      )}
      <div className={pad ? "p-5" : ""}>{children}</div>
    </section>
  );
}

export function Kpi({ label, value, sub, tone, icon: Icon }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: "good" | "bad" | "warn"; icon?: React.ElementType }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</span>
        {Icon && <Icon className="h-4 w-4 text-slate-400" />}
      </div>
      <div className={clsx("mt-2 text-2xl font-semibold tabular-nums", tone === "good" && "text-emerald-600", tone === "bad" && "text-red-600", tone === "warn" && "text-amber-600", !tone && "text-slate-900")}>{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

const STATUS: Record<Status, [string, string]> = {
  on_track: ["On track", "bg-emerald-50 text-emerald-700 ring-emerald-600/20"],
  at_risk: ["At risk", "bg-amber-50 text-amber-700 ring-amber-600/20"],
  critical: ["Critical", "bg-red-50 text-red-700 ring-red-600/20"],
};
export function StatusBadge({ status }: { status: Status }) {
  const [l, c] = STATUS[status];
  return <Badge className={c}>{l}</Badge>;
}

export function Badge({ children, className, tone }: { children: React.ReactNode; className?: string; tone?: "green" | "amber" | "red" | "blue" | "slate" }) {
  const tones = {
    green: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    amber: "bg-amber-50 text-amber-700 ring-amber-600/20",
    red: "bg-red-50 text-red-700 ring-red-600/20",
    blue: "bg-blue-50 text-blue-700 ring-blue-600/20",
    slate: "bg-slate-100 text-slate-700 ring-slate-500/20",
  };
  return <span className={clsx("inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset", tone && tones[tone], className)}>{children}</span>;
}

export function Progress({ value, plan, danger }: { value: number; plan?: number; danger?: boolean }) {
  return (
    <div className="relative h-2 w-full min-w-24 rounded-full bg-slate-100">
      <div className={clsx("h-2 rounded-full", danger ? "bg-red-500" : "bg-blue-600")} style={{ width: `${Math.min(100, value)}%` }} />
      {plan !== undefined && <div className="absolute -top-1 h-4 w-0.5 bg-slate-800" style={{ left: `${Math.min(100, plan)}%` }} title={`Plan ${plan.toFixed(0)}%`} />}
    </div>
  );
}

export function Button({ children, variant = "primary", size = "md", loading, className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "success" | "danger" | "ghost"; size?: "sm" | "md"; loading?: boolean }) {
  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      className={clsx(
        "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "px-2.5 py-1.5 text-xs" : "px-4 py-2 text-sm",
        variant === "primary" && "bg-blue-700 text-white hover:bg-blue-800",
        variant === "secondary" && "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
        variant === "success" && "bg-emerald-600 text-white hover:bg-emerald-700",
        variant === "danger" && "border border-red-200 bg-white text-red-600 hover:bg-red-50",
        variant === "ghost" && "text-slate-600 hover:bg-slate-100",
        className,
      )}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={clsx("flex flex-col gap-1.5 text-xs font-medium text-slate-600", className)}>
      {label}
      {children}
    </label>
  );
}
export const inputCls = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20";

export function Loading() {
  return (
    <div className="flex h-64 items-center justify-center text-slate-400">
      <Loader2 className="h-6 w-6 animate-spin" />
    </div>
  );
}

export function ErrorBox({ error }: { error: string }) {
  return <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">{error}</div>;
}

export const th = "px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500";
export const td = "px-4 py-3 text-sm text-slate-700";
export const num = "text-right tabular-nums whitespace-nowrap";

export const devTone = (d: number) => (d > 10 ? "text-red-600" : d > 3 ? "text-amber-600" : "text-emerald-600");
