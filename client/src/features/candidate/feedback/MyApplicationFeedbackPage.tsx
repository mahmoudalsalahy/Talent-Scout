import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { apiFetch } from "../../../services/api";
import FeedbackView, { FeedbackData, FeedbackLoading, FeedbackError } from "./FeedbackView";

/**
 * Authenticated, in-app screening feedback for the logged-in applicant's own
 * application. Reuses the exact <FeedbackView> presentation as the public token
 * page. The backend returns a friendly summary only — never a raw score.
 */
export default function MyApplicationFeedbackPage() {
  const { submissionId } = useParams<{ submissionId: string }>();

  const [data, setData] = useState<FeedbackData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!submissionId) {
      setErrorMessage("Feedback is not available yet.");
      setLoading(false);
      return;
    }

    let active = true;

    const load = async () => {
      try {
        const json = await apiFetch(
          `/api/applicants/mine/${encodeURIComponent(submissionId)}/feedback`
        );
        if (active) setData(json);
      } catch (err: any) {
        if (active) setErrorMessage(err?.message || "Feedback is not available yet.");
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [submissionId]);

  if (loading) return <FeedbackLoading />;
  if (errorMessage || !data) return <FeedbackError message={errorMessage || undefined} />;
  return <FeedbackView data={data} />;
}
