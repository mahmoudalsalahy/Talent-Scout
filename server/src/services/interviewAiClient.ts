/**
 * Interview AI Engine HTTP client.
 *
 * Proxies requests from the Express server to the Interview FastAPI engine
 * running on port 8001. Mirrors the pattern used by aiClient.ts for screening.
 */

import { config } from "../config/env";

function baseUrl() {
  return config.interviewAiEngineUrl.replace(/\/$/, "");
}

function timeoutMs() {
  return config.interviewAiEngineTimeoutMs;
}

export class InterviewAiError extends Error {
  statusCode?: number;
  responseBody?: unknown;

  constructor(message: string, statusCode?: number, responseBody?: unknown) {
    super(message);
    this.name = "InterviewAiError";
    this.statusCode = statusCode;
    this.responseBody = responseBody;
  }
}

function formatValidationIssue(issue: unknown): string {
  if (!issue || typeof issue !== "object") {
    return String(issue);
  }

  const data = issue as Record<string, unknown>;
  const loc = Array.isArray(data.loc)
    ? data.loc.map(String).join(".")
    : typeof data.loc === "string"
      ? data.loc
      : "";
  const msg = typeof data.msg === "string" ? data.msg : "";
  const type = typeof data.type === "string" ? data.type : "";
  const text = [loc, msg || type].filter(Boolean).join(": ");
  if (text) return text;

  try {
    return JSON.stringify(issue);
  } catch {
    return String(issue);
  }
}

function formatInterviewAiDetail(detail: unknown): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const issues = detail.map(formatValidationIssue).filter(Boolean);
    if (issues.length) return issues.join("; ");
  }
  if (detail && typeof detail === "object") {
    try {
      return JSON.stringify(detail);
    } catch {
      return String(detail);
    }
  }
  return detail == null ? "" : String(detail);
}

async function interviewRequest<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs());
  const internalToken = process.env.INTERNAL_API_KEY || "";

  try {
    const url = `${baseUrl()}${path}`;
    const headers = new Headers(init?.headers);
    if (internalToken) {
      headers.set("X-Internal-Token", internalToken);
    }
    const res = await fetch(url, { ...init, headers, signal: controller.signal });
    const ct = res.headers.get("content-type") || "";
    const body = ct.includes("application/json")
      ? await res.json().catch(() => null)
      : await res.text().catch(() => null);

    if (!res.ok) {
      const detail =
        body && typeof body === "object" && "detail" in body
          ? formatInterviewAiDetail((body as { detail?: unknown }).detail)
          : typeof body === "string" && body.trim()
            ? body
            : `Interview AI request failed (${res.status})`;
      throw new InterviewAiError(detail, res.status, body);
    }

    return body as T;
  } catch (err) {
    if (err instanceof InterviewAiError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      throw new InterviewAiError("Interview AI request timed out");
    }
    throw new InterviewAiError(
      err instanceof Error ? err.message : "Interview AI request failed"
    );
  } finally {
    clearTimeout(timeout);
  }
}

// ── Public API ───────────────────────────────────────────────────────────────

export async function interviewAiHealth() {
  return interviewRequest<{ status: string; engine: string }>("/health");
}

export async function interviewAiCreateJob(payload: unknown) {
  return interviewRequest("/job/create_job", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

/**
 * Re-sync an existing interview job's questions to the engine. Called when a
 * recruiter edits the questions after the AI interview job was first created,
 * so the engine's question set (and therefore the candidate's room) stays in
 * sync. The engine updates questions in place — IDs of unchanged positions are
 * preserved so already-recorded videos keep mapping correctly.
 */
export async function interviewAiSyncQuestions(payload: {
  job_id: number;
  questions: { question: string }[];
}) {
  return interviewRequest("/job/sync_questions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function interviewAiGetJobs() {
  return interviewRequest<{ jobs: unknown[] }>("/job/get_jobs");
}

export async function interviewAiGetJobInfo(jobId: number) {
  return interviewRequest(`/job/get_job_info?job_id=${jobId}`);
}

export async function interviewAiCreateUser(payload: unknown) {
  return interviewRequest("/user/create-user", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function interviewAiListUsers(jobId: number) {
  return interviewRequest(`/user/?job_id=${jobId}`);
}

export async function interviewAiComputeScores(payload: {
  user_id: number;
  job_id: number;
  hr_id?: number;
}) {
  return interviewRequest("/hr/compute_scores", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function interviewAiTaskStatus(userId: number, jobId: number) {
  return interviewRequest(`/hr/task_status/${userId}/${jobId}`);
}

export async function interviewAiGetUserScores(payload: {
  user_id: number;
  job_id: number;
}) {
  return interviewRequest("/hr/get_user_scores", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

/**
 * Upload a CV to the interview AI engine from an in-memory buffer.
 * Used when reusing the resume the candidate already submitted at application
 * time — they never re-upload it (PUT /user/upload-CV?uid=&jobId= multipart).
 */
export async function interviewAiUploadCv(
  aiUserId: number,
  aiJobId: number,
  buffer: Buffer,
  filename: string,
  contentType: string
): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs());
  const internalToken = process.env.INTERNAL_API_KEY || "";

  try {
    const form = new FormData();
    // Wrap in Uint8Array so the typed-array's buffer is a plain ArrayBuffer (BlobPart).
    const blob = new Blob([new Uint8Array(buffer)], {
      type: contentType || "application/pdf",
    });
    form.append("file", blob, filename || "resume.pdf");

    const url = `${baseUrl()}/user/upload-CV?uid=${aiUserId}&jobId=${aiJobId}`;
    const headers = new Headers();
    if (internalToken) headers.set("X-Internal-Token", internalToken);

    const res = await fetch(url, {
      method: "PUT",
      body: form,
      headers,
      signal: controller.signal,
    });

    const ct = res.headers.get("content-type") || "";
    const responseBody = ct.includes("application/json")
      ? await res.json().catch(() => null)
      : await res.text().catch(() => null);

    if (!res.ok) {
      throw new InterviewAiError(`CV upload failed (${res.status})`, res.status, responseBody);
    }
    return responseBody;
  } catch (err) {
    if (err instanceof InterviewAiError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      throw new InterviewAiError("CV upload timed out");
    }
    throw new InterviewAiError(err instanceof Error ? err.message : "CV upload failed");
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Proxy a multipart upload (CV or video) to the interview AI engine.
 * We stream the raw body through to avoid buffering large files in Node.
 */
export async function interviewAiProxyUpload(
  path: string,
  body: Buffer | NodeJS.ReadableStream,
  contentType: string
): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs());

  try {
    const url = `${baseUrl()}${path}`;
    const fetchOptions: any = {
      method: "POST",
      headers: { "Content-Type": contentType },
      body: body as any,
      signal: controller.signal,
      duplex: "half",
    };
    const res = await fetch(url, fetchOptions);

    const ct = res.headers.get("content-type") || "";
    const responseBody = ct.includes("application/json")
      ? await res.json().catch(() => null)
      : await res.text().catch(() => null);

    if (!res.ok) {
      throw new InterviewAiError(
        `Upload failed (${res.status})`,
        res.status,
        responseBody
      );
    }

    return responseBody;
  } finally {
    clearTimeout(timeout);
  }
}
