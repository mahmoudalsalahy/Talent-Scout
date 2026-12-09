import { authStorage } from "../config/authStorage";

// Only honor a fully qualified API origin. Relative /api paths should stay relative
// so Vite's dev proxy can forward them correctly in Replit/webview development.
const configuredApiBase = (import.meta.env.VITE_API_URL || "").trim().replace(/\/$/, "");
export const API_BASE = /^https?:\/\//i.test(configuredApiBase)
  ? configuredApiBase
  : "";

export async function apiFetch(path: string, options: RequestInit = {}): Promise<any> {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = path.startsWith("http")
    ? path
    : API_BASE
      ? `${API_BASE}${normalizedPath}`
      : normalizedPath;

  // 1. Security: Auto-inject Authorization Token if available in localStorage
  const token = authStorage.getToken();

  const headers = new Headers(options.headers || {});
  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;

  // If token exists, add the Authorization header with Bearer scheme
  if (token) headers.set("Authorization", `Bearer ${token}`);

  // Avoid forcing JSON content-type for FormData uploads
  if (!isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  // Parse response body (handle both JSON and Text)
  let data = null;
  const isJson = res.headers.get("content-type")?.includes("application/json");

  if (isJson) {
    try {
      data = await res.json();
    } catch {
      data = null;
    }
  } else {
    try {
      data = await res.text();
    } catch {
      data = null;
    }
  }

  // Handle HTTP errors
  if (!res.ok) {
    // 2. Security: Auto-logout on 401 (Unauthorized)
    // This handles cases where the token is expired or invalid
    if (res.status === 401) {
      authStorage.clearAuth();
      
      // Redirect to login page if not already there to prevent loop
      if (!window.location.pathname.includes("/login")) {
        window.location.href = "/login";
      }
    }

    // Extract error message from response
    // - { message: "..." }
    // - { error: "..." }
    // - { errors: [{ msg: "..." }, ...] } (express-validator)
    let message = null;
    if (data && typeof data === "object") {
      message = data.message || data.error || null;
      if (!message && Array.isArray(data.errors) && data.errors.length) {
        // Show the first validation error (or join all if you prefer)
        message = data.errors.map((e) => e.msg).filter(Boolean).join("\n");
      }
    }
    if (!message && typeof data === "string") message = data;
    if (!message) message = `Request failed (${res.status})`;

    const err = new Error(message) as Error & { status?: number; data?: unknown };
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

import type {
  AssessmentDto,
  CreateAssessmentRequestDto,
  InterviewSlotDto,
  CreateInterviewRequestDto,
} from "@talentscout/shared";

export async function fetchAssessmentsBySubmission(
  submissionId: string,
): Promise<AssessmentDto[]> {
  const data = await apiFetch(
    `/api/assessment/submission/${encodeURIComponent(submissionId)}`,
  );
  return Array.isArray(data) ? data : data?.assessments ?? [];
}

export async function createAssessment(
  payload: CreateAssessmentRequestDto,
): Promise<AssessmentDto> {
  return apiFetch("/api/assessment", {
    method: "POST",
    body: JSON.stringify(payload),
  }) as Promise<AssessmentDto>;
}

export async function fetchInterviewsBySubmission(
  submissionId: string,
): Promise<InterviewSlotDto[]> {
  const data = await apiFetch(
    `/api/interview/submission/${encodeURIComponent(submissionId)}`,
  );
  return Array.isArray(data) ? data : data?.interviews ?? [];
}

export async function createInterviewSlot(
  payload: CreateInterviewRequestDto,
): Promise<InterviewSlotDto> {
  return apiFetch("/api/interview", {
    method: "POST",
    body: JSON.stringify(payload),
  }) as Promise<InterviewSlotDto>;
}
