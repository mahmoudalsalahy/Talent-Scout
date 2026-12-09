import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { apiFetch } from "../services/api";

// Shared notification bell used by applicants, recruiters, and admins. Each role
// passes its own data source (endpoints) and copy builder; the popover, polling,
// and the "open → mark read → badge resets" behaviour are identical everywhere.
// Reuses the existing .mts-notification-* styles — no new styling.

export type NotificationItem = {
  id: string;
  submissionId?: string;
  eventType: string;
  createdAt: string;
  sentAt?: string | null;
  readAt?: string | null;
  payload?: Record<string, unknown> | null;
  jobTitle?: string | null;
  currentStatus?: string | null;
  jobPostId?: string | null;
};

export type NotificationCopy = {
  tone: "info" | "accent" | "success" | "warning";
  title: string;
  message: string;
  actionLabel: string;
  actionTo: string;
};

type NotificationsBellProps = {
  /** GET endpoint returning { notifications, unreadCount }. */
  fetchPath: string;
  /** POST endpoint that marks everything read; called when the bell opens. */
  readAllPath: string;
  /** Maps a raw notification to its display copy. Receives the t function. */
  buildCopy: (item: NotificationItem, t: TFunction) => NotificationCopy;
  /** Sub-title under the popover heading. */
  description: string;
  /** Shown when there are no notifications. */
  emptyText?: string;
  /** Client-side route for the full notifications page (e.g. "/hr/notifications"). */
  fullPagePath: string;
};

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6 9a6 6 0 1 1 12 0c0 4 1.5 5.5 2 6H4c.5-.5 2-2 2-6Z" />
      <path d="M10 19a2 2 0 0 0 4 0" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6 6 18 18" />
      <path d="M18 6 6 18" />
    </svg>
  );
}

function RefreshIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M21 12a9 9 0 0 1-15.36 6.36L3 16" />
      <path d="M3 12A9 9 0 0 1 18.36 5.64L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M3 21v-5h5" />
    </svg>
  );
}

