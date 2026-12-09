/**
 * Unit tests for ISSUE-039/052 — batchUpdateStatus enforces VALID_TRANSITIONS.
 *
 * Strategy: invoke the exported handler directly with faked req/res and a
 * mocked pool.  Query calls are stubbed in order:
 *   0: BEGIN
 *   1: SELECT recruiter (ownership check)
 *   2: SELECT submissions FOR UPDATE (drives VALID_TRANSITIONS logic)
 *   3: UPDATE (only reached when at least one submission is allowed)
 *   4: COMMIT / ROLLBACK
 *
 * VALID_TRANSITIONS (as declared in applicants.controller.ts line 975):
 *   Applied    → Screened | Assessment | Interview | Offer | Waitlist | Rejected
 *   Screened   → Assessment | Interview | Offer | Waitlist | Rejected
 *   Assessment → Interview | Offer | Waitlist | Rejected
 *   Interview  → Offer | Waitlist | Rejected
 *   Offer      → Waitlist | Rejected
 *   Waitlist   → Applied | Screened | Assessment | Interview | Offer | Rejected
 *   Rejected   → Waitlist   (only)
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

// ---------------------------------------------------------------------------
// vi.hoisted — spies must be created before vi.mock factories are hoisted.
// ---------------------------------------------------------------------------
const { mockRelease, mockQuery, mockConnect } = vi.hoisted(() => {
  const mockRelease = vi.fn();
  const mockQuery = vi.fn();
  const mockConnect = vi.fn().mockResolvedValue({
    query: mockQuery,
    release: mockRelease,
  });
  return { mockRelease, mockQuery, mockConnect };
});

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------
vi.mock("../../../config/db", () => ({
  default: { connect: mockConnect, query: vi.fn() },
}));

vi.mock("../../notifications/notifications.controller", () => ({
  logNotification: vi.fn(),
  notifyJobRecruiter: vi.fn(),
  notifyRecruiterBySubmission: vi.fn(),
}));

vi.mock("../../../config/storage", () => ({
  cleanupTempFile: vi.fn(),
  createSignedUrl: vi.fn(),
  downloadStorageObject: vi.fn(),
  removeStorageObjects: vi.fn(),
  uploadStorageObject: vi.fn(),
}));

vi.mock("../../assessment/grading", () => ({
  sanitizeQuizForApplicant: vi.fn((x: unknown) => x),
  gradeQuiz: vi.fn(),
  didPassAssessment: vi.fn(),
  isMcq: vi.fn(),
}));

vi.mock("../../../services/interviewAiClient", () => ({
  interviewAiCreateJob: vi.fn(),
  interviewAiSyncQuestions: vi.fn(),
  interviewAiCreateUser: vi.fn(),
  interviewAiListUsers: vi.fn(),
  interviewAiGetTask: vi.fn(),
  interviewAiGetUserScores: vi.fn(),
}));

// ---------------------------------------------------------------------------
import { batchUpdateStatus } from "../applicants.controller";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const RECRUITER_ROW = [{ id: "recruiter-uuid-1" }];

/**
 * Wire up mockQuery for one complete handler call.
 *
 * Call order:
 *   0  BEGIN
 *   1  SELECT recruiter → RECRUITER_ROW (ownership pass)
 *   2  SELECT submissions FOR UPDATE → submissionRows
 *   3  UPDATE → updatedRows  (only called when allowed.length > 0)
 *   4  COMMIT or ROLLBACK
 */
function setupPoolMock(
  submissionRows: Array<{ id: string; status: string }>,
  updatedRows: Array<{ id: string; email: string; first_name: string; last_name: string; job_post_id: string }> = []
) {
  mockQuery
    .mockResolvedValueOnce({ rows: [] })             // BEGIN
    .mockResolvedValueOnce({ rows: RECRUITER_ROW })  // SELECT recruiter
    .mockResolvedValueOnce({ rows: submissionRows }) // SELECT submissions FOR UPDATE
    .mockResolvedValueOnce({ rows: updatedRows })    // UPDATE
    .mockResolvedValueOnce({ rows: [] });            // COMMIT / ROLLBACK
}

function makeReq(body: Record<string, unknown>, userId = "user-uuid-1") {
  return { body, user: { userId, role: "recruiter" } } as any;
}

function makeRes() {
  const res: any = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
}

// ---------------------------------------------------------------------------
// Input validation tests (no DB connection needed)
// ---------------------------------------------------------------------------

