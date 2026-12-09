import React, { useEffect, useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { apiFetch } from "../../services/api";
import AnimatedNotification, {
  useNotification,
} from "../../components/AnimatedNotification";
import { LoadingState } from "../../components/Feedback";
import "./CompaniesPage.css";

/* ── Inline SVG icons ── */
const SearchIcon = () => (
  <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
    <circle cx="11" cy="11" r="7" />
    <path d="M21 21l-4.35-4.35" strokeLinecap="round" />
  </svg>
);

const GlobeIcon = () => (
  <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
    <circle cx="12" cy="12" r="10" />
    <path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10A15.3 15.3 0 0 1 12 2z" />
  </svg>
);

const PlusIcon = () => (
  <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
    <path d="M12 5v14M5 12h14" strokeLinecap="round" />
  </svg>
);

const CloseIcon = () => (
  <svg width="9" height="9" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
    <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
  </svg>
);

const EmptyIcon = () => (
  <svg width="52" height="52" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.2" opacity="0.3">
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M9 3v18M15 3v18M3 9h18M3 15h18" />
  </svg>
);

/* KPI icon: buildings */
const BuildingIcon = () => (
  <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M9 21V9m6 12V9M3 9h18" />
  </svg>
);

/* KPI icon: check shield */
const ShieldCheckIcon = () => (
  <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
    <path d="M12 2L3 7v5c0 5 4 9 9 10 5-1 9-5 9-10V7L12 2z" />
    <path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/* KPI icon: clock */
const ClockIcon = () => (
  <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/* ── Avatar gradient pool ── */
const avatarColors = [
  "linear-gradient(135deg, #6366f1, #8b5cf6)",
  "linear-gradient(135deg, #2f75ff, #06b6d4)",
  "linear-gradient(135deg, #ec4899, #f43f5e)",
  "linear-gradient(135deg, #f59e0b, #f97316)",
  "linear-gradient(135deg, #10b981, #34d399)",
  "linear-gradient(135deg, #8b5cf6, #a855f7)",
];

function hashIndex(str: string, len: number): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h) % len;
}

/* ── Skeleton ── */
function SkeletonCards() {
  return (
    <div className="co-skeleton-list">
      {[0, 1, 2].map((i) => (
        <div key={i} className="co-skeleton-card">
          <div className="co-skeleton-row">
            <div className="co-skeleton co-skeleton-avatar" />
            <div style={{ flex: 1 }}>
              <div className="co-skeleton co-skeleton-title" />
              <div className="co-skeleton co-skeleton-text" />
            </div>
            <div className="co-skeleton co-skeleton-pill" />
          </div>
          <div className="co-skeleton-row" style={{ marginTop: 4 }}>
            <div className="co-skeleton co-skeleton-chip" />
            <div className="co-skeleton co-skeleton-chip" />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── Page component ── */
export default function CompaniesPage() {
  const { t } = useTranslation();
  const { notification, notify, hideNotification } = useNotification();
  const [companies, setCompanies] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [domainInput, setDomainInput] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");

  const loadCompanies = async () => {
    setLoading(true);
    try {
      const data = await apiFetch("/api/admin/companies");
      setCompanies(data.companies || []);
    } catch (error: any) {
      notify.error(error.message || t("adminCompanies.msgLoadFailed"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCompanies();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    if (!search.trim()) return companies;
    const q = search.toLowerCase();
    return companies.filter(
      (c) =>
        (c.name || "").toLowerCase().includes(q) ||
        (c.industry || "").toLowerCase().includes(q)
    );
  }, [companies, search]);

  const approvedCount = companies.filter((c) => c.is_approved).length;

  const addDomain = async (companyId: string) => {
    const domain = (domainInput[companyId] || "").trim();
    if (!domain) return;
    try {
      await apiFetch(`/api/admin/companies/${companyId}/domains`, {
        method: "POST",
        body: JSON.stringify({ domain }),
      });
      notify.success(t("adminCompanies.msgDomainAdded"), 2200);
      setDomainInput((prev) => ({ ...prev, [companyId]: "" }));
      loadCompanies();
    } catch (error: any) {
      notify.error(error.message || t("adminCompanies.msgAddFailed"));
    }
  };

  const removeDomain = async (companyId: string, domain: string) => {
    try {
      await apiFetch(
        `/api/admin/companies/${companyId}/domains/${encodeURIComponent(domain)}`,
        { method: "DELETE" }
      );
      notify.warning(t("adminCompanies.msgDomainRemoved"), 2200);
      loadCompanies();
    } catch (error: any) {
      notify.error(error.message || t("adminCompanies.msgRemoveFailed"));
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

      <section className="co-page page admin-companies-page">
        {/* Header */}
        <div className="co-header">
          <span className="co-header-eyebrow">Admin</span>
          <h1>{t("adminCompanies.pageTitle")}</h1>
          <p className="co-header-subtitle">{t("adminCompanies.pageSubtitle")}</p>
        </div>

        {/* KPI tiles */}
        <div className="co-kpi-row">
          <div className="co-kpi">
            <div className="co-kpi-top">
              <span className="co-kpi-icon"><BuildingIcon /></span>
            </div>
            <div className="co-kpi-value">{companies.length}</div>
            <div className="co-kpi-label">{t("adminCompanies.statsTotal")}</div>
          </div>
          <div className="co-kpi">
            <div className="co-kpi-top">
              <span className="co-kpi-icon"><ShieldCheckIcon /></span>
              <span className="co-kpi-badge co-kpi-badge--approved">{approvedCount}</span>
            </div>
            <div className="co-kpi-value">{approvedCount}</div>
            <div className="co-kpi-label">{t("adminCompanies.statsApproved")}</div>
          </div>
          <div className="co-kpi">
            <div className="co-kpi-top">
              <span className="co-kpi-icon"><ClockIcon /></span>
              <span className="co-kpi-badge co-kpi-badge--pending">
                {companies.length - approvedCount}
              </span>
            </div>
            <div className="co-kpi-value">{companies.length - approvedCount}</div>
            <div className="co-kpi-label">{t("adminCompanies.statsNotApproved")}</div>
          </div>
        </div>

        {/* Search */}
        <div className="co-search">
          <span className="co-search-icon"><SearchIcon /></span>
          <input
            className="co-search-input"
            type="text"
            placeholder={t("adminCompanies.searchPlaceholder")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {/* Loading */}
        {loading && (
          <>
            <LoadingState label={t("adminCompanies.loading")} compact />
            <SkeletonCards />
          </>
        )}

        {/* Empty */}
        {!loading && filtered.length === 0 && (
          <div className="co-empty">
            <EmptyIcon />
            <p>{search ? t("adminCompanies.emptySearch") : t("adminCompanies.emptyAll")}</p>
          </div>
        )}

        {/* Company cards */}
        {!loading && filtered.length > 0 && (
          <div className="co-list">
            {filtered.map((company) => {
              const initial = (company.name || "?")[0].toUpperCase();
              const bg = avatarColors[hashIndex(company.name || "", avatarColors.length)];

              return (
                <article key={company.id} className="co-card">
                  {/* Card head: identity + status pill */}
                  <div className="co-card-head">
                    <div className="co-identity">
                      <div className="co-avatar" style={{ background: bg }} aria-hidden="true">
                        {initial}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <h3 className="co-name">{company.name}</h3>
                        <div className="co-meta-row">
                          {company.industry && (
                            <span className="co-industry-tag">{company.industry}</span>
                          )}
                          {company.website && (
                            <a
                              href={
                                company.website.startsWith("http")
                                  ? company.website
                                  : `https://${company.website}`
                              }
                              target="_blank"
                              rel="noreferrer"
                              className="co-website-link"
                            >
                              <GlobeIcon />
                              {company.website.replace(/^https?:\/\//, "")}
                            </a>
                          )}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`co-status-pill ${company.is_approved ? "approved" : "not-approved"}`}
                    >
                      {company.is_approved
                        ? t("adminCompanies.statusApproved")
                        : t("adminCompanies.statusPending")}
                    </span>
                  </div>

                  {/* Domains */}
                  <div className="co-domains-section">
                    <span className="co-domains-label">
                      {t("adminCompanies.domainsLabel")}
                    </span>
                    <div className="co-domains">
                      {(company.domains || []).length === 0 && (
                        <span className="co-no-domains">
                          {t("adminCompanies.noDomains")}
                        </span>
                      )}
                      {(company.domains || []).map((domain: string) => (
                        <span key={domain} className="co-domain-chip">
                          {domain}
                          <button
                            type="button"
                            onClick={() => removeDomain(company.id, domain)}
                            className="co-domain-remove"
                            title={t("adminCompanies.removeDomain", { domain })}
                          >
                            <CloseIcon />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Add domain row */}
                  <div className="co-add-domain-row">
                    <input
                      className="co-domain-input"
                      value={domainInput[company.id] || ""}
                      onChange={(event) =>
                        setDomainInput((prev) => ({
                          ...prev,
                          [company.id]: event.target.value,
                        }))
                      }
                      placeholder={t("adminCompanies.addDomainPlaceholder")}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") addDomain(company.id);
                      }}
                    />
                    <button
                      className="co-add-btn"
                      type="button"
                      onClick={() => addDomain(company.id)}
                    >
                      <PlusIcon />
                      {t("adminCompanies.addDomainBtn")}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