// Per-tone icons — 13×13, stroke only, aria-hidden
function InfoIcon() {
  return (
    <svg viewBox="0 0 13 13" fill="none" aria-hidden="true">
      <circle cx="6.5" cy="6.5" r="5.5" />
      <path d="M6.5 5.5v4" strokeLinecap="round" />
      <circle cx="6.5" cy="3.5" r="0.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

function AccentIcon() {
  return (
    <svg viewBox="0 0 13 13" fill="none" aria-hidden="true">
      <path d="M6.5 1.5 8 5.5h4l-3.2 2.3 1.2 4-3.5-2.5L3 11.8l1.2-4L1 5.5h4z" strokeLinejoin="round" />
    </svg>
  );
}

function SuccessIcon() {
  return (
    <svg viewBox="0 0 13 13" fill="none" aria-hidden="true">
      <circle cx="6.5" cy="6.5" r="5.5" />
      <path d="M4 6.5l2 2 3-3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function WarningIcon() {
  return (
    <svg viewBox="0 0 13 13" fill="none" aria-hidden="true">
      <path d="M6.5 1.5 12 11H1z" strokeLinejoin="round" />
      <path d="M6.5 5.5v3" strokeLinecap="round" />
      <circle cx="6.5" cy="10" r="0.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

function ToneIcon({ tone }: { tone: NotificationCopy["tone"] }) {
  if (tone === "success") return <SuccessIcon />;
  if (tone === "warning") return <WarningIcon />;
  if (tone === "accent") return <AccentIcon />;
  return <InfoIcon />;
}

export function formatStatusLabel(value: unknown) {
  const text = String(value || "").trim();
  if (!text) return "Update";
  return text
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

export function formatNotificationTime(value?: string | null, locale = "en-US") {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(locale, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function readString(payload: NotificationItem["payload"], key: string) {
  const value = payload && typeof payload === "object" ? payload[key] : undefined;
  return typeof value === "string" && value.trim() ? value.trim() : "";
}

export default function NotificationsBell({
  fetchPath,
  readAllPath,
  buildCopy,
  description,
  emptyText,
  fullPagePath,
}: NotificationsBellProps) {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const shellRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const resolvedEmptyText = emptyText ?? t("notifications.emptyDefault");
  const locale = i18n.language === "ar" ? "ar-EG" : "en-US";

  const loadNotifications = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await apiFetch(`${fetchPath}${fetchPath.includes("?") ? "&" : "?"}limit=25`);
      const list = Array.isArray(data?.notifications) ? data.notifications : [];
      setNotifications(list);
      // Prefer the server's unread count; fall back to client-side read_at scan.
      const unread =
        typeof data?.unreadCount === "number"
          ? data.unreadCount
          : list.filter((n: NotificationItem) => !n.readAt).length;
      setUnreadCount(unread);
      setError("");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load notifications.";
      setError(msg);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  // Opening the bell marks everything read so the badge clears — same across all
  // roles. Optimistic: badge resets and all card unread indicators clear instantly
  // without waiting for the server or a re-fetch.
  const openAndMarkRead = async () => {
    await loadNotifications(true);
    if (unreadCount > 0) {
      // Stamp readAt on every unread item in local state immediately so the
      // unread dot on each card disappears the moment the popover opens.
      setNotifications((prev) =>
        prev.map((n) => (n.readAt ? n : { ...n, readAt: new Date().toISOString() }))
      );
      setUnreadCount(0);
      try {
        await apiFetch(readAllPath, { method: "POST", body: JSON.stringify({}) });
      } catch {
        /* best-effort; the badge will re-sync on the next poll */
      }
    }
  };

  useEffect(() => {
    loadNotifications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchPath]);

  useEffect(() => {
    const onWindowFocus = () => void loadNotifications(true);
    const onRefresh = () => void loadNotifications(true);
    const interval = window.setInterval(() => void loadNotifications(true), 60000);

    window.addEventListener("focus", onWindowFocus);
    window.addEventListener("mts:notifications-refresh", onRefresh as EventListener);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onWindowFocus);
      window.removeEventListener("mts:notifications-refresh", onRefresh as EventListener);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchPath]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!shellRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const items = useMemo(
    () => notifications.map((item) => ({ ...item, ...buildCopy(item, t) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [notifications, buildCopy, t]
  );

  return (
    <div className="mts-notification-shell" ref={shellRef}>
      <button
        type="button"
        className="mts-notification-trigger"
        aria-label={t("notifications.title")}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          const nextOpen = !open;
          setOpen(nextOpen);
          if (nextOpen) void openAndMarkRead();
        }}
      >
        <BellIcon />
        {unreadCount > 0 && (
          <span className="mts-notification-count">{unreadCount > 9 ? "9+" : unreadCount}</span>
        )}
      </button>

      {open && (
        <div className="mts-notification-popover" role="dialog" aria-label={t("notifications.title")}>
          <div className="mts-notification-popover-head">
            <div>
              <strong>{t("notifications.title")}</strong>
              <p>{description}</p>
            </div>
            <div className="mts-notification-popover-actions">
              <button
                type="button"
                className="mts-notification-iconbtn"
                aria-label={t("notifications.refresh")}
                onClick={() => void loadNotifications()}
              >
                <RefreshIcon />
              </button>
              <button
                type="button"
                className="mts-notification-iconbtn"
                aria-label={t("notifications.close")}
                onClick={() => setOpen(false)}
              >
                <CloseIcon />
              </button>
            </div>
          </div>

          {loading ? (
            <div className="mts-notification-state">{t("notifications.loadingMsg")}</div>
          ) : error ? (
            <div className="mts-notification-state mts-notification-state--error">{error}</div>
          ) : items.length === 0 ? (
            <div className="mts-notification-state">{resolvedEmptyText}</div>
          ) : (
            <div className="mts-notification-list">
              {items.map((item) => (
                <article
                  key={item.id}
                  className={`mts-notification-card mts-notification-card--${item.tone}${!item.readAt ? " mts-notification-card--unread" : ""}`}
                >
                  <div className="mts-notification-card-rail" />
                  <div className="mts-notification-card-inner">
                    <div className="mts-notification-card-icon">
                      <ToneIcon tone={item.tone} />
                    </div>
                    <div className="mts-notification-card-body">
                      <div className="mts-notification-card-top">
                        <h3>{item.title}</h3>
                        <time dateTime={item.sentAt || item.createdAt}>
                          {formatNotificationTime(item.sentAt || item.createdAt, locale)}
                        </time>
                      </div>
                      <p>{item.message}</p>
                      <div className="mts-notification-card-footer">
                        {item.jobTitle && (
                          <span className="mts-notification-job">{item.jobTitle}</span>
                        )}
                        <button
                          type="button"
                          className="mts-notification-action"
                          onClick={() => {
                            setOpen(false);
                            navigate(item.actionTo);
                          }}
                        >
                          {item.actionLabel}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          <div className="mts-notification-popover-footer">
            <button
              type="button"
              className="mts-notification-viewall"
              onClick={() => {
                setOpen(false);
                navigate(fullPagePath);
              }}
            >
              {t("notifications.viewAll")}
              <svg viewBox="0 0 12 12" aria-hidden="true">
                <path d="M2 6h8M6 2l4 4-4 4" />
              </svg>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
