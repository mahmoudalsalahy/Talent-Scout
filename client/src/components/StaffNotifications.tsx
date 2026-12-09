import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { UserRole } from "@talentscout/shared";
import { authStorage } from "../config/authStorage";
import { normalizeRole } from "../config/roles";
import NotificationsBell, {
  readString,
  type NotificationItem,
  type NotificationCopy,
} from "./NotificationsBell";

// Notification bell for recruiters and admins. Both read from the same /inbox
// endpoint (notifications targeted at their user id); admins additionally
// receive company onboarding requests. Routes point at recruiter pages, which
// admins can also reach (admin is a superuser).

export function buildStaffCopy(item: NotificationItem, t: TFunction): NotificationCopy {
  const payload = item.payload;
  const eventType = String(item.eventType || "");
  const jobTitle = item.jobTitle || readString(payload, "jobTitle") || t("notifications.newUpdate");
  const candidateName = readString(payload, "candidateName") || "A candidate";

  if (eventType === "new_application") {
    return {
      tone: "accent",
      title: t("notifications.newApplication"),
      message: t("notifications.newApplicationMsg", { name: candidateName, job: jobTitle }),
      actionLabel: t("notifications.actionReviewApplicants"),
      actionTo: "/hr/applicants",
    };
  }

  if (eventType === "candidate_screened") {
    const failed = readString(payload, "screeningStatus").toLowerCase() === "failed";
    return {
      tone: failed ? "warning" : "success",
      title: t("notifications.screeningFinished"),
      message: t("notifications.screeningFinishedMsg", { name: candidateName, job: jobTitle }),
      actionLabel: t("notifications.actionOpenPipeline"),
      actionTo: "/hr/pipeline",
    };
  }

  if (eventType === "candidate_assessment_completed") {
    const advanced = Boolean(
      payload && typeof payload === "object" && payload["advancedToInterview"]
    );
    return {
      tone: "success",
      title: t("notifications.assessmentSubmitted"),
      message: advanced
        ? t("notifications.assessmentSubmittedAdvanced", { name: candidateName, job: jobTitle })
        : t("notifications.assessmentSubmittedMsg", { name: candidateName, job: jobTitle }),
      actionLabel: t("notifications.actionReviewAssessments"),
      actionTo: "/hr/assessment-review",
    };
  }

  if (eventType === "candidate_interview_completed") {
    return {
      tone: "accent",
      title: t("notifications.interviewCompleted"),
      message: t("notifications.interviewCompletedMsg", { name: candidateName, job: jobTitle }),
      actionLabel: t("notifications.actionReviewApplicants"),
      actionTo: "/hr/applicants",
    };
  }

  if (eventType === "company_request_submitted") {
    const companyName = readString(payload, "companyName") || "A company";
    const requesterName = readString(payload, "requesterName");
    return {
      tone: "accent",
      title: t("notifications.companyRequest"),
      message: requesterName
        ? t("notifications.companyRequestMsg", { company: companyName, requester: requesterName })
        : t("notifications.companyRequestMsgNoRequester", { company: companyName }),
      actionLabel: t("notifications.actionReviewRequest"),
      actionTo: "/admin/company-requests",
    };
  }

  return {
    tone: "info",
    title: t("notifications.newUpdate"),
    message: t("notifications.newUpdateMsg", { job: jobTitle }),
    actionLabel: t("notifications.actionOpenDashboard"),
    actionTo: "/hr/dashboard",
  };
}

export default function StaffNotifications() {
  const { t } = useTranslation();
  const user = authStorage.getUser();
  const role = normalizeRole(user?.role);
  const fullPagePath = role === UserRole.Admin ? "/admin/notifications" : "/hr/notifications";

  return (
    <NotificationsBell
      fetchPath="/api/notifications/inbox"
      readAllPath="/api/notifications/inbox/read-all"
      buildCopy={buildStaffCopy}
      description={t("notifications.staffDesc")}
      emptyText={t("notifications.staffEmpty")}
      fullPagePath={fullPagePath}
    />
  );
}
