// Same origin: on Vercel /api/* is served by api/index.py; locally next.config.ts forwards it to FastAPI.
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "/api";
const TOKEN_KEY = "mafado_token";

export const getToken = () => (typeof window === "undefined" ? null : localStorage.getItem(TOKEN_KEY));
export const setToken = (t: string | null) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init.json !== undefined) headers["Content-Type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(API_URL + path, { ...init, headers, body: init.json !== undefined ? JSON.stringify(init.json) : init.body });
  } catch {
    throw new ApiError(0, "Cannot reach the server. Is the backend running?");
  }
  if (!res.ok) {
    let msg = res.statusText;
    try {
      const body = await res.json();
      msg = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
    } catch {}
    if (res.status === 401) {
      setToken(null);
      if (typeof window !== "undefined" && !location.pathname.startsWith("/login")) location.href = "/login";
    }
    throw new ApiError(res.status, msg);
  }
  return res.json() as Promise<T>;
}

export async function download(path: string) {
  const res = await fetch(API_URL + path, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!res.ok) throw new ApiError(res.status, "Export failed");
  const name = /filename="(.+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "export.csv";
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
  return name;
}

// ---------- formatting ----------
export const gs = (n: number) => "₲ " + Math.round(n).toLocaleString("es-PY");
export const gsM = (n: number) => "₲ " + (n / 1e6).toLocaleString("es-PY", { maximumFractionDigits: 0 }) + " M";
export const pct = (n: number, d = 1) => (n > 0 ? "+" : "") + n.toFixed(d) + "%";
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const monthLabel = (m: number) => `${MON[((Math.floor(m) % 12) + 12) % 12]} ${26 + Math.floor(m / 12)}`;
export const ym = (s: string) => MON[Number(s.slice(5, 7)) - 1];
export const fdate = (s: string) => new Date(s).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
