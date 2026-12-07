"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, getToken, setToken } from "./api";
import type { User } from "./types";

type Session = {
  user: User | null;
  loading: boolean;
  company: string;
  setCompany: (c: string) => void;
  login: (email: string, password: string) => Promise<User>;
  logout: () => void;
  toast: (msg: string, kind?: "ok" | "err") => void;
};

const Ctx = createContext<Session | null>(null);
const CO_KEY = "mafado_company";

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [company, setCompanyState] = useState("all");
  const [toasts, setToasts] = useState<{ id: number; msg: string; kind: "ok" | "err" }[]>([]);

  const pickCompany = (u: User, wanted?: string | null) => {
    const ids = u.companies.map((c) => c.id);
    if (wanted && (wanted === "all" ? u.all_companies : ids.includes(wanted))) return wanted;
    return u.all_companies ? "all" : ids[0];
  };

  useEffect(() => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    api<User>("/me")
      .then((u) => {
        setUser(u);
        setCompanyState(pickCompany(u, localStorage.getItem(CO_KEY)));
      })
      .catch(() => setToken(null))
      .finally(() => setLoading(false));
  }, []);

  const setCompany = (c: string) => {
    localStorage.setItem(CO_KEY, c);
    setCompanyState(c);
  };

  const login = async (email: string, password: string) => {
    const r = await api<{ token: string; user: User }>("/auth/login", { method: "POST", json: { email, password } });
    setToken(r.token);
    setUser(r.user);
    const c = pickCompany(r.user);
    setCompany(c);
    return r.user;
  };

  const logout = () => {
    setToken(null);
    localStorage.removeItem(CO_KEY);
    setUser(null);
  };

  const toast = useCallback((msg: string, kind: "ok" | "err" = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);

  return (
    <Ctx.Provider value={{ user, loading, company, setCompany, login, logout, toast }}>
      {children}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`max-w-sm rounded-lg px-4 py-3 text-sm text-white shadow-lg ${t.kind === "ok" ? "bg-slate-900" : "bg-red-600"}`}>
            {t.msg}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useSession() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useSession outside provider");
  return s;
}

export const HOME: Record<User["role"], string> = {
  director: "/dashboard",
  accountant: "/dashboard",
  supervisor: "/field",
  workshop: "/workshop",
};
