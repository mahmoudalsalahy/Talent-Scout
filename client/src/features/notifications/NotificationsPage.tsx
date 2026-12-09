import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { UserRole } from "@talentscout/shared";

import { apiFetch } from "../../services/api";
import { authStorage } from "../../config/authStorage";
import { normalizeRole } from "../../config/roles";
import { buildStaffCopy } from "../../components/StaffNotifications";
import { buildNotificationCopy } from "../../components/ApplicantNotifications";
import {
  formatNotificationTime,
  type NotificationItem,
  type NotificationCopy,
} from "../../components/NotificationsBell";

// ── Types ──────────────────────────────────────────────────────────────────────

interface NotificationPageItem extends NotificationItem, NotificationCopy {}

type FilterMode = "all" | "unread";

// ── Skeleton ───────────────────────────────────────────────────────────────────

function NotificationSkeleton() {
  return (
    <div className="notif-page-skeleton-card" aria-hidden="true">
      <div className="notif-page-skeleton-rail" />
      <div className="notif-page-skeleton-inner">
        <div className="notif-page-skeleton-icon" />
        <div className="notif-page-skeleton-body">
          <div className="notif-page-skeleton-line notif-page-skeleton-line--title" />
          <div className="notif-page-skeleton-line notif-page-skeleton-line--msg" />
          <div className="notif-page-skeleton-line notif-page-skeleton-line--short" />
        </div>
      </div>
    </div>
  );
}

// ── Per-tone icons (13×13, stroke only) ────────────────────────────────────────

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

// ── Main component ─────────────────────────────────────────────────────────────

const PAGE_SIZE = 20;

export default function NotificationsPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();

  // Resolve role
  const user = authStorage.getUser();
  const role = normalizeRole(user?.role);
  const isApplicant = role === UserRole.Applicant;

  const fetchPath = isApplicant ? "/api/notifications/mine" : "/api/notifications/inbox";
  const readAllPath = isApplicant
    ? "/api/notifications/mine/read-all"
    : "/api/notifications/inbox/read-all";

  const locale = i18n.language === "ar" ? "ar-EG" : "en-US";

  // Data state
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [total, setTotal] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<FilterMode>("all");

  const loadNotifications = useCallback(
    async (pageOffset: number, append: boolean) => {
      if (!append) setLoading(true);
      else setLoadingMore(true);
      try {
        const data = await apiFetch(
          `${fetchPath}?limit=${PAGE_SIZE}&offset=${pageOffset}`
        );
        const list: NotificationItem[] = Array.isArray(data?.notifications)
          ? data.notifications
          : [];
        const serverTotal = typeof data?.total === "number" ? data.total : list.length;
        const serverUnread =
          typeof data?.unreadCount === "number"
            ? data.unreadCount
            : list.filter((n) => !n.readAt).length;

        setNotifications((prev) => (append ? [...prev, ...list] : list));
        setTotal(serverTotal);
        setUnreadCount(serverUnread);
        setOffset(pageOffset + list.length);
        setError("");
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Failed to load notifications.";
        setError(msg);
      } finally {
        if (!append) setLoading(false);
        else setLoadingMore(false);
      }
    },
    [fetchPath]
  );

  useEffect(() => {
    setOffset(0);
    setNotifications([]);
    loadNotifications(0, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchPath]);

  const handleMarkAllRead = async () => {
    setUnreadCount(0);
    setNotifications((prev) =>
      prev.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() }))
    );
    try {
      await apiFetch(readAllPath, { method: "POST", body: JSON.stringify({}) });
    } catch {
      /* best-effort */
    }
  };

  // Build copy for each item using the role-appropriate copy builder
  const buildCopy = isApplicant ? buildNotificationCopy : buildStaffCopy;

  const allItems: NotificationPageItem[] = useMemo(
    () => notifications.map((item) => ({ ...item, ...buildCopy(item, t) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [notifications, buildCopy, t]
  );

  const filteredItems = useMemo(() => {
    if (filter === "unread") return allItems.filter((item) => !item.readAt);
    return allItems;
  }, [allItems, filter]);

  const hasMore = notifications.length < total;

  // Role eyebrow label
  let eyebrow = t("workspace.recruiterEyebrow");
  if (role === UserRole.Applicant) eyebrow = t("workspace.candidateEyebrow");
  else if (role === UserRole.Admin) eyebrow = t("workspace.adminEyebrow");

  return (
    <div className="notif-page">
      {/* Hero header */}
      <div className="rec-jobs-hero">
        <div className="rec-jobs-hero-copy">
          <p className="rec-jobs-eyebrow">{eyebrow}</p>
          <h1 className="rec-jobs-title">{t("notifications.pageTitle")}</h1>
          <p className="rec-jobs-subtitle">{t("notifications.pageDesc")}</p>
        </div>
        {unreadCount > 0 && (
          <div className="rec-jobs-hero-actions">
            <button
              type="button"
              className="rec-jobs-btn rec-jobs-btn--ghost"
              onClick={handleMarkAllRead}
            >
              {t("notifications.markAllRead")}
            </button>
          </div>
        )}
      </div>

      {/* Filter pills */}
      <div className="notif-page-filters" role="group" aria-label={t("common.filter")}>
        <button
          type="button"
          className={`rec-jobs-chip${filter === "all" ? " rec-jobs-chip--active" : ""}`}
          onClick={() => setFilter("all")}
        >
          {t("notifications.filterAll")}
        </button>
        <button
          type="button"
          className={`rec-jobs-chip${filter === "unread" ? " rec-jobs-chip--active" : ""}`}
          onClick={() => setFilter("unread")}
        >
          {t("notifications.filterUnread")}
          {unreadCount > 0 && (
            <span className="notif-page-unread-count">{unreadCount}</span>
          )}
        </button>
      </div>

      {/* Content states */}
      {loading ? (
        <div className="notif-page-list" aria-busy="true">
          <NotificationSkeleton />
          <NotificationSkeleton />
          <NotificationSkeleton />
        </div>
      ) : error ? (
        <div className="notif-page-state notif-page-state--error">
          <p>{error}</p>
          <button
            type="button"
            className="rec-jobs-btn"
            onClick={() => loadNotifications(0, false)}
          >
            {t("common.retry")}
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="notif-page-state">
          <p>
            {filter === "unread"
              ? t("notifications.emptyUnread")
              : isApplicant
                ? t("notifications.applicantEmpty")
                : t("notifications.staffEmpty")}
          </p>
        </div>
      ) : (
        <>
          <div className="notif-page-list">
            {filteredItems.map((item) => (
              <article
                key={item.id}
                className={`mts-notification-card mts-notification-card--${item.tone}${!item.readAt ? " notif-page-card--unread" : ""}`}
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
                        onClick={() => navigate(item.actionTo)}
                      >
                        {item.actionLabel}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {/* Load more / end-of-list indicator */}
          {filter === "all" && (
            <div className="notif-page-load-more">
              {hasMore ? (
                <button
                  type="button"
                  className="rec-jobs-btn"
                  disabled={loadingMore}
                  onClick={() => loadNotifications(offset, true)}
                >
                  {loadingMore ? t("notifications.loadingMore") : t("notifications.loadMore")}
                </button>
              ) : notifications.length > 0 ? (
                <span className="notif-page-no-more">{t("notifications.noMore")}</span>
              ) : null}
            </div>
          )}
        </>
      )}
    </div>
  );
}
