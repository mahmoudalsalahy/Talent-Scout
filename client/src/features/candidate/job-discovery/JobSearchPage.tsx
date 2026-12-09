import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useJobs } from "../../../context/JobsContext";
import AnimatedNotification, { useNotification } from "../../../components/AnimatedNotification";
import { FeedbackNotice, LoadingState, TalentScoutLoader } from "../../../components/Feedback";

const SALARY_MIN_K = 0;
const SALARY_MAX_K = 500;

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

function LocationIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

function BriefcaseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 8h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z" />
      <path d="M9 8V6a3 3 0 0 1 3-3h0a3 3 0 0 1 3 3v2" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function LayersIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <polygon points="12 2 22 8 12 14 2 8 12 2" />
      <polyline points="2 16 12 22 22 16" />
    </svg>
  );
}

function SparkIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2 13.9 8.1 20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.9L12 2Z" />
    </svg>
  );
}

function FilterIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M22 3H2l8 9.5V19l4 2v-8.5L22 3Z" />
    </svg>
  );
}

function isRecentlyCreated(createdAt?: string) {
  if (!createdAt) return false;
  const created = new Date(createdAt);
  if (Number.isNaN(created.getTime())) return false;
  const diffDays = (Date.now() - created.getTime()) / (1000 * 60 * 60 * 24);
  return diffDays <= 7;
}

function parseSalary(value: unknown) {
  if (value === null || value === undefined || value === "") return 0;
  const raw = String(value).trim();
  if (!raw) return 0;
  const numeric = Number(raw.replace(/,/g, ""));
  if (Number.isFinite(numeric)) return numeric;
  const compact = Number(raw.toLowerCase().replace(/k/g, "").replace(/,/g, ""));
  return Number.isFinite(compact) ? compact * 1000 : 0;
}

function formatSalaryRange(job: any, fallback: string) {
  const hasMin = job.salaryMin !== null && job.salaryMin !== undefined && String(job.salaryMin).trim() !== "";
  const hasMax = job.salaryMax !== null && job.salaryMax !== undefined && String(job.salaryMax).trim() !== "";
  if (!hasMin || !hasMax) return fallback;
  const min = Number(job.salaryMin);
  const max = Number(job.salaryMax);
  if (Number.isFinite(min) && Number.isFinite(max) && min >= 0 && max >= 0) {
    return `EGP ${min.toLocaleString()} - EGP ${max.toLocaleString()}`;
  }
  return fallback;
}

function getJobSkills(job: any) {
  if (!Array.isArray(job?.skills)) return [];
  return job.skills
    .filter((skill: unknown) => typeof skill === "string" && skill.trim().length > 0)
    .slice(0, 6);
}

