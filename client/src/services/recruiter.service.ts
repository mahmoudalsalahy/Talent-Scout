import { apiFetch } from "./api";

export async function listMyJobs() {
  return apiFetch("/api/jobs/my-jobs");
}

export async function createJob(payload) {
  return apiFetch("/api/jobs", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function listApplicantSubmissions() {
  return apiFetch("/api/applicants");
}
