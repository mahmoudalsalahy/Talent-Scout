/**
 * Interview Scheduler Service — API calls to /api/interview/*
 */

import { apiFetch } from "./api";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface AvailabilityWindow {
  id: string;
  recruiterId: string;
  jobPostId?: string;
  weekday?: number;
  specificDate?: string;
  startMinute: number;
  endMinute: number;
  slotMinutes: number;
  timezone: string;
  format: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAvailabilityWindowInput {
  jobPostId?: string;
  weekday?: number;
  specificDate?: string;
  startMinute: number;
  endMinute: number;
  slotMinutes?: number;
  timezone: string;
  format?: string;
}

export interface CalendarSlot {
  id: string;
  submissionId: string;
  format: string;
  status: string;
  scheduledAt: string;
  durationMinutes: number;
  candidateName: string;
  jobTitle: string;
  meetingLink?: string;
  location?: string;
  timezone: string;
}

export interface OpenSlot {
  startUtc: string;
  endUtc: string;
  format: string;
  availabilityId: string;
}

export interface BookedSlot {
  id: string;
  scheduledAt: string;
  durationMinutes: number;
  format: string;
}

export interface TokenBookingInfo {
  submission: {
    id: string;
    firstName: string;
    lastName: string;
    jobTitle: string;
  };
  openSlots: OpenSlot[];
}

// ── Availability Windows ───────────────────────────────────────────────────────

export async function getAvailabilityWindows(jobPostId?: string): Promise<AvailabilityWindow[]> {
  const qs = jobPostId ? `?jobPostId=${encodeURIComponent(jobPostId)}` : "";
  const data = await apiFetch(`/api/interview/availability${qs}`);
  return Array.isArray(data) ? data : data?.windows ?? [];
}

export async function createAvailabilityWindow(
  data: CreateAvailabilityWindowInput
): Promise<AvailabilityWindow> {
  return apiFetch("/api/interview/availability", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updateAvailabilityWindow(
  id: string,
  data: Partial<CreateAvailabilityWindowInput>
): Promise<AvailabilityWindow> {
  return apiFetch(`/api/interview/availability/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function deleteAvailabilityWindow(id: string): Promise<void> {
  await apiFetch(`/api/interview/availability/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

// ── Calendar ──────────────────────────────────────────────────────────────────

export async function getCalendarSlots(from: string, to: string): Promise<CalendarSlot[]> {
  const qs = `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
  const data = await apiFetch(`/api/interview/calendar${qs}`);
  return Array.isArray(data) ? data : data?.slots ?? [];
}

export function getSlotIcsUrl(slotId: string): string {
  return `/api/interview/${encodeURIComponent(slotId)}/calendar.ics`;
}

// ── Open Slots / Booking (candidate) ─────────────────────────────────────────

export async function getOpenSlots(submissionId: string): Promise<OpenSlot[]> {
  const data = await apiFetch(`/api/interview/open-slots?submissionId=${encodeURIComponent(submissionId)}`);
  return Array.isArray(data) ? data : data?.slots ?? [];
}

export async function bookSlot(
  submissionId: string,
  startUtc: string,
  format?: string
): Promise<BookedSlot> {
  return apiFetch("/api/interview/book", {
    method: "POST",
    body: JSON.stringify({ submissionId, startUtc, format }),
  });
}

// ── Token-based booking (public) ──────────────────────────────────────────────

export async function resolveBookingToken(token: string): Promise<TokenBookingInfo> {
  return apiFetch(`/api/interview/booking/${encodeURIComponent(token)}`);
}

export async function bookViaToken(
  token: string,
  startUtc: string,
  format?: string
): Promise<BookedSlot> {
  return apiFetch(`/api/interview/booking/${encodeURIComponent(token)}`, {
    method: "POST",
    body: JSON.stringify({ startUtc, format }),
  });
}

// ── Booking token generation (recruiter) ──────────────────────────────────────

export async function createBookingToken(
  submissionId: string,
  expiresInHours?: number
): Promise<{ token: string; expiresAt: string }> {
  return apiFetch("/api/interview/booking-token", {
    method: "POST",
    body: JSON.stringify({ submissionId, expiresInHours }),
  });
}
