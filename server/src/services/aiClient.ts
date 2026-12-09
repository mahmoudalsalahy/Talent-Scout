import { config } from "../config/env";

export type AiStatus = "stub" | "ok" | "failed";

export type AnalyzeResumeRequest = {
  runId: string;
  itemId: string;
  resumeUrl: string;
  jobTitle: string;
  jobDescription: string;
  roleProfile?: string;
  weights: {
    semantic_weight: number;
    skills_weight: number;
    experience_weight: number;
  };
};

export type AnalyzeResumeResponse = {
  extractedEmail: string | null;
  extractedPhone: string | null;
  semanticScore: number | null;
  skillsScore: number | null;
  experienceYears: number | null;
  experienceScore: number | null;
  finalScore: number | null;
  skills: unknown;
  aiStatus: AiStatus;
  aiSummary: Record<string, unknown> | null;
  rawResponse: unknown;
};

type AiClientErrorOptions = {
  retryable: boolean;
  statusCode?: number;
  responseBody?: unknown;
};

export class AiClientError extends Error {
  retryable: boolean;
  statusCode?: number;
  responseBody?: unknown;

  constructor(message: string, options: AiClientErrorOptions) {
    super(message);
    this.name = "AiClientError";
    this.retryable = options.retryable;
    this.statusCode = options.statusCode;
    this.responseBody = options.responseBody;
  }
}

function asNullableString(value: unknown, field: string, body: unknown) {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value;
  throw new AiClientError(`Invalid '${field}' in AI response`, {
    retryable: false,
    responseBody: body,
  });
}

function asNullableNumber(value: unknown, field: string, body: unknown) {
  if (value === null || value === undefined) return null;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  throw new AiClientError(`Invalid '${field}' in AI response`, {
    retryable: false,
    responseBody: body,
  });
}

function asObjectOrNull(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function extractErrorMessage(status: number, body: unknown) {
  if (body && typeof body === "object") {
    const message =
      (body as Record<string, unknown>).message ||
      (body as Record<string, unknown>).detail ||
      (body as Record<string, unknown>).error;
    if (typeof message === "string" && message.trim()) {
      return `AI request failed (${status}): ${message}`;
    }
  }

  if (typeof body === "string" && body.trim()) {
    return `AI request failed (${status}): ${body}`;
  }

  return `AI request failed with status ${status}`;
}

function validateAnalyzeResponse(body: unknown): AnalyzeResumeResponse {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AiClientError("AI response must be a JSON object", {
      retryable: false,
      responseBody: body,
    });
  }

  const row = body as Record<string, unknown>;
  const aiStatus = row.aiStatus;
  if (aiStatus !== "stub" && aiStatus !== "ok" && aiStatus !== "failed") {
    throw new AiClientError("Invalid 'aiStatus' in AI response", {
      retryable: false,
      responseBody: body,
    });
  }

  return {
    extractedEmail: asNullableString(row.extractedEmail, "extractedEmail", body),
    extractedPhone: asNullableString(row.extractedPhone, "extractedPhone", body),
    semanticScore: asNullableNumber(row.semanticScore, "semanticScore", body),
    skillsScore: asNullableNumber(row.skillsScore, "skillsScore", body),
    experienceYears: asNullableNumber(row.experienceYears, "experienceYears", body),
    experienceScore: asNullableNumber(row.experienceScore, "experienceScore", body),
    finalScore: asNullableNumber(row.finalScore, "finalScore", body),
    skills: row.skills ?? null,
    aiStatus,
    aiSummary: asObjectOrNull(row.aiSummary),
    rawResponse: body,
  };
}

export async function analyzeResume(payload: AnalyzeResumeRequest) {
  const controller = new AbortController();
  const requestTimeoutMs = config.aiEngineTimeoutMs;
  const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);
  const url = `${config.aiEngineUrl.replace(/\/$/, "")}/v1/resume/analyze`;
  const internalToken = process.env.INTERNAL_API_KEY || "";

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Internal-Token": internalToken,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const contentType = res.headers.get("content-type") || "";
    const body = contentType.includes("application/json")
      ? await res.json().catch(() => null)
      : await res.text().catch(() => null);

    if (!res.ok) {
      const retryable = res.status >= 500;
      throw new AiClientError(extractErrorMessage(res.status, body), {
        retryable,
        statusCode: res.status,
        responseBody: body,
      });
    }

    return validateAnalyzeResponse(body);
  } catch (error: unknown) {
    if (error instanceof AiClientError) {
      throw error;
    }

    if (
      error instanceof Error &&
      (error.name === "AbortError" || error.message.toLowerCase().includes("network"))
    ) {
      throw new AiClientError(`AI request timed out or network failed (timeout=${requestTimeoutMs}ms)`, {
        retryable: true,
      });
    }

    throw new AiClientError("AI request failed unexpectedly", {
      retryable: true,
      responseBody: error,
    });
  } finally {
    clearTimeout(timeout);
  }
}
