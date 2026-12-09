import React, { useEffect, useMemo, useState } from "react";
import { useJobs } from "../../../context/JobsContext";
import { LoadingState } from "../../../components/Feedback";
import PipelineView from "./PipelineView";

/**
 * Route: /hr/pipeline
 * Stays on /hr/pipeline (no redirect) and renders the same
 * pipeline content as /hr/jobs/:jobId/pipeline. The job picker
 * at the top selects which job to view — selection is local
 * state, so the URL and breadcrumb (Recruiter > Pipeline) stay
 * stable.
 */
export default function PipelineHubPage() {
  const { jobs, loading } = useJobs();

  const sortedJobs = useMemo(() => {
    const arr = Array.isArray(jobs) ? [...jobs] : [];
    const rank = (s: string | undefined) => {
      switch ((s || "").toLowerCase()) {
        case "active": return 0;
        case "pending": return 1;
        case "draft": return 2;
        case "closed": return 3;
        default: return 4;
      }
    };
    arr.sort((a: any, b: any) => {
      const r = rank(a?.status) - rank(b?.status);
      if (r !== 0) return r;
      const ad = new Date(a?.createdAt || 0).getTime();
      const bd = new Date(b?.createdAt || 0).getTime();
      return bd - ad;
    });
    return arr;
  }, [jobs]);

  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (selectedId && sortedJobs.some((j: any) => j.id === selectedId)) return;
    if (sortedJobs[0]?.id) setSelectedId(sortedJobs[0].id);
  }, [sortedJobs, selectedId]);

  if (loading && !sortedJobs.length) {
    return (
      <section className="page ph-page-v3" aria-busy="true">
        <LoadingState label="Loading your roles..." />
      </section>
    );
  }

  return (
    <PipelineView
      jobId={selectedId}
      mode="hub"
      onJobChange={(next) => setSelectedId(next)}
    />
  );
}
