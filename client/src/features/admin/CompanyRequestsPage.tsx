import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { apiFetch } from "../../services/api";
import { SelectNative } from "@/components/ui/select-native";
import AnimatedNotification, {
  useNotification,
} from "../../components/AnimatedNotification";
import { LoadingState, TalentScoutLoader } from "../../components/Feedback";
import "./CompanyRequestsPage.css";

/* ── Icons ── */
const CheckIcon = () => (
  <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
    <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const XIcon = () => (
  <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
    <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const GlobeIcon = () => (
  <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
    <circle cx="12" cy="12" r="10" />
    <path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10A15.3 15.3 0 0 1 12 2z" />
  </svg>
);

const BriefcaseIcon = () => (
  <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
    <rect x="2" y="7" width="20" height="14" rx="2" />
    <path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
  </svg>
);

const EmptyIcon = () => (
  <svg width="52" height="52" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.2" opacity="0.3">
    <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
    <rect x="9" y="3" width="6" height="4" rx="1" />
    <path d="M9 12h6M9 16h4" strokeLinecap="round" />
  </svg>
);

const statusOptions = ["pending", "approved", "rejected"] as const;
type RequestStatus = (typeof statusOptions)[number];
type ModalAction = "approve" | "reject" | null;

export default function CompanyRequestsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { notification, notify, hideNotification } = useNotification();
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<RequestStatus>("pending");
  const [requests, setRequests] = useState<any[]>([]);

  const [modalAction, setModalAction] = useState<ModalAction>(null);
  const [modalRequestId, setModalRequestId] = useState<string>("");
  const [modalNotes, setModalNotes] = useState("");
  const [modalBusy, setModalBusy] = useState(false);

  const openModal = (action: ModalAction, requestId: string) => {
    setModalAction(action);
    setModalRequestId(requestId);
    setModalNotes("");
  };

  const closeModal = () => {
    setModalAction(null);
    setModalRequestId("");
    setModalNotes("");
    setModalBusy(false);
  };

  const loadRequests = async (activeStatus: RequestStatus) => {
    setLoading(true);
    try {
      const data = await apiFetch(`/api/admin/company-requests?status=${activeStatus}`);
      setRequests(data.requests || []);
    } catch (error: any) {
      notify.error(error.message || t("adminRequests.errorLoad"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRequests(status);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const confirmModal = async () => {
    if (!modalAction || !modalRequestId) return;
    setModalBusy(true);

    const endpoint =
      modalAction === "approve"
        ? `/api/admin/company-requests/${modalRequestId}/approve`
        : `/api/admin/company-requests/${modalRequestId}/reject`;

    try {
      await apiFetch(endpoint, {
        method: "POST",
        body: JSON.stringify({ reviewNotes: modalNotes }),
      });

      if (modalAction === "approve") {
        notify.success(t("adminRequests.successApprove"), 2500);
        setTimeout(() => navigate("/admin/companies"), 1500);
      } else {
        notify.warning(t("adminRequests.successReject"), 2500);
      }

      closeModal();
      loadRequests(status);
    } catch (error: any) {
      notify.error(
        error.message ||
          (modalAction === "approve" ? t("adminRequests.approve") : t("adminRequests.reject")) +
            " failed"
      );
      setModalBusy(false);
    }
  };

  return (
    <>
      <AnimatedNotification
        show={notification.show}
        type={notification.type}
        message={notification.message}
        onClose={hideNotification}
        duration={notification.duration}
      />

      {/* ── Review modal ── */}
      {modalAction && (
        <div className="cr-modal-overlay" onClick={closeModal}>
          <div className="cr-modal" onClick={(e) => e.stopPropagation()}>
            <div className="cr-modal-header">
              <span className={`cr-modal-icon ${modalAction}`}>
                {modalAction === "approve" ? <CheckIcon /> : <XIcon />}
              </span>
              <div>
                <h3 className="cr-modal-title">
                  {modalAction === "approve"
                    ? t("adminRequests.approveTitle")
                    : t("adminRequests.rejectTitle")}
                </h3>
                <p className="cr-modal-subtitle">
                  {modalAction === "approve"
                    ? t("adminRequests.approveNotes")
                    : t("adminRequests.rejectNotes")}
                </p>
              </div>
            </div>

            <div className="cr-modal-body">
              <textarea
                className="cr-modal-textarea"
                placeholder={
                  modalAction === "approve"
                    ? t("adminRequests.approvePlaceholder")
                    : t("adminRequests.rejectPlaceholder")
                }
                value={modalNotes}
                onChange={(e) => setModalNotes(e.target.value)}
                rows={4}
                autoFocus
              />
            </div>

            <div className="cr-modal-actions">
              <button
                type="button"
                className="cr-modal-btn cancel"
                onClick={closeModal}
                disabled={modalBusy}
              >
                {t("adminRequests.cancel")}
              </button>
              <button
                type="button"
                className={`cr-modal-btn confirm ${modalAction}`}
                onClick={confirmModal}
                disabled={modalBusy}
              >
                {modalBusy ? (
                  <>
                    <TalentScoutLoader
                      label={t("adminRequests.processingLabel")}
                      size="sm"
                      inline
                    />
                    <span>{t("adminRequests.processing")}</span>
                  </>
                ) : (
                  <>
                    {modalAction === "approve" ? <CheckIcon /> : <XIcon />}
                    {modalAction === "approve"
                      ? t("adminRequests.confirmApprove")
                      : t("adminRequests.confirmReject")}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Page body ── */}
      <section className="cr-page page">
        {/* Header */}
        <div className="cr-header">
          <div className="cr-header-copy">
            <span className="cr-header-eyebrow">Admin</span>
            <h1>{t("adminRequests.pageTitle")}</h1>
            <p className="cr-header-subtitle">{t("adminRequests.pageSubtitle")}</p>
          </div>

          <SelectNative
            value={status}
            onChange={(event) => setStatus(event.target.value as RequestStatus)}
            className="cr-filter-select"
          >
            {statusOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </SelectNative>
        </div>

        {/* Loading */}
        {loading && <LoadingState label={t("adminRequests.loading")} compact />}

        {/* Empty */}
        {!loading && requests.length === 0 && (
          <div className="cr-empty">
            <EmptyIcon />
            <p>{t("adminRequests.noRequests")}</p>
          </div>
        )}

        {/* Request cards */}
        {!loading && requests.length > 0 && (
          <div className="cr-list">
            {requests.map((request) => (
              <article key={request.id} className="cr-card" data-status={request.status}>
                {/* Card head */}
                <div className="cr-card-head">
                  <div>
                    <h3 className="cr-company-name">{request.company_name}</h3>
                    <p className="cr-requester">
                      {t("adminRequests.requester")}:{" "}
                      <strong>{request.requester_name}</strong>{" "}
                      ({request.requester_email})
                    </p>
                  </div>
                  <span className={`cr-status-pill ${request.status}`}>
                    {request.status}
                  </span>
                </div>

                {/* Meta row */}
                {(request.website || request.industry) && (
                  <div className="cr-meta-row">
                    {request.website && (
                      <div className="cr-meta-item">
                        <GlobeIcon />
                        <span className="cr-meta-label">{t("adminRequests.website")}:</span>
                        <a
                          href={
                            request.website.startsWith("http")
                              ? request.website
                              : `https://${request.website}`
                          }
                          target="_blank"
                          rel="noreferrer"
                          className="cr-meta-link"
                        >
                          {request.website.replace(/^https?:\/\//, "")}
                        </a>
                      </div>
                    )}
                    {request.industry && (
                      <div className="cr-meta-item">
                        <BriefcaseIcon />
                        <span className="cr-meta-label">{t("adminRequests.industry")}:</span>
                        <span className="cr-meta-value">{request.industry}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Domain chips */}
                {(request.requested_domains || []).length > 0 && (
                  <div className="cr-domains-wrap">
                    <span className="cr-domains-label">{t("adminRequests.domains")}</span>
                    <div className="cr-domains-chips">
                      {(request.requested_domains || []).map((d: string) => (
                        <span key={d} className="cr-domain-chip">{d}</span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Actions — only shown for pending */}
                {status === "pending" && (
                  <div className="cr-actions">
                    <button
                      className="cr-btn cr-btn--approve"
                      type="button"
                      onClick={() => openModal("approve", request.id)}
                    >
                      <CheckIcon />
                      {t("adminRequests.approve")}
                    </button>
                    <button
                      className="cr-btn cr-btn--reject"
                      type="button"
                      onClick={() => openModal("reject", request.id)}
                    >
                      <XIcon />
                      {t("adminRequests.reject")}
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
