/**
 * Pure quiz grading + sanitization helpers. No DB / IO so they are easy to unit
 * test. The recruiter-configured quiz lives on `job_posts.quiz_assessment`; each
 * question carries `{ id, type, options?, correctAnswer }`. MCQ questions are
 * auto-graded by exact (normalized) option match. Open-ended questions
 * (writing_code / use_case) are left for manual / LLM review by the recruiter.
 */

export type QuizQuestion = {
  id?: string;
  type?: string;
  options?: unknown;
  correctAnswer?: unknown;
  [key: string]: unknown;
};

export type PerQuestionGrade = {
  id: string;
  type: string;
  auto: boolean;
  correct: boolean | null;
};

export type QuizGrade = {
  /** Points earned on auto-gradable (MCQ) questions, or null if none are auto-gradable. */
  score: number | null;
  /** Number of auto-gradable (MCQ) questions, or null if none. */
  maxScore: number | null;
  /** Count of auto-graded questions (== maxScore when not null). */
  autoGradedCount: number;
  /** Open-ended questions awaiting recruiter / LLM review. */
  pendingReviewCount: number;
  perQuestion: PerQuestionGrade[];
};

function normalizeAnswer(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

export function isMcq(type: unknown): boolean {
  return String(type ?? "").trim().toLowerCase() === "mcq";
}

/**
 * Grade submitted answers against the recruiter-configured questions.
 * `answers` maps questionId -> submitted answer string.
 */
export function gradeQuiz(
  questions: unknown,
  answers: unknown
): QuizGrade {
  const list: QuizQuestion[] = Array.isArray(questions) ? (questions as QuizQuestion[]) : [];
  const answerMap: Record<string, unknown> =
    answers && typeof answers === "object" ? (answers as Record<string, unknown>) : {};

  let earned = 0;
  let gradable = 0;
  let pendingReviewCount = 0;
  const perQuestion: PerQuestionGrade[] = [];

  list.forEach((question, index) => {
    const id = typeof question?.id === "string" && question.id.trim() ? question.id : `q-${index}`;
    const type = String(question?.type ?? "mcq").trim().toLowerCase() || "mcq";
    const correct = normalizeAnswer(question?.correctAnswer);

    if (isMcq(type) && correct) {
      gradable += 1;
      const submitted = normalizeAnswer(answerMap[id]);
      const isCorrect = submitted.length > 0 && submitted === correct;
      if (isCorrect) earned += 1;
      perQuestion.push({ id, type, auto: true, correct: isCorrect });
    } else {
      pendingReviewCount += 1;
      perQuestion.push({ id, type, auto: false, correct: null });
    }
  });

  return {
    score: gradable > 0 ? earned : null,
    maxScore: gradable > 0 ? gradable : null,
    autoGradedCount: gradable,
    pendingReviewCount,
    perQuestion,
  };
}

/**
 * Decide whether an auto-graded result is a "pass" for auto-advancing the
 * candidate to the interview stage. Only the auto-gradable (MCQ) portion counts:
 * if nothing was auto-gradable (all open-ended), we cannot objectively pass and
 * return false so a recruiter reviews it manually.
 *
 * @param threshold required correct ratio in [0,1] (e.g. 0.6 = 60%).
 */
export function didPassAssessment(grade: QuizGrade, threshold: number): boolean {
  const total = grade.maxScore ?? 0;
  if (total <= 0) return false;
  const earned = grade.score ?? 0;
  return earned / total >= threshold;
}

/**
 * Return a copy of the recruiter quiz payload with every `correctAnswer`
 * removed, safe to expose to the applicant-facing client. Prevents the answer
 * key from leaking in the network response (which also made auto-grading
 * trivially gameable).
 */
export function sanitizeQuizForApplicant<T>(quiz: T): T {
  if (!quiz || typeof quiz !== "object") return quiz;
  const source = quiz as Record<string, unknown>;
  const questions = source.questions;
  if (!Array.isArray(questions)) return quiz;

  const sanitizedQuestions = questions.map((question) => {
    if (!question || typeof question !== "object") return question;
    const { correctAnswer, ...rest } = question as Record<string, unknown>;
    void correctAnswer;
    return rest;
  });

  return { ...source, questions: sanitizedQuestions } as T;
}
