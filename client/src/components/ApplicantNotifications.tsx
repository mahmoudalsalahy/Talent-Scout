import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import NotificationsBell, {
  formatNotificationTime,
  formatStatusLabel,
  readString,
  type NotificationItem,
  type NotificationCopy,
} from "./NotificationsBell";

export function buildNotificationCopy(item: NotificationItem, t: TFunction): NotificationCopy {
  const payload = item.payload;
  const jobTitle = item.jobTitle || readString(payload, "jobTitle") || t("notifications.applicationUpdate");
  const eventType = String(item.eventType || "");
  const newStatus = readString(payload, "newStatus").toLowerCase();
  const delivery = readString(payload, "delivery");
  const scheduledAt = readString(payload, "scheduledAt");
  const screeningStatus = readString(payload, "screeningStatus").toLowerCase();

  if (eventType === "application_received") {
    return {
      tone: "info",
      title: t("notifications.applicationReceived"),
      message: t("notifications.applicationReceivedMsg", { job: jobTitle }),
      actionLabel: t("notifications.actionOpenApplications"),
      actionTo: "/applicant/applications",
    };
  }

  if (eventType === "assessment_invited") {
    const isInAppAssessment = delivery === "in_app";
    const titleKey =
      delivery === "external_link"
        ? "notifications.assessmentSent"
        : isInAppAssessment
          ? "notifications.assessmentAvailable"
          : "notifications.assessmentUpdate";
    const msgKey =
      delivery === "external_link"
        ? "notifications.assessmentSentMsg"
        : isInAppAssessment
          ? "notifications.assessmentAvailableMsg"
          : "notifications.assessmentUpdateMsg";
    return {
      tone: "accent",
      title: t(titleKey),
      message: t(msgKey, { job: jobTitle }),
      actionLabel: isInAppAssessment
        ? t("notifications.actionOpenAssessment")
        : t("notifications.actionOpenApplications"),
      actionTo:
        isInAppAssessment && item.submissionId
          ? `/applicant/applications/${item.submissionId}/assessment`
          : "/applicant/applications",
    };
  }

  if (eventType === "assessment_completed") {
    return {
      tone: "success",
      title: t("notifications.assessmentCompletedTitle"),
      message: t("notifications.assessmentCompletedMsg", { job: jobTitle }),
      actionLabel: t("notifications.actionOpenApplications"),
      actionTo: "/applicant/applications",
    };
  }

  if (eventType === "interview_scheduled") {
    const timeStr = scheduledAt ? formatNotificationTime(scheduledAt, "en-US") : "";
    return {
      tone: "accent",
      title: t("notifications.interviewScheduled"),
      message: scheduledAt
        ? t("notifications.interviewScheduledMsg", { job: jobTitle, time: timeStr })
        : t("notifications.interviewScheduledMsgNoTime", { job: jobTitle }),
      actionLabel: t("notifications.actionOpenApplications"),
      actionTo: "/applicant/applications",
    };
  }

  if (eventType === "rejected") {
    return {
      tone: "warning",
      title: t("notifications.rejectedTitle"),
      message: t("notifications.rejectedMsg", { job: jobTitle }),
      actionLabel: t("notifications.actionOpenApplications"),
      actionTo: "/applicant/applications",
    };
  }

  if (eventType === "status_changed" && newStatus === "screened") {
    const failed = screeningStatus === "failed";
    return {
      tone: failed ? "warning" : "success",
      title: t("notifications.screeningPassedTitle"),
      message: failed
        ? t("notifications.screeningFlaggedMsg", { job: jobTitle })
        : t("notifications.screeningPassedMsg", { job: jobTitle }),
      actionLabel: failed
        ? t("notifications.actionOpenApplications")
        : t("notifications.actionViewFeedback"),
      actionTo:
        !failed && item.submissionId
          ? `/applicant/applications/${item.submissionId}/feedback`
          : "/applicant/applications",
    };
  }

  if (eventType === "status_changed" && newStatus) {
    const statusLabel = formatStatusLabel(newStatus);
    return {
      tone: newStatus === "rejected" ? "warning" : "info",
      title: t("notifications.statusUpdate", { status: statusLabel }),
      message: t("notifications.statusUpdateMsg", { job: jobTitle, status: statusLabel }),
      actionLabel: t("notifications.actionOpenApplications"),
      actionTo: "/applicant/applications",
    };
  }

  return {
    tone: "info",
    title: t("notifications.applicationUpdate"),
    message: t("notifications.applicationUpdateMsg", { job: jobTitle }),
    actionLabel: t("notifications.actionOpenApplications"),
    actionTo: "/applicant/applications",
  };
}

export default function ApplicantNotifications() {
  const { t } = useTranslation();

  return (
    <NotificationsBell
      fetchPath="/api/notifications/mine"
      readAllPath="/api/notifications/mine/read-all"
      buildCopy={buildNotificationCopy}
      description={t("notifications.applicantDesc")}
      emptyText={t("notifications.applicantEmpty")}
      fullPagePath="/applicant/notifications"
    />
  );
}