export default function JobSearchPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const { publicJobs: contextJobs, publicLoading, publicError, refreshPublicJobs } = useJobs();
  const { notification, notify, hideNotification } = useNotification();
  const [retrying, setRetrying] = useState(false);
  const lastErrorRef = useRef<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [locationQuery, setLocationQuery] = useState("");
  const [filters, setFilters] = useState({
    jobType: { fullTime: false, partTime: false, contract: false, internship: false, freelance: false },
    location: { remote: false, hybrid: false, onsite: false },
    experience: {} as Record<string, boolean>,
    industry: {} as Record<string, boolean>,
    salaryMin: SALARY_MIN_K,
    salaryMax: SALARY_MAX_K,
  });

  const JOB_TYPE_OPTIONS = [
    { key: "fullTime", label: t("jobSearch.typeFullTime") },
    { key: "partTime", label: t("jobSearch.typePartTime") },
    { key: "contract", label: t("jobSearch.typeContract") },
    { key: "internship", label: t("jobSearch.typeInternship") },
    { key: "freelance", label: t("jobSearch.typeFreelance") },
  ];

  const LOCATION_OPTIONS = [
    { key: "remote", label: t("jobSearch.workRemote") },
    { key: "hybrid", label: t("jobSearch.workHybrid") },
    { key: "onsite", label: t("jobSearch.workOnsite") },
  ];

  const EXPERIENCE_OPTIONS = [
    t("jobSearch.levelEntry"),
    t("jobSearch.levelMidSenior"),
    t("jobSearch.levelSenior"),
    t("jobSearch.levelDirector"),
    t("jobSearch.levelExecutive"),
  ];

  useEffect(() => {
    refreshPublicJobs().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (publicError && contextJobs.length > 0 && publicError !== lastErrorRef.current) {
      lastErrorRef.current = publicError;
      notify.warning(t("jobSearch.refreshError"), 4000);
    }
    if (!publicError) {
      lastErrorRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publicError, contextJobs.length, t]);

  const allJobs = useMemo(() => {
    return contextJobs
      .filter((job: any) => job.status === "active")
      .map((job: any) => ({
        ...job,
        isNew: isRecentlyCreated(job.createdAt),
      }));
  }, [contextJobs]);

  const counts = useMemo(() => {
    const typeCounts: Record<string, number> = {
      fullTime: 0, partTime: 0, contract: 0, internship: 0, freelance: 0,
    };
    const locCounts: Record<string, number> = { remote: 0, hybrid: 0, onsite: 0 };
    const experienceCounts: Record<string, number> = {};
    const industryCounts: Record<string, number> = {};

    allJobs.forEach((job: any) => {
      const type = job.type?.toLowerCase() || "";
      if (type.includes("full-time") || type.includes("full time")) typeCounts.fullTime += 1;
      else if (type.includes("part-time") || type.includes("part time")) typeCounts.partTime += 1;
      else if (type.includes("contract")) typeCounts.contract += 1;
      else if (type.includes("internship")) typeCounts.internship += 1;
      else if (type.includes("freelance")) typeCounts.freelance += 1;

      const loc = job.location?.toLowerCase() || "";
      if (loc.includes("remote")) locCounts.remote += 1;
      if (loc.includes("hybrid")) locCounts.hybrid += 1;
      if (loc.includes("onsite") || loc.includes("on-site")) locCounts.onsite += 1;

      const level = (job.level || "").trim();
      if (level) experienceCounts[level] = (experienceCounts[level] || 0) + 1;

      const industry = (job.industry || "").trim();
      if (industry) industryCounts[industry] = (industryCounts[industry] || 0) + 1;
    });

    return { type: typeCounts, location: locCounts, experience: experienceCounts, industry: industryCounts };
  }, [allJobs]);

  const industryOptions = useMemo(() => {
    return Object.keys(counts.industry).sort((a, b) => a.localeCompare(b));
  }, [counts.industry]);

  const filteredJobs = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    const normalizedLocation = locationQuery.trim().toLowerCase();

    return allJobs.filter((job: any) => {
      if (normalizedQuery) {
        const haystack = [job.title, job.company, job.description, job.level, job.industry]
          .filter(Boolean).join(" ").toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }

      if (normalizedLocation && !(job.location ?? "").toLowerCase().includes(normalizedLocation)) {
        return false;
      }

      const selectedTypes = Object.entries(filters.jobType).filter(([, v]) => v).map(([k]) => k);
      if (selectedTypes.length > 0) {
        const typeMap: Record<string, string> = {
          fullTime: "Full-time", partTime: "Part-time", contract: "Contract",
          internship: "Internship", freelance: "Freelance",
        };
        const jobType = (job.type || "").trim().toLowerCase();
        const matchesType = selectedTypes.some((typeKey) => {
          const target = typeMap[typeKey].toLowerCase();
          return jobType === target || (typeKey === "fullTime" && jobType === "full time");
        });
        if (!matchesType) return false;
      }

      const selectedLocations = Object.entries(filters.location).filter(([, v]) => v).map(([k]) => k);
      if (selectedLocations.length > 0) {
        const jobLoc = job.location?.toLowerCase() || "";
        if (!selectedLocations.some((loc) => jobLoc.includes(loc))) return false;
      }

      const selectedExperience = Object.entries(filters.experience).filter(([, v]) => v).map(([k]) => k.toLowerCase());
      if (selectedExperience.length > 0) {
        const jobLevel = (job.level || "").trim().toLowerCase();
        if (!selectedExperience.includes(jobLevel)) return false;
      }

      const selectedIndustries = Object.entries(filters.industry).filter(([, v]) => v).map(([k]) => k.toLowerCase());
      if (selectedIndustries.length > 0) {
        const jobIndustry = (job.industry || "").trim().toLowerCase();
        if (!selectedIndustries.includes(jobIndustry)) return false;
      }

      const selectedMinSalary = filters.salaryMin * 1000;
      const selectedMaxSalary = filters.salaryMax * 1000;
      const maxUncapped = filters.salaryMax >= SALARY_MAX_K;
      const jobMin = parseSalary(job.salaryMin);
      const jobMax = parseSalary(job.salaryMax);
      const effectiveMin = jobMin > 0 ? jobMin : 0;
      const effectiveMax = jobMax > 0 ? jobMax : Number.MAX_SAFE_INTEGER;
      return effectiveMax >= selectedMinSalary && (maxUncapped || effectiveMin <= selectedMaxSalary);
    });
  }, [allJobs, searchQuery, locationQuery, filters]);

  const newThisWeek = useMemo(() => allJobs.filter((job: any) => job.isNew).length, [allJobs]);
  const remoteCount = counts.location.remote;
  const hasActiveFilters =
    searchQuery.trim() ||
    locationQuery.trim() ||
    Object.values(filters.jobType).some(Boolean) ||
    Object.values(filters.location).some(Boolean) ||
    Object.values(filters.experience).some(Boolean) ||
    Object.values(filters.industry).some(Boolean) ||
    filters.salaryMin !== SALARY_MIN_K ||
    filters.salaryMax !== SALARY_MAX_K;

  const handleRetryLoad = async () => {
    setRetrying(true);
    try {
      await refreshPublicJobs();
    } catch {
      // Error surfaced via context.
    } finally {
      setRetrying(false);
    }
  };

  const handleCheckboxChange = (
    category: "jobType" | "location" | "experience" | "industry",
    key: string
  ) => {
    setFilters((previous) => {
      const group = previous[category] as Record<string, boolean>;
      return { ...previous, [category]: { ...group, [key]: !group[key] } };
    });
  };

  const handleSalaryMinChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const nextMin = Number.parseInt(event.target.value, 10);
    setFilters((previous) => ({ ...previous, salaryMin: Math.min(nextMin, previous.salaryMax) }));
  };

  const handleSalaryMaxChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const nextMax = Number.parseInt(event.target.value, 10);
    setFilters((previous) => ({ ...previous, salaryMax: Math.max(nextMax, previous.salaryMin) }));
  };

  const resetFilters = () => {
    setFilters({
      jobType: { fullTime: false, partTime: false, contract: false, internship: false, freelance: false },
      location: { remote: false, hybrid: false, onsite: false },
      experience: {},
      industry: {},
      salaryMin: SALARY_MIN_K,
      salaryMax: SALARY_MAX_K,
    });
    setSearchQuery("");
    setLocationQuery("");
  };

  const handleApply = (jobId: string) => {
    navigate(`/applicant/apply?jobPostId=${encodeURIComponent(jobId)}`);
  };

  return (
    <section className="page rec-jobs applicant-jobs-page-v2 job-search-page jobsearch-page">
      <AnimatedNotification
        show={notification.show}
        type={notification.type}
        message={notification.message}
        onClose={hideNotification}
        duration={notification.duration}
      />

      <header className="rec-jobs-hero applicant-jobs-hero">
        <div className="rec-jobs-hero-copy">
          <p className="rec-jobs-eyebrow">{t("jobSearch.pageTitle")}</p>
          <h1 className="rec-jobs-title">{t("jobSearch.pageHeadline")}</h1>
          <p className="rec-jobs-subtitle">{t("jobSearch.pageDesc")}</p>
        </div>
        <div className="rec-jobs-hero-actions applicant-jobs-actions">
          <Link className="rec-jobs-btn rec-jobs-btn--ghost" to="/applicant/applications">
            <BriefcaseIcon />
            <span>{t("jobSearch.myApplications")}</span>
          </Link>
          <Link className="rec-jobs-btn rec-jobs-btn--primary" to="/applicant/settings">
            <SparkIcon />
            <span>{t("jobSearch.improveProfile")}</span>
          </Link>
        </div>
      </header>

      <div className="rec-jobs-kpi-grid applicant-jobs-kpis" aria-label="Job discovery summary">
        <article className="rec-jobs-kpi">
          <span className="rec-jobs-kpi-label">{t("jobSearch.statsOpenRoles")}</span>
          <strong className="rec-jobs-kpi-value">{allJobs.length}</strong>
          <span className="rec-jobs-kpi-sub">{t("jobSearch.statsOpenSub")}</span>
        </article>
        <article className="rec-jobs-kpi">
          <span className="rec-jobs-kpi-label">{t("jobSearch.statsMatches")}</span>
          <strong className="rec-jobs-kpi-value">{filteredJobs.length}</strong>
          <span className="rec-jobs-kpi-sub">{t("jobSearch.statsMatchesSub")}</span>
        </article>
        <article className="rec-jobs-kpi">
          <span className="rec-jobs-kpi-label">{t("jobSearch.statsNew")}</span>
          <strong className="rec-jobs-kpi-value">{newThisWeek}</strong>
          <span className="rec-jobs-kpi-sub">{t("jobSearch.statsNewSub")}</span>
        </article>
        <article className="rec-jobs-kpi">
          <span className="rec-jobs-kpi-label">{t("jobSearch.statsRemote")}</span>
          <strong className="rec-jobs-kpi-value">{remoteCount}</strong>
          <span className="rec-jobs-kpi-sub">{t("jobSearch.statsRemoteSub")}</span>
        </article>
      </div>

      <div className="rec-jobs-toolbar applicant-jobs-toolbar" aria-label={t("jobSearch.searchPlaceholder")}>
        <label className="rec-jobs-search applicant-jobs-search" htmlFor="applicant-job-search">
          <span className="rec-jobs-search-icon" aria-hidden="true">
            <SearchIcon />
          </span>
          <input
            id="applicant-job-search"
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            className="rec-jobs-search-input"
            placeholder={t("jobSearch.searchPlaceholder")}
            aria-label={t("jobSearch.searchAria")}
          />
        </label>

        <label className="applicant-jobs-location" htmlFor="applicant-job-location">
          <span aria-hidden="true">
            <LocationIcon />
          </span>
          <input
            id="applicant-job-location"
            type="search"
            value={locationQuery}
            onChange={(event) => setLocationQuery(event.target.value)}
            placeholder={t("jobSearch.locationPlaceholder")}
            aria-label={t("jobSearch.locationAria")}
          />
        </label>

        <button type="button" className="rec-jobs-btn rec-jobs-btn--ghost" onClick={resetFilters} disabled={!hasActiveFilters}>
          {t("jobSearch.clearFilters")}
        </button>
      </div>

      <div className="applicant-jobs-layout">
        <aside className="applicant-jobs-filters" aria-label={t("jobSearch.filters")}>
          <div className="applicant-jobs-filter-head">
            <span>
              <FilterIcon />
              {t("jobSearch.filters")}
            </span>
            <button type="button" onClick={resetFilters} disabled={!hasActiveFilters}>
              {t("jobSearch.filterReset")}
            </button>
          </div>

          <section className="applicant-jobs-filter-section" aria-labelledby="job-type-filter">
            <h2 id="job-type-filter">{t("jobSearch.filterJobType")}</h2>
            {JOB_TYPE_OPTIONS.map((item) => (
              <label key={item.key} className="applicant-jobs-filter-option">
                <input
                  type="checkbox"
                  checked={filters.jobType[item.key as keyof typeof filters.jobType]}
                  onChange={() => handleCheckboxChange("jobType", item.key)}
                />
                <span>{item.label}</span>
                <small>{counts.type[item.key] || 0}</small>
              </label>
            ))}
          </section>

          <section className="applicant-jobs-filter-section" aria-labelledby="location-filter">
            <h2 id="location-filter">{t("jobSearch.filterLocation")}</h2>
            {LOCATION_OPTIONS.map((item) => (
              <label key={item.key} className="applicant-jobs-filter-option">
                <input
                  type="checkbox"
                  checked={filters.location[item.key as keyof typeof filters.location]}
                  onChange={() => handleCheckboxChange("location", item.key)}
                />
                <span>{item.label}</span>
                <small>{counts.location[item.key] || 0}</small>
              </label>
            ))}
          </section>

          <section className="applicant-jobs-filter-section" aria-labelledby="experience-filter">
            <h2 id="experience-filter">{t("jobSearch.filterLevel")}</h2>
            {EXPERIENCE_OPTIONS.map((level) => (
              <label key={level} className="applicant-jobs-filter-option">
                <input
                  type="checkbox"
                  checked={Boolean(filters.experience[level])}
                  onChange={() => handleCheckboxChange("experience", level)}
                />
                <span>{level}</span>
                <small>{counts.experience[level] || 0}</small>
              </label>
            ))}
          </section>

          {industryOptions.length > 0 && (
            <section className="applicant-jobs-filter-section" aria-labelledby="industry-filter">
              <h2 id="industry-filter">{t("jobSearch.filterIndustry")}</h2>
              {industryOptions.map((industry) => (
                <label key={industry} className="applicant-jobs-filter-option">
                  <input
                    type="checkbox"
                    checked={Boolean(filters.industry[industry])}
                    onChange={() => handleCheckboxChange("industry", industry)}
                  />
                  <span>{industry}</span>
                  <small>{counts.industry[industry] || 0}</small>
                </label>
              ))}
            </section>
          )}

          <section className="applicant-jobs-filter-section" aria-labelledby="salary-filter">
            <h2 id="salary-filter">{t("jobSearch.filterSalary")}</h2>
            <div className="applicant-jobs-salary-display">
              <span>{filters.salaryMin}k</span>
              <span>{filters.salaryMax >= SALARY_MAX_K ? `${SALARY_MAX_K}k+` : `${filters.salaryMax}k`}</span>
            </div>
            <label className="applicant-jobs-range" htmlFor="salary-min">
              <span>{t("jobSearch.filterSalaryMin")}</span>
              <input id="salary-min" type="range" min={SALARY_MIN_K} max={SALARY_MAX_K} value={filters.salaryMin} onChange={handleSalaryMinChange} />
            </label>
            <label className="applicant-jobs-range" htmlFor="salary-max">
              <span>{t("jobSearch.filterSalaryMax")}</span>
              <input id="salary-max" type="range" min={SALARY_MIN_K} max={SALARY_MAX_K} value={filters.salaryMax} onChange={handleSalaryMaxChange} />
            </label>
          </section>
        </aside>

        <main className="applicant-jobs-content">
          <div className="applicant-jobs-results-head">
            <div>
              <span className="applicant-jobs-kicker">{t("jobSearch.recommended")}</span>
              <h2>{t("jobSearch.matchingCount", { count: filteredJobs.length })}</h2>
              <p>{t("jobSearch.showingCount", { visible: filteredJobs.length, total: allJobs.length })}</p>
            </div>
            <span className="rec-jobs-pill rec-jobs-pill--neutral">{t("jobSearch.aiReady")}</span>
          </div>

          {publicLoading && allJobs.length === 0 ? (
            <LoadingState label={t("jobSearch.loading")} />
          ) : publicError && allJobs.length === 0 ? (
            <FeedbackNotice
              tone="error"
              title={t("jobSearch.errorTitle")}
              action={
                <button
                  type="button"
                  className="rec-jobs-btn rec-jobs-btn--primary"
                  onClick={handleRetryLoad}
                  disabled={retrying || publicLoading}
                >
                  {retrying || publicLoading ? (
                    <>
                      <TalentScoutLoader label={t("jobSearch.retrying")} size="sm" inline />
                      <span>{t("jobSearch.retrying")}</span>
                    </>
                  ) : (
                    <span>{t("jobSearch.retry")}</span>
                  )}
                </button>
              }
            >
              {t("jobSearch.errorDesc")}
            </FeedbackNotice>
          ) : filteredJobs.length === 0 ? (
            <div className="rec-jobs-empty applicant-jobs-empty" role="status">
              <span className="rec-jobs-empty-icon" aria-hidden="true">
                <SearchIcon />
              </span>
              <h2 className="rec-jobs-empty-title">{t("jobSearch.noMatchTitle")}</h2>
              <p className="rec-jobs-empty-text">{t("jobSearch.noMatchDesc")}</p>
              <button type="button" className="rec-jobs-btn rec-jobs-btn--primary" onClick={resetFilters}>
                {t("jobSearch.resetFilters")}
              </button>
            </div>
          ) : (
            <div className="applicant-jobs-grid" aria-label="Available jobs">
              {filteredJobs.map((job: any, index: number) => {
                const jobSkills = getJobSkills(job);
                return (
                  <motion.article
                    key={job.id}
                    initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                    animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
                    transition={reduceMotion ? { duration: 0 } : { delay: index * 0.025, duration: 0.18 }}
                    className="applicant-job-card rec-jobs-card"
                  >
                    <header className="rec-jobs-card-head">
                      <div className="rec-jobs-card-titles">
                        <span className="applicant-jobs-kicker">
                          {job.level?.trim() || t("jobSearch.levelOpen")}
                        </span>
                        <h3 className="rec-jobs-card-title">{job.title || t("jobSearch.untitledRole")}</h3>
                        <p className="rec-jobs-card-company">
                          {job.company?.trim() || t("jobSearch.companyConfidential")}
                        </p>
                      </div>
                      <div className="rec-jobs-card-badges">
                        {job.isNew && <span className="rec-jobs-pill rec-jobs-pill--new">{t("jobSearch.badgeNew")}</span>}
                        <span className="rec-jobs-pill rec-jobs-pill--success">{t("jobSearch.actionOpen")}</span>
                      </div>
                    </header>

                    <ul className="rec-jobs-card-meta" aria-label="Role details">
                      <li>
                        <LocationIcon />
                        <span>{job.location?.trim() || t("jobSearch.locationFlexible")}</span>
                      </li>
                      <li>
                        <ClockIcon />
                        <span>{job.type?.trim() || t("jobSearch.scheduleFlexible")}</span>
                      </li>
                      {job.level && (
                        <li>
                          <LayersIcon />
                          <span>{job.level}</span>
                        </li>
                      )}
                    </ul>

                    {jobSkills.length > 0 && (
                      <div className="applicant-jobs-skills">
                        {jobSkills.map((skill: string) => (
                          <span key={`${job.id}-${skill}`}>{skill}</span>
                        ))}
                      </div>
                    )}

                    <p className="applicant-jobs-salary">
                      {formatSalaryRange(job, t("jobSearch.salaryUnspecified"))}
                    </p>
                    <p className="rec-jobs-card-desc">
                      {job.description?.trim() || t("jobSearch.detailsShared")}
                    </p>

                    <footer className="rec-jobs-card-actions applicant-jobs-card-actions">
                      <button
                        type="button"
                        className="rec-jobs-btn rec-jobs-btn--primary"
                        onClick={() => handleApply(job.id)}
                      >
                        {t("jobSearch.actionApply")}
                      </button>
                      <Link className="rec-jobs-btn rec-jobs-btn--ghost" to="/applicant/settings">
                        {t("jobSearch.actionImprove")}
                      </Link>
                    </footer>
                  </motion.article>
                );
              })}
            </div>
          )}
        </main>
      </div>
    </section>
  );
}
