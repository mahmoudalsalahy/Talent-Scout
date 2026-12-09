import type { ReactNode } from "react";

type FeedbackTone = "error" | "warning" | "success" | "info";

type TalentScoutLoaderProps = {
  label?: string;
  size?: "sm" | "md" | "lg";
  inline?: boolean;
};

type LoadingStateProps = {
  label?: string;
  className?: string;
  compact?: boolean;
};

type FeedbackNoticeProps = {
  tone?: FeedbackTone;
  title?: string;
  children: ReactNode;
  className?: string;
  action?: ReactNode;
};

const NOTICE_TITLES: Record<FeedbackTone, string> = {
  error: "Needs attention",
  warning: "Check this",
  success: "Done",
  info: "Notice",
};

function NoticeIcon({ tone }: { tone: FeedbackTone }) {
  if (tone === "success") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 12.5 9.5 17 19 7" />
      </svg>
    );
  }

  if (tone === "error") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 8v5" />
        <path d="M12 17h.01" />
        <path d="M4.7 19h14.6L12 5 4.7 19Z" />
      </svg>
    );
  }

  if (tone === "warning") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 8v5" />
        <path d="M12 17h.01" />
        <path d="M4.7 19h14.6L12 5 4.7 19Z" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 10.5v5" />
      <path d="M12 7h.01" />
      <circle cx="12" cy="12" r="8.5" />
    </svg>
  );
}

export function TalentScoutLoader({
  label = "Loading",
  size = "md",
  inline = false,
}: TalentScoutLoaderProps) {
  return (
    <span
      className={`ts-brand-loader ts-brand-loader--${size}${inline ? " ts-brand-loader--inline" : ""}`}
      role={inline ? undefined : "status"}
      aria-live={inline ? undefined : "polite"}
      aria-label={label}
    >
      <span className="ts-brand-loader-mark" aria-hidden="true">
        <img src="/brand-logo.png" alt="" />
      </span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function LoadingState({
  label = "Loading...",
  className = "",
  compact = false,
}: LoadingStateProps) {
  return (
    <div
      className={`ts-loading-state${compact ? " ts-loading-state--compact" : ""}${className ? ` ${className}` : ""}`}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <TalentScoutLoader label={label} inline />
      <span>{label}</span>
    </div>
  );
}

export function FeedbackNotice({
  tone = "info",
  title,
  children,
  className = "",
  action,
}: FeedbackNoticeProps) {
  const liveRole = tone === "error" || tone === "warning" ? "alert" : "status";

  return (
    <div
      className={`ts-feedback-notice ts-feedback-notice--${tone}${className ? ` ${className}` : ""}`}
      role={liveRole}
      aria-live={tone === "error" || tone === "warning" ? "assertive" : "polite"}
    >
      <span className="ts-feedback-notice-icon">
        <NoticeIcon tone={tone} />
      </span>
      <div className="ts-feedback-notice-copy">
        <strong>{title || NOTICE_TITLES[tone]}</strong>
        <div>{children}</div>
      </div>
      {action && <div className="ts-feedback-notice-action">{action}</div>}
    </div>
  );
}
