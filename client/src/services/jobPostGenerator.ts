import { apiFetch } from "./api";

export type JobPostGenerationInput = {
  prompt: string;
  jobLevel?: string;
  employmentType?: string;
  industry?: string;
  locationHint?: string;
  salaryMinHint?: number | null;
  salaryMaxHint?: number | null;
};

export type GeneratedJobPostDraft = {
  title: string;
  description: string;
  responsibilities: string[];
  requirements: string[];
  skills: string[];
  location: string;
  salaryMin: number | null;
  salaryMax: number | null;
  _fallback?: boolean;
};

export function generateJobPostDraft(
  input: JobPostGenerationInput
): Promise<GeneratedJobPostDraft> {
  return apiFetch("/api/jobs/generate", {
    method: "POST",
    body: JSON.stringify(input),
  }) as Promise<GeneratedJobPostDraft>;
}