describe("batchUpdateStatus — input validation", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockConnect.mockResolvedValue({ query: mockQuery, release: mockRelease });
  });

  it("returns 401 when there is no authenticated user", async () => {
    const req = { body: { submissionIds: ["id1"], status: "Screened" }, user: undefined } as any;
    const res = makeRes();
    await batchUpdateStatus(req, res);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it("returns 400 when submissionIds is not an array", async () => {
    const req = makeReq({ submissionIds: "id1", status: "Screened" });
    const res = makeRes();
    await batchUpdateStatus(req, res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining("submissionIds") })
    );
  });

  it("returns 400 when status is missing from the request body", async () => {
    const req = makeReq({ submissionIds: ["id1"] });
    const res = makeRes();
    await batchUpdateStatus(req, res);
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it("returns 400 when status is not a valid pipeline status value", async () => {
    const req = makeReq({ submissionIds: ["id1"], status: "Hired" });
    const res = makeRes();
    await batchUpdateStatus(req, res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining("status must be one of") })
    );
  });

  it("short-circuits with 200 success when submissionIds is an empty array", async () => {
    const req = makeReq({ submissionIds: [], status: "Screened" });
    const res = makeRes();
    await batchUpdateStatus(req, res);
    // Must succeed immediately without opening a DB connection.
    expect(res.json).toHaveBeenCalledWith({ success: true });
    expect(mockConnect).not.toHaveBeenCalled();
  });

  it("returns 404 when the authenticated user has no recruiter profile", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] })  // BEGIN
      .mockResolvedValueOnce({ rows: [] }); // SELECT recruiter → empty

    const req = makeReq({ submissionIds: ["aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"], status: "Screened" });
    const res = makeRes();
    await batchUpdateStatus(req, res);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Recruiter profile not found" })
    );
  });
});

// ---------------------------------------------------------------------------
// VALID_TRANSITIONS enforcement tests
// ---------------------------------------------------------------------------

