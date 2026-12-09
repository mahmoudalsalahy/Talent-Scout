import React from "react";
import { useNavigate, useParams } from "react-router-dom";
import PipelineView from "./PipelineView";

/**
 * Route: /hr/jobs/:jobId/pipeline
 * URL drives the selected job; switching from the picker
 * navigates to the matching /hr/jobs/<id>/pipeline URL so the
 * breadcrumb stays in sync.
 */
export default function JobPipelinePage() {
    const { jobId } = useParams<{ jobId: string }>();
    const navigate = useNavigate();
    return (
        <PipelineView
            jobId={jobId}
            mode="route"
            onJobChange={(next) => navigate(`/hr/jobs/${next}/pipeline`)}
        />
    );
}
