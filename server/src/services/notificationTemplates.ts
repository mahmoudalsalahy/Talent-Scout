/**
 * Pure builder that turns a notification event + payload into an email
 * subject/body. Kept side-effect free so it is easy to unit test.
 */

export type NotificationTemplateParams = {
  recipientName?: string | null;
  payload?: Record<string, unknown> | null;
};

export type NotificationEmail = { subject: string; body: string };

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function greeting(name?: string | null): string {
  const clean = str(name);
  return clean ? `Hi ${clean},` : "Hello,";
}

function jobLine(payload?: Record<string, unknown> | null): string {
  const title = str(payload?.jobTitle);
  return title ? ` for the ${title} role` : "";
}

/**
 * Build the subject + plain-text body for a notification event. Unknown event
 * types fall back to a generic, still-useful update message.
 */
export function buildNotificationEmail(
  eventType: string,
  params: NotificationTemplateParams = {}
): NotificationEmail {
  const { recipientName, payload } = params;
  const hi = greeting(recipientName);
  const job = jobLine(payload);
  const newStatus = str(payload?.newStatus);
  const dueAt = str(payload?.dueAt);
  const scheduledAt = str(payload?.scheduledAt);
  const signature = "\n\n— The Talent Scout team";

  switch (eventType) {
    case "application_received":
      return {
        subject: `We received your application${job}`,
        body: `${hi}\n\nThanks for applying${job}. Your application has been received and is now under review. We'll keep you posted on the next steps.${signature}`,
      };
    case "status_changed":
      return {
        subject: `Update on your application${job}`,
        body: `${hi}\n\nThere's an update on your application${job}.${
          newStatus ? ` Your current stage is now: ${newStatus}.` : ""
        } Sign in to Talent Scout to see the details.${signature}`,
      };
    case "assessment_invited":
      return {
        subject: `You're invited to an assessment${job}`,
        body: `${hi}\n\nYou've been invited to complete an assessment${job}.${
          dueAt ? ` Please submit it by ${dueAt}.` : ""
        } Sign in to Talent Scout to begin.${signature}`,
      };
    case "assessment_completed":
      return {
        subject: `Your assessment was submitted${job}`,
        body: `${hi}\n\nWe've received your assessment submission${job}. Our team will review your results and follow up with the next steps.${signature}`,
      };
    case "interview_scheduled":
      return {
        subject: `Your interview is scheduled${job}`,
        body: `${hi}\n\nYour interview${job} has been scheduled.${
          scheduledAt ? ` It's set for ${scheduledAt}.` : ""
        } Sign in to Talent Scout for the full details.${signature}`,
      };
    case "interview_reminder":
      return {
        subject: `Reminder: upcoming interview${job}`,
        body: `${hi}\n\nThis is a reminder about your upcoming interview${job}.${
          scheduledAt ? ` It's scheduled for ${scheduledAt}.` : ""
        }${signature}`,
      };
    case "offer_extended":
      return {
        subject: `You've received an offer${job}`,
        body: `${hi}\n\nGreat news — we'd like to extend you an offer${job}. Sign in to Talent Scout to review the details.${signature}`,
      };
    case "offer_accepted":
      return {
        subject: `Offer accepted${job}`,
        body: `${hi}\n\nThank you for accepting the offer${job}. We're excited to have you on board and will be in touch with onboarding details.${signature}`,
      };
    case "offer_declined":
      return {
        subject: `Offer update${job}`,
        body: `${hi}\n\nWe've recorded your decision regarding the offer${job}. Thank you for your time, and we wish you the best.${signature}`,
      };
    case "rejected":
      return {
        subject: `Update on your application${job}`,
        body: `${hi}\n\nThank you for your interest${job}. After careful review, we won't be moving forward at this time. We genuinely appreciate the effort you put in and encourage you to apply for future roles.${signature}`,
      };
    default:
      return {
        subject: `Update from Talent Scout${job}`,
        body: `${hi}\n\nThere's a new update on your application${job}. Sign in to Talent Scout to see the details.${signature}`,
      };
  }
}
