import { apiFetch } from "./api";

export async function listPublicJobs() {
  return apiFetch("/api/jobs");
}

export async function createApplicantSubmission(payload) {
  return apiFetch("/api/applicants", {
    method: "POST",
    body: payload,
  });
}

export async function runScreening(payload) {
  return apiFetch("/api/screening/run", {
    method: "POST",
    body: payload,
  });
}
