/**
 * Unit tests for ISSUE-051 — createCandidate input validation.
 *
 * Validates:
 *   name : required, string, 1–100 chars (whitespace-only is rejected)
 *   email: required, string, must match /^[^\s@]+@[^\s@]+\.[^\s@]+$/
 *
 * Strategy: call the real handler directly (no mocked version), mock only the
 * AI client it calls on the success path so no network request is made.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

// ---------------------------------------------------------------------------
// Module mocks — hoisted before imports.
// ---------------------------------------------------------------------------

vi.mock("../../../config/db", () => ({
  default: { query: vi.fn(), connect: vi.fn() },
}));

vi.mock("../../../config/env", () => ({
  config: {
    INTERVIEW_AI_BASE_URL: "http://localhost:8001",
    NODE_ENV: "test",
  },
}));

// Mock the AI client — on the success path createCandidate calls
// interviewAiCreateUser and forwards its result as the 201 response.
vi.mock("../../../services/interviewAiClient", () => ({
  interviewAiHealth: vi.fn(),
  interviewAiCreateJob: vi.fn(),
  interviewAiGetJobs: vi.fn(),
  interviewAiGetJobInfo: vi.fn(),
  interviewAiCreateUser: vi.fn().mockResolvedValue({ id: "ai-cand-1", name: "Test" }),
  interviewAiListUsers: vi.fn(),
  interviewAiComputeScores: vi.fn(),
  interviewAiTaskStatus: vi.fn(),
  interviewAiGetUserScores: vi.fn(),
  InterviewAiError: class InterviewAiError extends Error {
    statusCode: number;
    constructor(msg: string, code = 500) {
      super(msg);
      this.statusCode = code;
    }
  },
}));

// ---------------------------------------------------------------------------
import { createCandidate } from "../interview-ai.controller";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeReq(body: Record<string, unknown>) {
  return { body } as any;
}

function makeRes() {
  const res: any = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
}

// ---------------------------------------------------------------------------
// name validation
// ---------------------------------------------------------------------------

describe("createCandidate — name validation (ISSUE-051)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns 400 when name is absent from the request body", async () => {
    const req = makeReq({ email: "test@example.com" });
    const res = makeRes();
    await createCandidate(req, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "name must be a non-empty string (max 100 characters)" })
    );
  });

  it("returns 400 when name is null", async () => {
    const req = makeReq({ name: null, email: "test@example.com" });
    const res = makeRes();
    await createCandidate(req, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "name must be a non-empty string (max 100 characters)" })
    );
  });

  it("returns 400 when name is an empty string", async () => {
    const req = makeReq({ name: "", email: "test@example.com" });
    const res = makeRes();
    await createCandidate(req, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "name must be a non-empty string (max 100 characters)" })
    );
  });

  it("returns 400 when name is whitespace-only (trim guard)", async () => {
    const req = makeReq({ name: "   ", email: "test@example.com" });
    const res = makeRes();
    await createCandidate(req, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "name must be a non-empty string (max 100 characters)" })
    );
  });

  it("returns 400 when name is a number (non-string type)", async () => {
    const req = makeReq({ name: 12345, email: "test@example.com" });
    const res = makeRes();
    await createCandidate(req, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "name must be a non-empty string (max 100 characters)" })
    );
  });

  it("returns 400 when name exceeds 100 characters", async () => {
    const req = makeReq({ name: "N".repeat(101), email: "test@example.com" });
    const res = makeRes();
    await createCandidate(req, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "name must be a non-empty string (max 100 characters)" })
    );
  });

  it("accepts a name that is exactly 100 characters (upper boundary)", async () => {
    const req = makeReq({ name: "A".repeat(100), email: "valid@example.com" });
    const res = makeRes();
    await createCandidate(req, res, vi.fn());
    const nameRejected = res.json.mock.calls.some(
      (c: any[]) => c[0]?.message === "name must be a non-empty string (max 100 characters)"
    );
    expect(nameRejected).toBe(false);
  });

  it("accepts a single-character name (lower boundary)", async () => {
    const req = makeReq({ name: "X", email: "valid@example.com" });
    const res = makeRes();
    await createCandidate(req, res, vi.fn());
    const nameRejected = res.json.mock.calls.some(
      (c: any[]) => c[0]?.message === "name must be a non-empty string (max 100 characters)"
    );
    expect(nameRejected).toBe(false);
  });

  it("accepts Arabic RTL name text without rejecting it", async () => {
    const req = makeReq({ name: "محمود شحاتة", email: "ar@example.com" });
    const res = makeRes();
    await createCandidate(req, res, vi.fn());
    const nameRejected = res.json.mock.calls.some(
      (c: any[]) => c[0]?.message?.startsWith("name must be")
    );
    expect(nameRejected).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// email validation
// ---------------------------------------------------------------------------

describe("createCandidate — email validation (ISSUE-051)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns 400 when email is absent from the request body", async () => {
    const req = makeReq({ name: "Valid Name" });
    const res = makeRes();
    await createCandidate(req, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "A valid email address is required" })
    );
  });

  it("returns 400 when email is null", async () => {
    const req = makeReq({ name: "Valid Name", email: null });
    const res = makeRes();
    await createCandidate(req, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "A valid email address is required" })
    );
  });

  it("returns 400 when email has no @ symbol", async () => {
    const req = makeReq({ name: "Valid Name", email: "notanemail" });
    const res = makeRes();
    await createCandidate(req, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "A valid email address is required" })
    );
  });

  it("returns 400 when email has @ but missing domain TLD (user@nodot)", async () => {
    const req = makeReq({ name: "Valid Name", email: "user@nodot" });
    const res = makeRes();
    await createCandidate(req, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "A valid email address is required" })
    );
  });

  it("returns 400 when email has @ but empty domain part (user@)", async () => {
    const req = makeReq({ name: "Valid Name", email: "user@" });
    const res = makeRes();
    await createCandidate(req, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "A valid email address is required" })
    );
  });

  it("returns 400 when email is a non-string type (number)", async () => {
    const req = makeReq({ name: "Valid Name", email: 42 });
    const res = makeRes();
    await createCandidate(req, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "A valid email address is required" })
    );
  });

  it("accepts a standard valid email and returns 201 from the AI client stub", async () => {
    const req = makeReq({ name: "Jane Doe", email: "jane@example.com" });
    const res = makeRes();
    await createCandidate(req, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith({ id: "ai-cand-1", name: "Test" });
  });

  it("accepts a subaddressed email (plus-addressing) as valid", async () => {
    const req = makeReq({ name: "Valid Name", email: "user+tag@sub.example.com" });
    const res = makeRes();
    await createCandidate(req, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(201);
  });

  it("accepts both valid name and valid email together and reaches the AI client", async () => {
    const { interviewAiCreateUser } = await import("../../../services/interviewAiClient");
    const req = makeReq({ name: "Ahmed Al-Rashid", email: "ahmed@talent.io" });
    const res = makeRes();
    await createCandidate(req, res, vi.fn());
    expect(interviewAiCreateUser).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Ahmed Al-Rashid", email: "ahmed@talent.io" })
    );
    expect(res.status).toHaveBeenCalledWith(201);
  });
});
