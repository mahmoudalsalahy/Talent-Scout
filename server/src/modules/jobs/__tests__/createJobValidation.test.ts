/**
 * Unit tests for ISSUE-032 — createJob title/description validation.
 *
 * Strategy: call the handler directly, bypassing Express routing.
 * The test fakes req/res so no database connection is needed.
 * All upstream normalizer helpers (normalizeJobStatus, normalizeSkills, etc.)
 * must pass before the title/description checks are reached, so we supply
 * valid values for every field that is validated before line 350.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

// ---------------------------------------------------------------------------
// Module mocks — must be declared before the import under test.
// ---------------------------------------------------------------------------

// pool: mocked so no real DB connection is attempted.
vi.mock("../../../config/db", () => ({
  default: {
    connect: vi.fn(),
    query: vi.fn(),
  },
}));

// Heavy services that talk to external systems.
vi.mock("../../../services/jobPostGenerator", () => ({
  generateJobPostDraft: vi.fn(),
}));
vi.mock("../../../services/interviewAiClient", () => ({
  interviewAiCreateJob: vi.fn(),
  interviewAiSyncQuestions: vi.fn(),
}));
vi.mock("../../../utils/recruiterProfile", () => ({
  ensureRecruiterProfile: vi.fn().mockResolvedValue("recruiter-uuid-1"),
}));
vi.mock("../../notifications/notifications.controller", () => ({
  logNotification: vi.fn(),
  notifyJobRecruiter: vi.fn(),
  notifyRecruiterBySubmission: vi.fn(),
}));

// ---------------------------------------------------------------------------
// Import AFTER mocks are wired.
// ---------------------------------------------------------------------------
import { JobsController } from "../jobs.controller";

// ---------------------------------------------------------------------------
// Helpers — lightweight req/res fakes that record what the handler sends back.
// ---------------------------------------------------------------------------

/**
 * Build a minimal request-like object for createJob.
 * Every field EXCEPT those under test is set to a value that passes the
 * earlier normalization guards so the handler reaches the title/description
 * block at lines 350-360.
 */
function makeReq(overrides: Record<string, unknown> = {}) {
  return {
    body: {
      // valid defaults for all normalised fields
      title: "Software Engineer",
      description: "Build great things.",
      skills: [],
      status: "draft",
      automatedAssessment: false,
      automatedInterview: false,
      assessmentTask: null,
      interviewQuestions: null,
      applicationDeadline: null,
      quizAssessment: null,
      interviewConfig: null,
      salaryMin: null,
      salaryMax: null,
      // merge overrides so individual tests can replace specific fields
      ...overrides,
    },
    user: { userId: "user-uuid-1", role: "recruiter" },
  } as any;
}

/** Tiny response spy that captures status + json body. */
function makeRes() {
  const res: any = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("JobsController.createJob — title validation (ISSUE-032)", () => {
  let controller: JobsController;

  beforeEach(() => {
    controller = new JobsController();
    vi.clearAllMocks();
  });

  it("returns 400 when title is missing from the request body", async () => {
    const req = makeReq({ title: undefined });
    const res = makeRes();

    await controller.createJob(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining("title") })
    );
  });

  it("returns 400 when title is an empty string", async () => {
    const req = makeReq({ title: "" });
    const res = makeRes();

    await controller.createJob(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "title is required and must be a non-empty string" })
    );
  });

  it("returns 400 when title is whitespace-only", async () => {
    const req = makeReq({ title: "   " });
    const res = makeRes();

    await controller.createJob(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "title is required and must be a non-empty string" })
    );
  });

  it("returns 400 when title is a non-string (number)", async () => {
    const req = makeReq({ title: 42 });
    const res = makeRes();

    await controller.createJob(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "title is required and must be a non-empty string" })
    );
  });

  it("returns 400 when title exceeds 500 characters", async () => {
    const req = makeReq({ title: "A".repeat(501) });
    const res = makeRes();

    await controller.createJob(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "title must not exceed 500 characters" })
    );
  });

  it("accepts a title that is exactly 500 characters (boundary)", async () => {
    // A 500-char title is at the boundary — must not be rejected by the length
    // guard.  We do not expect a 400 for this reason; the handler may still
    // fail for other reasons (DB), which we don't care about here.
    const req = makeReq({ title: "B".repeat(500) });
    const res = makeRes();

    await controller.createJob(req, res);

    const statusCalls: number[] = res.status.mock.calls.map((c: any[]) => c[0]);
    // Must NOT have been rejected with 400 for title length.
    const titleLengthRejected = res.json.mock.calls.some((c: any[]) =>
      c[0]?.message === "title must not exceed 500 characters"
    );
    expect(titleLengthRejected).toBe(false);
  });

  it("accepts Arabic title text without rejecting it", async () => {
    const req = makeReq({ title: "مهندس برمجيات أول" });
    const res = makeRes();

    await controller.createJob(req, res);

    const titleRejected = res.json.mock.calls.some((c: any[]) =>
      c[0]?.message?.includes("title")
    );
    expect(titleRejected).toBe(false);
  });
});

describe("JobsController.createJob — description validation (ISSUE-032)", () => {
  let controller: JobsController;

  beforeEach(() => {
    controller = new JobsController();
    vi.clearAllMocks();
  });

  it("returns 400 when description is missing from the request body", async () => {
    const req = makeReq({ description: undefined });
    const res = makeRes();

    await controller.createJob(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "description is required and must be a non-empty string" })
    );
  });

  it("returns 400 when description is an empty string", async () => {
    const req = makeReq({ description: "" });
    const res = makeRes();

    await controller.createJob(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "description is required and must be a non-empty string" })
    );
  });

  it("returns 400 when description is whitespace-only", async () => {
    const req = makeReq({ description: "\n\t  " });
    const res = makeRes();

    await controller.createJob(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "description is required and must be a non-empty string" })
    );
  });

  it("returns 400 when description is a non-string (object)", async () => {
    const req = makeReq({ description: { text: "hello" } });
    const res = makeRes();

    await controller.createJob(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "description is required and must be a non-empty string" })
    );
  });

  it("returns 400 when description exceeds 20 000 characters", async () => {
    const req = makeReq({ description: "D".repeat(20001) });
    const res = makeRes();

    await controller.createJob(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "description must not exceed 20000 characters" })
    );
  });

  it("accepts a description that is exactly 20 000 characters (boundary)", async () => {
    const req = makeReq({ description: "E".repeat(20000) });
    const res = makeRes();

    await controller.createJob(req, res);

    const descRejected = res.json.mock.calls.some((c: any[]) =>
      c[0]?.message === "description must not exceed 20000 characters"
    );
    expect(descRejected).toBe(false);
  });
});

describe("JobsController.createJob — validation passes with valid title and description (ISSUE-032)", () => {
  let controller: JobsController;

  beforeEach(() => {
    controller = new JobsController();
    vi.clearAllMocks();
  });

  it("does not return 400 for title or description when both are valid", async () => {
    // The handler will proceed past validation and hit the DB.
    // We don't care what happens after validation — just that no 400 for these
    // two fields is returned.
    const req = makeReq({
      title: "Senior Backend Engineer",
      description: "Own the infrastructure layer.",
    });
    const res = makeRes();

    await controller.createJob(req, res);

    const validationErrors = ["title is required and must be a non-empty string",
      "title must not exceed 500 characters",
      "description is required and must be a non-empty string",
      "description must not exceed 20000 characters"];

    const wasValidationRejected = res.json.mock.calls.some((c: any[]) =>
      validationErrors.includes(c[0]?.message)
    );
    expect(wasValidationRejected).toBe(false);
  });
});
