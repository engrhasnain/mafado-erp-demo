"use client";
import { useRouter } from "next/navigation";
import type { ProjectSummary } from "@/lib/types";
import { gsM, pct } from "@/lib/api";
import { Progress, StatusBadge, devTone, num, td, th } from "./ui";

export function ProjectTable({ projects }: { projects: ProjectSummary[] }) {
  const router = useRouter();
  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead className="border-b border-slate-100 bg-slate-50/60">
          <tr>
            <th className={th}>Project</th>
            <th className={`${th} ${num}`}>Budget</th>
            <th className={`${th} ${num}`}>Spent</th>
            <th className={th}>Progress vs plan</th>
            <th className={`${th} ${num}`}>Cost dev.</th>
            <th className={`${th} ${num}`}>Hours dev.</th>
            <th className={`${th} ${num}`}>Forecast final cost</th>
            <th className={th}>Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {projects.map((p) => (
            <tr key={p.id} onClick={() => router.push(`/projects/${p.id}`)} className="cursor-pointer hover:bg-slate-50">
              <td className={td}>
                <div className="font-medium text-slate-900">{p.name}</div>
                <div className="text-xs text-slate-500">{p.id} · {p.client} · {p.cost_center}</div>
              </td>
              <td className={`${td} ${num}`}>{gsM(p.budget)}</td>
              <td className={`${td} ${num}`}>{gsM(p.spent)}</td>
              <td className={`${td} w-48`}>
                <Progress value={p.progress} plan={p.planned_progress} danger={p.schedule_gap < -10} />
                <div className="mt-1 text-xs text-slate-500">{p.progress.toFixed(0)}% · plan {p.planned_progress.toFixed(0)}%</div>
              </td>
              <td className={`${td} ${num} font-medium ${devTone(p.cost_deviation_pct)}`}>{pct(p.cost_deviation_pct)}</td>
              <td className={`${td} ${num} font-medium ${devTone(p.hours_deviation_pct)}`}>{pct(p.hours_deviation_pct, 0)}</td>
              <td className={`${td} ${num} ${p.forecast > p.budget ? "font-medium text-red-600" : ""}`}>{gsM(p.forecast)}</td>
              <td className={td}><StatusBadge status={p.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
