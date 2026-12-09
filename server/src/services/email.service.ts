import nodemailer, { Transporter } from "nodemailer";
import { config } from "../config/env";

export type EmailResult =
  | { delivered: true; skipped?: false }
  | { delivered: false; skipped: true; reason: string }
  | { delivered: false; skipped?: false; error: string };

/**
 * Email delivery is enabled only when an SMTP host is configured. Otherwise the
 * service runs in "disabled" mode: callers (notifications) still record the
 * event in the DB, marked as skipped, so local dev works without an SMTP server.
 */
export function isEmailEnabled(): boolean {
  return Boolean(config.smtpHost);
}

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtpHost,
      port: config.smtpPort,
      secure: config.smtpSecure,
      auth:
        config.smtpUser || config.smtpPass
          ? { user: config.smtpUser, pass: config.smtpPass }
          : undefined,
    });
  }
  return transporter;
}

/**
 * Send a transactional email. Never throws — returns a structured result so the
 * caller can record delivery status without the request failing on SMTP errors.
 */
export async function sendEmail(
  to: string,
  subject: string,
  body: string,
  options: { html?: string } = {}
): Promise<EmailResult> {
  if (!to || !to.trim()) {
    return { delivered: false, skipped: true, reason: "missing_recipient" };
  }
  if (!isEmailEnabled()) {
    return { delivered: false, skipped: true, reason: "email_disabled" };
  }

  try {
    await getTransporter().sendMail({
      from: config.emailFrom,
      to,
      subject,
      text: body,
      ...(options.html ? { html: options.html } : {}),
    });
    return { delivered: true };
  } catch (err: any) {
    const error = err?.message || String(err) || "smtp_send_failed";
    console.error("sendEmail error:", error);
    return { delivered: false, error };
  }
}