describe("batchUpdateStatus — VALID_TRANSITIONS enforcement (ISSUE-039/052)", () => {
  const SUB_1 = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
  const SUB_2 = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";

  beforeEach(() => {
    // resetAllMocks clears both call history AND mockResolvedValueOnce queues,
    // preventing stale queue entries from leaking between tests.
    vi.resetAllMocks();
    mockConnect.mockResolvedValue({ query: mockQuery, release: mockRelease });
  });

  // Allowed forward transitions --------------------------------------------------

  it("allows Applied → Screened and returns updatedCount: 1 with empty skipped list", async () => {
    setupPoolMock(
      [{ id: SUB_1, status: "Applied" }],
      [{ id: SUB_1, email: "a@example.com", first_name: "Ann", last_name: "B", job_post_id: "jp1" }]
    );
    const req = makeReq({ submissionIds: [SUB_1], status: "Screened" });
    const res = makeRes();
    await batchUpdateStatus(req, res);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ success: true, updatedCount: 1, skipped: [] })
    );
  });

  it("allows Screened → Assessment and returns updatedCount: 1", async () => {
    setupPoolMock(
      [{ id: SUB_1, status: "Screened" }],
      [{ id: SUB_1, email: "b@example.com", first_name: "Bob", last_name: "C", job_post_id: "jp1" }]
    );
    const req = makeReq({ submissionIds: [SUB_1], status: "Assessment" });
    const res = makeRes();
    await batchUpdateStatus(req, res);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ success: true, updatedCount: 1, skipped: [] })
    );
  });

  it("allows Waitlist → Applied (re-entry path is included in VALID_TRANSITIONS)", async () => {
    setupPoolMock(
      [{ id: SUB_1, status: "Waitlist" }],
      [{ id: SUB_1, email: "c@example.com", first_name: "Cara", last_name: "D", job_post_id: "jp1" }]
    );
    const req = makeReq({ submissionIds: [SUB_1], status: "Applied" });
    const res = makeRes();
    await batchUpdateStatus(req, res);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ success: true, updatedCount: 1, skipped: [] })
    );
  });

  it("always allows any → Rejected (universal exit ramp)", async () => {
    setupPoolMock(
      [{ id: SUB_1, status: "Interview" }],
      [{ id: SUB_1, email: "e@example.com", first_name: "Eve", last_name: "F", job_post_id: "jp1" }]
    );
    const req = makeReq({ submissionIds: [SUB_1], status: "Rejected" });
    const res = makeRes();
    await batchUpdateStatus(req, res);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ success: true, updatedCount: 1, skipped: [] })
    );
  });

  it("always allows any → Waitlist (Offer → Waitlist)", async () => {
    setupPoolMock(
      [{ id: SUB_1, status: "Offer" }],
      [{ id: SUB_1, email: "f@example.com", first_name: "Finn", last_name: "G", job_post_id: "jp1" }]
    );
    const req = makeReq({ submissionIds: [SUB_1], status: "Waitlist" });
    const res = makeRes();
    await batchUpdateStatus(req, res);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ success: true, updatedCount: 1, skipped: [] })
    );
  });

  // Disallowed transitions -------------------------------------------------------

  it("returns 422 when Rejected → Applied is attempted (only Rejected → Waitlist is allowed)", async () => {
    setupPoolMock([{ id: SUB_1, status: "Rejected" }], []);
    const req = makeReq({ submissionIds: [SUB_1], status: "Applied" });
    const res = makeRes();
    await batchUpdateStatus(req, res);
    expect(res.status).toHaveBeenCalledWith(422);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("No submissions can transition"),
        skipped: expect.arrayContaining([
          expect.objectContaining({
            id: SUB_1,
            reason: expect.stringContaining("Rejected"),
          }),
        ]),
      })
    );
  });

  it("returns 422 when Offer → Interview is attempted (backward move not in VALID_TRANSITIONS)", async () => {
    setupPoolMock([{ id: SUB_1, status: "Offer" }], []);
    const req = makeReq({ submissionIds: [SUB_1], status: "Interview" });
    const res = makeRes();
    await batchUpdateStatus(req, res);
    expect(res.status).toHaveBeenCalledWith(422);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("No submissions can transition"),
        skipped: [expect.objectContaining({ id: SUB_1 })],
      })
    );
  });

  it("returns 422 when Assessment → Screened is attempted (backward move not allowed)", async () => {
    setupPoolMock([{ id: SUB_1, status: "Assessment" }], []);
    const req = makeReq({ submissionIds: [SUB_1], status: "Screened" });
    const res = makeRes();
    await batchUpdateStatus(req, res);
    expect(res.status).toHaveBeenCalledWith(422);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("No submissions can transition"),
        skipped: [expect.objectContaining({ id: SUB_1 })],
      })
    );
  });

  it("returns 422 when every submission in the batch is blocked (all invalid transitions)", async () => {
    setupPoolMock(
      [
        { id: SUB_1, status: "Offer" },    // Offer → Assessment: not in VALID_TRANSITIONS
        { id: SUB_2, status: "Rejected" }, // Rejected → Assessment: not in VALID_TRANSITIONS
      ],
      []
    );
    const req = makeReq({ submissionIds: [SUB_1, SUB_2], status: "Assessment" });
    const res = makeRes();
    await batchUpdateStatus(req, res);
    expect(res.status).toHaveBeenCalledWith(422);
    const body = res.json.mock.calls[0][0];
    expect(body.skipped).toHaveLength(2);
  });

  // Mixed-batch behaviour --------------------------------------------------------

  it("updates allowed submissions and reports skipped ones in a mixed batch", async () => {
    // SUB_1 is Applied → Screened (allowed)
    // SUB_2 is Offer → Screened (Offer can only go to Waitlist or Rejected)
    setupPoolMock(
      [
        { id: SUB_1, status: "Applied" },
        { id: SUB_2, status: "Offer" },
      ],
      [{ id: SUB_1, email: "d@example.com", first_name: "Dan", last_name: "E", job_post_id: "jp1" }]
    );
    const req = makeReq({ submissionIds: [SUB_1, SUB_2], status: "Screened" });
    const res = makeRes();
    await batchUpdateStatus(req, res);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        updatedCount: 1,
        skipped: [
          expect.objectContaining({
            id: SUB_2,
            reason: expect.stringContaining("Offer"),
          }),
        ],
      })
    );
  });

  it("skipped list contains the reason string quoting the current status", async () => {
    setupPoolMock([{ id: SUB_1, status: "Interview" }], []);
    const req = makeReq({ submissionIds: [SUB_1], status: "Applied" });
    const res = makeRes();
    await batchUpdateStatus(req, res);
    const body = res.json.mock.calls[0][0];
    // Reason must mention the current status so recruiters understand what failed.
    expect(body.skipped[0].reason).toMatch(/Interview/);
  });
});
