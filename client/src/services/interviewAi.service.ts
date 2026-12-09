/**
 * Interview AI Service — API calls to /api/interview-ai/*
 */

import { apiFetch } from "./api";

// ── Types ────────────────────────────────────────────────────────────────────

export interface InterviewAiJob {
  id: number;
  title: string;
  company: string;
  salary: number;
  job_type: string;
  description: string;
  skills?: string;
  requirements?: string;
  hrId?: number;
  questions?: { id: number; job_id: number; question: string }[];
}

export interface InterviewAiCandidate {
  userId: number;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  gender: string;
  degree: string;
  status: string;
  CV_FilePath: string;
  processing_status?: string | null;
  result_quality?: string | null;
  total_score?: number | null;
  queued_at?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
}

export interface InterviewAiScoreReport {
  user_id: number;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  cv: string;
  questions: {
    question: string;
    video?: string;
    summary?: string;
    relevance?: number;
    justification?: string | null;
    emotion?: string;
    degraded?: boolean;
    warnings?: string[];
  }[];
  total_score: number;
  total_english_score: number;
  trait1: string;
  trait2: string;
  trait3: string;
  trait4: string;
  trait5: string;
  result_quality: string;
  degraded: boolean;
  warnings: string[];
  overall_summary?: string | null;
}

export interface InterviewAiTaskStatus {
  status: string;
  result_quality?: string | null;
  queued_at?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
}

// ── API Functions ────────────────────────────────────────────────────────────

export async function interviewAiHealthCheck() {
  return apiFetch("/api/interview-ai/health");
}

export async function createInterviewAiJob(payload: {
  title: string;
  description: string;
  salary: number;
  company: string;
  job_type: string;
  skills: string;
  requirements: string;
  questions: { question: string }[];
}): Promise<InterviewAiJob> {
  return apiFetch("/api/interview-ai/jobs", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchInterviewAiJobs(): Promise<{ jobs: InterviewAiJob[] }> {
  return apiFetch("/api/interview-ai/jobs");
}

export async function fetchInterviewAiJobInfo(jobId: number): Promise<InterviewAiJob> {
  return apiFetch(`/api/interview-ai/jobs/${jobId}`);
}

export async function fetchInterviewAiCandidates(
  jobId: number
): Promise<InterviewAiCandidate[]> {
  return apiFetch(`/api/interview-ai/jobs/${jobId}/candidates`);
}

export async function createInterviewAiCandidate(payload: {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  gender: string;
  degree: string;
  jobId: number;
}): Promise<{ id: number }> {
  return apiFetch("/api/interview-ai/candidates", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function uploadInterviewCv(
  userId: number,
  jobId: number,
  file: File
): Promise<{ file_path: string }> {
  const formData = new FormData();
  formData.append("file", file);
  return apiFetch(
    `/api/interview-ai/upload/user/upload-CV?uid=${userId}&jobId=${jobId}`,
    { method: "PUT", body: formData, headers: {} }
  );
}

export async function uploadInterviewVideo(
  userId: number,
  jobId: number,
  questionId: number,
  file: File
): Promise<{ message: string; file_path: string }> {
  const formData = new FormData();
  formData.append("file", file);
  return apiFetch(
    `/api/interview-ai/upload/user/upload-video?userId=${userId}&jobId=${jobId}&questionId=${questionId}`,
    { method: "POST", body: formData, headers: {} }
  );
}

export async function computeInterviewScores(payload: {
  user_id: number;
  job_id: number;
  hr_id?: number;
}) {
  return apiFetch("/api/interview-ai/compute-scores", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchInterviewTaskStatus(
  userId: number,
  jobId: number
): Promise<InterviewAiTaskStatus> {
  return apiFetch(`/api/interview-ai/task-status/${userId}/${jobId}`);
}

export async function fetchInterviewScoreReport(payload: {
  user_id: number;
  job_id: number;
}): Promise<InterviewAiScoreReport> {
  return apiFetch("/api/interview-ai/scores", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
