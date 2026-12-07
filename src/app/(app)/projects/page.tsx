"use client";
import { useSession } from "@/lib/session";
import { useApi } from "@/lib/useApi";
import type { ProjectSummary } from "@/lib/types";
import { Card, ErrorBox, Loading, PageHeader } from "@/components/ui";
import { ProjectTable } from "@/components/ProjectTable";

export default function ProjectsPage() {
  const { company } = useSession();
  const { data, error } = useApi<ProjectSummary[]>(`/projects?company=${company}`);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  return (
    <>
      <PageHeader title="Projects" subtitle="Budget, cost, hours and schedule for every project. Click one for full detail." />
      <Card pad={false}>
        {data.length ? <ProjectTable projects={data} /> : <p className="p-5 text-sm text-slate-500">No projects in this company.</p>}
      </Card>
    </>
  );
}
