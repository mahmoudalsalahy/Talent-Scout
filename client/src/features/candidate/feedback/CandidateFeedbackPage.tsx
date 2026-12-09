import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { API_BASE } from "../../../services/api";
import FeedbackView, { FeedbackData, FeedbackLoading, FeedbackError } from "./FeedbackView";

/**
 * Public, token-based feedback page (no auth). Recruiters share `/feedback/:token`.
 * The presentation lives in the shared <FeedbackView> so the in-app applicant
 * feedback view can reuse it identically.
 */
export default function CandidateFeedbackPage() {
  const { token } = useParams<{ token: string }>();

  const [data, setData] = useState<FeedbackData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!token) {
      setError(true);
      setLoading(false);
      return;
    }

    let active = true;

    const load = async () => {
      try {
        // Public endpoint — use raw fetch (no auth header)
        const normalizedPath = `/api/feedback/${encodeURIComponent(token)}`;
        const url = API_BASE ? `${API_BASE}${normalizedPath}` : normalizedPath;

        const res = await fetch(url, {
          headers: { "Content-Type": "application/json" },
        });

        if (!res.ok) throw new Error("Not found");

        const json = await res.json();
        if (active) setData(json);
      } catch {
        if (active) setError(true);
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [token]);

  if (loading) return <FeedbackLoading />;
  if (error || !data) return <FeedbackError />;
  return <FeedbackView data={data} />;
}
