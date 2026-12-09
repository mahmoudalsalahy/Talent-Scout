import { useState, useEffect, useCallback } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  resolveBookingToken,
  bookViaToken,
  getSlotIcsUrl,
  type TokenBookingInfo,
  type OpenSlot,
  type BookedSlot,
} from "../../../services/interview.service";

type PageStatus = "loading" | "error" | "expired" | "success" | "booked";

function groupSlotsByDay(slots: OpenSlot[]): Array<{ day: string; slots: OpenSlot[] }> {
  const map = new Map<string, OpenSlot[]>();
  for (const slot of slots) {
    const day = new Date(slot.startUtc).toLocaleDateString(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
    });
    const existing = map.get(day);
    if (existing) {
      existing.push(slot);
    } else {
      map.set(day, [slot]);
    }
  }
  return Array.from(map.entries()).map(([day, daySlots]) => ({ day, slots: daySlots }));
}

function formatSlotTime(utcString: string): string {
  return new Date(utcString).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function BookingPage() {
  const { token } = useParams<{ token: string }>();
  const { t } = useTranslation();

  const [status, setStatus] = useState<PageStatus>("loading");
  const [info, setInfo] = useState<TokenBookingInfo | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<OpenSlot | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookedSlot, setBookedSlot] = useState<BookedSlot | null>(null);

  const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const load = useCallback(async () => {
    if (!token) {
      setStatus("error");
      return;
    }
    setStatus("loading");
    try {
      const data = await resolveBookingToken(token);
      setInfo(data);
      setStatus("success");
    } catch (err: unknown) {
      const e = err as Error & { status?: number };
      if (e.status === 410 || e.status === 404) {
        setStatus("expired");
      } else {
        setStatus("error");
      }
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleConfirm() {
    if (!selectedSlot || !token) return;
    setConfirming(true);
    setBookingError(null);
    try {
      const result = await bookViaToken(token, selectedSlot.startUtc);
      setBookedSlot(result);
      setStatus("booked");
      setSelectedSlot(null);
    } catch (err: unknown) {
      const e = err as Error & { status?: number };
      if (e.status === 409) {
        setBookingError(t("schedule.book.slotTaken"));
        setSelectedSlot(null);
        // Refetch open slots
        if (token) {
          try {
            const fresh = await resolveBookingToken(token);
            setInfo(fresh);
          } catch {
            // ignore refetch error
          }
        }
      } else if (e.status === 410) {
        setStatus("expired");
      } else {
        setBookingError(t("schedule.errors.bookFailed"));
      }
    } finally {
      setConfirming(false);
    }
  }

  if (status === "loading") {
    return (
      <div className="bk-page" role="main">
        <div className="bk-card bk-skeleton" aria-busy="true" aria-label={t("common.loading")}>
          <div className="bk-skeleton-line bk-skeleton-line--title" />
          <div className="bk-skeleton-line" />
          <div className="bk-skeleton-line bk-skeleton-line--short" />
        </div>
      </div>
    );
  }

  if (status === "expired") {
    return (
      <div className="bk-page" role="main">
        <div className="bk-card bk-expired">
          <p>{t("schedule.book.linkExpired")}</p>
        </div>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="bk-page" role="main">
        <div className="bk-card bk-expired">
          <p>{t("schedule.errors.loadFailed")}</p>
          <button type="button" className="bk-btn" onClick={load}>
            {t("common.retry")}
          </button>
        </div>
      </div>
    );
  }

  if (status === "booked" && bookedSlot) {
    const bookedTime = new Date(bookedSlot.scheduledAt).toLocaleString(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    return (
      <div className="bk-page" role="main">
        <div className="bk-card bk-success">
          <div className="bk-header">
            <h1 className="bk-title">{t("schedule.book.success")}</h1>
            {info && (
              <p className="bk-subtitle">
                {info.submission.jobTitle} — {info.submission.firstName} {info.submission.lastName}
              </p>
            )}
          </div>
          <p className="bk-booked-time">{bookedTime}</p>
          <a
            className="bk-btn bk-btn--primary"
            href={getSlotIcsUrl(bookedSlot.id)}
            download
          >
            {t("schedule.addToCalendar")}
          </a>
        </div>
      </div>
    );
  }

  if (!info) return null;

  const grouped = groupSlotsByDay(info.openSlots);

  return (
    <div className="bk-page" role="main">
      <div className="bk-card">
        <div className="bk-header">
          <h1 className="bk-title">{t("schedule.book.title")}</h1>
          <p className="bk-subtitle">
            {info.submission.jobTitle} — {info.submission.firstName} {info.submission.lastName}
          </p>
          <p className="bk-tz-label">{t("schedule.book.yourTimezone", { tz: localTz })}</p>
        </div>

        {bookingError && (
          <div className="bk-error-banner" role="alert">
            {bookingError}
          </div>
        )}

        {grouped.length === 0 ? (
          <p className="bk-empty">{t("schedule.book.noSlots")}</p>
        ) : (
          <div className="bk-slot-groups">
            <p className="bk-pick-label">{t("schedule.book.pickSlot")}</p>
            {grouped.map(({ day, slots }) => (
              <div key={day} className="bk-slot-group">
                <h2 className="bk-slot-day">{day}</h2>
                <div className="bk-slot-chips" role="group" aria-label={day}>
                  {slots.map((slot) => (
                    <button
                      key={slot.startUtc}
                      type="button"
                      className={[
                        "bk-chip",
                        selectedSlot?.startUtc === slot.startUtc ? "bk-chip--selected" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      onClick={() => {
                        setSelectedSlot(slot);
                        setBookingError(null);
                      }}
                      aria-pressed={selectedSlot?.startUtc === slot.startUtc}
                    >
                      {formatSlotTime(slot.startUtc)}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {selectedSlot && (
        <div
          className="bk-confirm-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bk-confirm-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedSlot(null);
          }}
        >
          <div className="bk-confirm-dialog">
            <h2 id="bk-confirm-title" className="bk-confirm-title">
              {t("schedule.book.confirm")}
            </h2>
            <p className="bk-confirm-job">{info.submission.jobTitle}</p>
            <p className="bk-confirm-candidate">
              {info.submission.firstName} {info.submission.lastName}
            </p>
            <p className="bk-confirm-time">
              {new Date(selectedSlot.startUtc).toLocaleString(undefined, {
                weekday: "long",
                month: "long",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>

            {bookingError && (
              <div className="bk-error-banner" role="alert">
                {bookingError}
              </div>
            )}

            <div className="bk-confirm-actions">
              <button
                type="button"
                className="bk-btn bk-btn--ghost"
                onClick={() => setSelectedSlot(null)}
                disabled={confirming}
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                className="bk-btn bk-btn--primary"
                onClick={handleConfirm}
                disabled={confirming}
              >
                {confirming ? t("common.loading") : t("schedule.book.confirm")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
