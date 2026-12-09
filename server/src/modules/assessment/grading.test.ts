import { describe, it, expect } from "vitest";
import { gradeQuiz, sanitizeQuizForApplicant, isMcq, didPassAssessment } from "./grading";

const MCQ = (id: string, correctAnswer: string) => ({
  id,
  type: "mcq",
  options: ["A", "B", "C", "D"],
  correctAnswer,
});

describe("isMcq", () => {
  it("recognizes mcq case-insensitively", () => {
    expect(isMcq("mcq")).toBe(true);
    expect(isMcq("MCQ")).toBe(true);
    expect(isMcq(" Mcq ")).toBe(true);
  });
  it("rejects non-mcq types", () => {
    expect(isMcq("writing_code")).toBe(false);
    expect(isMcq("use_case")).toBe(false);
    expect(isMcq(undefined)).toBe(false);
  });
});

describe("gradeQuiz", () => {
  it("scores all-correct MCQ as full marks", () => {
    const questions = [MCQ("q1", "A"), MCQ("q2", "B")];
    const grade = gradeQuiz(questions, { q1: "A", q2: "B" });
    expect(grade.score).toBe(2);
    expect(grade.maxScore).toBe(2);
    expect(grade.autoGradedCount).toBe(2);
    expect(grade.pendingReviewCount).toBe(0);
  });

  it("scores partial MCQ correctness", () => {
    const questions = [MCQ("q1", "A"), MCQ("q2", "B")];
    const grade = gradeQuiz(questions, { q1: "A", q2: "C" });
    expect(grade.score).toBe(1);
    expect(grade.maxScore).toBe(2);
  });

  it("normalizes answers (trim + case + whitespace) before matching", () => {
    const questions = [MCQ("q1", "Applies the skill")];
    const grade = gradeQuiz(questions, { q1: "  applies   the SKILL " });
    expect(grade.score).toBe(1);
  });

  it("counts a missing answer as incorrect, not a crash", () => {
    const questions = [MCQ("q1", "A"), MCQ("q2", "B")];
    const grade = gradeQuiz(questions, { q1: "A" });
    expect(grade.score).toBe(1);
    expect(grade.maxScore).toBe(2);
  });

  it("leaves open-ended questions for manual review (not auto-scored)", () => {
    const questions = [
      MCQ("q1", "A"),
      { id: "q2", type: "writing_code", correctAnswer: "rubric text" },
      { id: "q3", type: "use_case", correctAnswer: "rubric text" },
    ];
    const grade = gradeQuiz(questions, { q1: "A", q2: "some code", q3: "analysis" });
    expect(grade.score).toBe(1); // only the MCQ
    expect(grade.maxScore).toBe(1);
    expect(grade.pendingReviewCount).toBe(2);
    expect(grade.perQuestion.filter((q) => q.auto)).toHaveLength(1);
  });

  it("returns null score/maxScore when nothing is auto-gradable", () => {
    const questions = [{ id: "q1", type: "use_case", correctAnswer: "rubric" }];
    const grade = gradeQuiz(questions, { q1: "answer" });
    expect(grade.score).toBeNull();
    expect(grade.maxScore).toBeNull();
    expect(grade.pendingReviewCount).toBe(1);
  });

  it("handles malformed input safely", () => {
    expect(gradeQuiz(null, null)).toEqual({
      score: null,
      maxScore: null,
      autoGradedCount: 0,
      pendingReviewCount: 0,
      perQuestion: [],
    });
    expect(gradeQuiz(undefined, { q1: "A" }).score).toBeNull();
  });

  it("falls back to positional id when a question has no id", () => {
    const questions = [{ type: "mcq", correctAnswer: "A" }];
    // Answer keyed by the positional fallback id used by the grader.
    const grade = gradeQuiz(questions, { "q-0": "A" });
    expect(grade.score).toBe(1);
    expect(grade.perQuestion[0].id).toBe("q-0");
  });
});

describe("didPassAssessment", () => {
  it("passes when the auto-graded ratio meets the threshold", () => {
    const grade = gradeQuiz([MCQ("q1", "A"), MCQ("q2", "B")], { q1: "A", q2: "B" });
    expect(didPassAssessment(grade, 0.6)).toBe(true); // 2/2 = 100%
  });

  it("passes exactly at the threshold boundary", () => {
    // 3 of 5 correct = 0.6
    const questions = [1, 2, 3, 4, 5].map((n) => MCQ(`q${n}`, "A"));
    const grade = gradeQuiz(questions, { q1: "A", q2: "A", q3: "A", q4: "X", q5: "X" });
    expect(didPassAssessment(grade, 0.6)).toBe(true);
  });

  it("fails below the threshold", () => {
    const grade = gradeQuiz([MCQ("q1", "A"), MCQ("q2", "B")], { q1: "A", q2: "X" });
    expect(didPassAssessment(grade, 0.6)).toBe(false); // 1/2 = 50%
  });

  it("never auto-passes when nothing is auto-gradable (all open-ended)", () => {
    const grade = gradeQuiz(
      [{ id: "q1", type: "use_case", correctAnswer: "rubric" }],
      { q1: "an answer" }
    );
    expect(grade.maxScore).toBeNull();
    expect(didPassAssessment(grade, 0)).toBe(false); // even threshold 0 cannot pass
  });
});

describe("sanitizeQuizForApplicant", () => {
  it("removes correctAnswer from every question", () => {
    const quiz = {
      durationMinutes: 20,
      questions: [
        { id: "q1", type: "mcq", text: "Q1?", options: ["A", "B"], correctAnswer: "A" },
        { id: "q2", type: "use_case", text: "Q2?", correctAnswer: "rubric" },
      ],
    };
    const sanitized = sanitizeQuizForApplicant(quiz) as any;
    expect(sanitized.questions[0]).not.toHaveProperty("correctAnswer");
    expect(sanitized.questions[1]).not.toHaveProperty("correctAnswer");
    // Non-answer fields are preserved.
    expect(sanitized.questions[0].text).toBe("Q1?");
    expect(sanitized.questions[0].options).toEqual(["A", "B"]);
    expect(sanitized.durationMinutes).toBe(20);
  });

  it("does not mutate the original quiz object", () => {
    const quiz = { questions: [{ id: "q1", correctAnswer: "A" }] };
    sanitizeQuizForApplicant(quiz);
    expect(quiz.questions[0].correctAnswer).toBe("A");
  });

  it("passes through null / non-object inputs unchanged", () => {
    expect(sanitizeQuizForApplicant(null)).toBeNull();
    expect(sanitizeQuizForApplicant(undefined)).toBeUndefined();
    expect(sanitizeQuizForApplicant({ noQuestions: true } as any)).toEqual({ noQuestions: true });
  });
});
