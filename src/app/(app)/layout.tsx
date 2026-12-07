"use client";
import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import clsx from "clsx";
import { BarChart3, Building2, CheckSquare, ClipboardEdit, HardHat, LogOut, Package, RotateCcw, Wallet, Network, ShoppingCart, Wrench, Users } from "lucide-react";
import { HOME, useSession } from "@/lib/session";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { Loading } from "@/components/ui";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: BarChart3, module: "dashboard" },
  { href: "/projects", label: "Projects", icon: HardHat, module: "projects" },
  { href: "/approvals", label: "Approvals", icon: CheckSquare, module: "approvals" },
  { href: "/field", label: "Field entry", icon: ClipboardEdit, module: "field" },
  { href: "/purchasing", label: "Purchasing", icon: ShoppingCart, module: "purchasing" },
  { href: "/accounting", label: "Accounting", icon: Wallet, module: "accounting" },
  { href: "/inventory", label: "Inventory", icon: Package, module: "inventory" },
  { href: "/workshop", label: "Moto workshop", icon: Wrench, module: "workshop" },
  { href: "/hr", label: "HR & payroll", icon: Users, module: "hr" },
  { href: "/group", label: "Group overview", icon: Network, module: "group" },
];
const ROLE_LABEL = { director: "Director", accountant: "Accountant", supervisor: "Site supervisor", workshop: "Workshop" };

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, company, setCompany, logout, toast } = useSession();
  const router = useRouter();
  const path = usePathname();
  const canApprove = user?.modules.includes("approvals");
  const { data: appr } = useApi<{ pending: unknown[] }>(canApprove ? `/approvals?company=${company}&_=${path}` : null);

  useEffect(() => {
    if (loading) return;
    if (!user) return router.replace("/login");
    const item = NAV.find((n) => path.startsWith(n.href));
    if (item && !user.modules.includes(item.module)) router.replace(HOME[user.role]);
  }, [user, loading, path, router]);

  if (loading || !user) return <Loading />;

  async function reset() {
    if (!confirm("Reset all demo data to the original sample?")) return;
    await api("/admin/reset", { method: "POST" });
    toast("Demo data reset");
    location.reload();
  }

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col bg-slate-900 text-slate-300">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white"><Building2 className="h-4 w-4" /></div>
          <div>
            <div className="text-sm font-semibold text-white">Mafado Group</div>
            <div className="text-[11px] text-slate-400">Operations Platform</div>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 px-3">
          {NAV.filter((n) => user.modules.includes(n.module)).map((n) => {
            const on = path.startsWith(n.href);
            const badge = n.module === "approvals" ? appr?.pending.length : 0;
            return (
              <Link key={n.href} href={n.href}
                className={clsx("flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition", on ? "bg-white/10 font-medium text-white" : "hover:bg-white/5 hover:text-white")}>
                <n.icon className="h-4 w-4" />
                <span className="flex-1">{n.label}</span>
                {!!badge && <span className="rounded-full bg-red-500 px-1.5 text-[11px] font-semibold text-white">{badge}</span>}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-white/10 p-3">
          {user.role === "director" && (
            <button onClick={reset} className="mb-1 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-xs text-slate-400 hover:bg-white/5 hover:text-white">
              <RotateCcw className="h-3.5 w-3.5" /> Reset demo data
            </button>
          )}
          <div className="flex items-center gap-3 rounded-lg px-3 py-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600/30 text-xs font-semibold text-white">{user.name.slice(0, 2).toUpperCase()}</div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm text-white">{user.name}</div>
              <div className="text-[11px] text-slate-400">{ROLE_LABEL[user.role]}</div>
            </div>
            <button title="Sign out" onClick={() => { logout(); router.replace("/login"); }} className="text-slate-400 hover:text-white"><LogOut className="h-4 w-4" /></button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/90 px-8 py-3 backdrop-blur">
          <div className="text-xs text-slate-500">Demo environment · fictional data · amounts in guaraníes (₲)</div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500">Company</span>
            <select value={company} onChange={(e) => setCompany(e.target.value)} disabled={user.companies.length < 2 && !user.all_companies}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 shadow-sm">
              {user.all_companies && <option value="all">All companies (consolidated)</option>}
              {user.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </header>
        <main className="flex-1 px-8 py-7">{children}</main>
      </div>
    </div>
  );
}
