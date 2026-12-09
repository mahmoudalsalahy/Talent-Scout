export enum ApplicationStatus {
  Applied = "Applied",
  Screened = "Screened",
  Assessment = "Assessment",
  Interview = "Interview",
  Offer = "Offer",
  Waitlist = "Waitlist",
  Rejected = "Rejected",
}

export enum ApplicationSource {
  Guest = "guest",
  ApplicantUser = "applicant_user",
  RecruiterUpload = "recruiter_upload",
}

export enum UserRole {
  Admin = "admin",
  Recruiter = "recruiter",
  Applicant = "applicant",
}

export enum AssessmentType {
  Technical = "technical",
  Behavioral = "behavioral",
  CodingChallenge = "coding_challenge",
  TakeHome = "take_home",
}

export enum AssessmentStatus {
  Pending = "pending",
  Sent = "sent",
  InProgress = "in_progress",
  Completed = "completed",
  Expired = "expired",
  Cancelled = "cancelled",
}

export enum InterviewFormat {
  VideoCall = "video_call",
  PhoneCall = "phone_call",
  InPerson = "in_person",
  Technical = "technical",
  Panel = "panel",
}

export enum InterviewStatus {
  Scheduled = "scheduled",
  Confirmed = "confirmed",
  Completed = "completed",
  Cancelled = "cancelled",
  NoShow = "no_show",
}

export enum NotificationEventType {
  ApplicationReceived = "application_received",
  StatusChanged = "status_changed",
  AssessmentInvited = "assessment_invited",
  AssessmentCompleted = "assessment_completed",
  InterviewScheduled = "interview_scheduled",
  InterviewReminder = "interview_reminder",
  OfferExtended = "offer_extended",
  OfferAccepted = "offer_accepted",
  OfferDeclined = "offer_declined",
  Rejected = "rejected",
}

export enum NotificationStatus {
  Pending = "pending",
  Sent = "sent",
  Failed = "failed",
  Skipped = "skipped",
}

export interface BaseResponseDto {
  success: boolean;
  message?: string;
}

export interface UserSummaryDto {
  id: string;
  email: string;
  role: UserRole;
}

export interface ApplicationSummaryDto {
  id: string;
  candidateId: string;
  jobId: string;
  status: ApplicationStatus;
}

export interface PipelineStageDto {
  id: string;
  submissionId: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface AssessmentDto extends PipelineStageDto {
  type: AssessmentType;
  status: AssessmentStatus;
  externalLink?: string;
  score?: number;
  maxScore?: number;
  dueAt?: string;
  completedAt?: string;
  notes?: string;
}

export interface InterviewSlotDto extends PipelineStageDto {
  format: InterviewFormat;
  status: InterviewStatus;
  scheduledAt: string;
  durationMinutes: number;
  interviewerName?: string;
  interviewerEmail?: string;
  meetingLink?: string;
  location?: string;
  notes?: string;
}

export interface NotificationDto {
  id: string;
  submissionId?: string;
  eventType: NotificationEventType;
  recipientEmail: string;
  recipientName?: string;
  status: NotificationStatus;
  channel: "email" | "sms" | "in_app";
  sentAt?: string;
  failureReason?: string;
  payload?: Record<string, unknown>;
  createdAt: string;
}

export interface StatusChangeRequestDto {
  submissionId: string;
  status: ApplicationStatus;
  note?: string;
}

export interface StatusChangeResponseDto extends BaseResponseDto {
  submissionId: string;
  previousStatus: ApplicationStatus;
  newStatus: ApplicationStatus;
}

export interface CreateAssessmentRequestDto {
  submissionId: string;
  type: AssessmentType;
  externalLink?: string;
  dueAt?: string;
  notes?: string;
}

export interface CreateInterviewRequestDto {
  submissionId: string;
  format: InterviewFormat;
  scheduledAt: string;
  durationMinutes?: number;
  interviewerName?: string;
  interviewerEmail?: string;
  meetingLink?: string;
  location?: string;
  notes?: string;
}

export interface SendNotificationRequestDto {
  submissionId?: string;
  eventType: NotificationEventType;
  recipientEmail: string;
  recipientName?: string;
  channel?: "email" | "sms" | "in_app";
  payload?: Record<string, unknown>;
}
