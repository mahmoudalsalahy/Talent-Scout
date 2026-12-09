import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useJobs } from "../../../context/JobsContext";
import { apiFetch } from "../../../services/api";

/* ── SVG Icons ── */
const BackIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M19 12H5M12 19l-7-7 7-7" />
    </svg>
);

const EditIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
    </svg>
);

const ScreenIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
    </svg>
);

const ChartBarIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="18" y1="20" x2="18" y2="10" />
        <line x1="12" y1="20" x2="12" y2="4" />
        <line x1="6" y1="20" x2="6" y2="14" />
    </svg>
);

const LocationIcon = () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
        <circle cx="12" cy="10" r="3" />
    </svg>
);

const ClockIcon = () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <polyline points="12 6 12 12 16 14" />
    </svg>
);

const BriefcaseIcon = () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="7" width="20" height="14" rx="2" ry="2" />
        <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
    </svg>
);

const LayersIcon = () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polygon points="12 2 2 7 12 12 22 7 12 2" />
        <polyline points="2 17 12 22 22 17" />
        <polyline points="2 12 12 17 22 12" />
    </svg>
);

const UsersIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
);

const CalendarIcon = () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
);

const CheckCircleIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
        <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
);

const ListIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="8" y1="6" x2="21" y2="6" />
        <line x1="8" y1="12" x2="21" y2="12" />
        <line x1="8" y1="18" x2="21" y2="18" />
        <line x1="3" y1="6" x2="3.01" y2="6" />
        <line x1="3" y1="12" x2="3.01" y2="12" />
        <line x1="3" y1="18" x2="3.01" y2="18" />
    </svg>
);

const SparkleIcon = () => (
    <motion.svg
        width="16" height="16" viewBox="0 0 24 24" fill="#06b6d4"
        animate={{ scale: [1, 1.15, 1], rotate: [0, 8, 0] }}
        transition={{ duration: 2, repeat: Infinity }}
    >
        <path d="M12 2L13.5 10.5L22 12L13.5 13.5L12 22L10.5 13.5L2 12L10.5 10.5L12 2Z" />
    </motion.svg>
);

function formatDate(dateStr: string | undefined, lng: string): string {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString(lng === "ar" ? "ar-EG" : "en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
    });
}

/* ── Main Component ── */
export default function JobDetailsPage() {
    const { jobId } = useParams<{ jobId: string }>();
    const navigate = useNavigate();
    const { t, i18n } = useTranslation();
    const { getJobById } = useJobs();
    const job = jobId ? getJobById(jobId) : null;
    const lng = i18n.language;

    const statusConfig = useMemo<Record<string, { label: string; className: string }>>(
        () => ({
            active: { label: t("jobDetails.statusActive"), className: "job-details-status--active" },
            draft: { label: t("jobDetails.statusDraft"), className: "job-details-status--draft" },
            pending: { label: t("jobDetails.statusPending"), className: "job-details-status--pending" },
            closed: { label: t("jobDetails.statusClosed"), className: "job-details-status--closed" },
        }),
        [t]
    );

    const [applicantData, setApplicantData] = useState<{ submissions: any[] }>({ submissions: [] });

    useEffect(() => {
        let active = true;
        const fetchApplicants = async () => {
            try {
                const limit = 100;
                let offset = 0;
                let allSubmissions: any[] = [];
                while (true) {
                    const data = await apiFetch(`/api/applicants?limit=${limit}&offset=${offset}`);
                    const batch = Array.isArray(data?.submissions) ? data.submissions : [];
                    allSubmissions = allSubmissions.concat(batch);
                    if (batch.length < limit) break;
                    offset += limit;
                }
                if (active) setApplicantData({ submissions: allSubmissions });
            } catch (err) {
                console.error("Failed to load applicant stats:", err);
            }
        };
        fetchApplicants();
        return () => { active = false; };
    }, []);

    const applicantCounts = useMemo(() => {
        const submissions = applicantData.submissions || [];
        const forJob = submissions.filter((s: any) => s?.jobPostId === jobId);
        return {
            total: forJob.length,
            screened: forJob.filter((s: any) => s?.aiScreened).length,
            unscreened: forJob.filter((s: any) => !s?.aiScreened).length,
        };
    }, [applicantData, jobId]);

    if (!job) {
        return (
            <div className="job-details-page">
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="job-details-empty"
                >
                    <div className="job-details-empty-icon">
                        <BriefcaseIcon />
                    </div>
                    <h2>{t("jobDetails.notFound")}</h2>
                    <p>{t("jobDetails.notFoundDesc")}</p>
                    <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        className="roles-create-btn"
                        onClick={() => navigate("/hr/jobs")}
                    >
                        <BackIcon /> {t("jobDetails.backToJobs")}
                    </motion.button>
                </motion.div>
            </div>
        );
    }

    const status = statusConfig[job.status] || statusConfig.draft;
    const postedDate = formatDate(job.createdAt, lng);
    const deadlineDate = formatDate(job.applicationDeadline, lng);

    return (
        <div className="job-details-page jd-page-v3">
            {/* Main Card */}
            <motion.div
                className="job-details-card"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            >
                {/* ── Header ── */}
                <div className="job-details-header">
                    <div className="job-details-header-left">
                        <div className="job-details-eyebrow eyebrow">{t("jobDetails.eyebrow")}</div>
                        <h1 className="job-details-title">{job.title}</h1>
                        <div className="job-details-company">{job.company || t("jobDetails.companyDefault")}</div>
                    </div>
                    <div className="job-details-header-right">
                        <span className={`job-details-status-badge ${status.className}`}>
                            {status.label}
                        </span>
                        {postedDate && (
                            <div className="job-details-date">
                                <CalendarIcon />
                                <span>{t("jobDetails.posted", { date: postedDate })}</span>
                            </div>
                        )}
                        {job.applicationDeadline && deadlineDate && (
                            <div className="job-details-date" style={{ color: "var(--color-primary, #6366f1)", fontWeight: 500, marginTop: 4 }}>
                                <ClockIcon />
                                <span>{t("jobDetails.deadline", { date: deadlineDate })}</span>
                            </div>
                        )}
                    </div>
                </div>

                {/* ── Divider ── */}
                <div className="job-details-divider" />

                {/* ── Meta Tags ── */}
                <div className="job-details-meta">
                    {job.location && (
                        <span className="job-details-meta-tag">
                            <LocationIcon /> {job.location}
                        </span>
                    )}
                    {job.type && (
                        <span className="job-details-meta-tag">
                            <ClockIcon /> {job.type}
                        </span>
                    )}
                    {job.level && (
                        <span className="job-details-meta-tag">
                            <BriefcaseIcon /> {job.level}
                        </span>
                    )}
                    {job.industry && (
                        <span className="job-details-meta-tag">
                            <LayersIcon /> {job.industry}
                        </span>
                    )}
                </div>

                {/* ── Salary ── */}
                {(job.salaryMin || job.salaryMax) && (
                    <div className="job-details-salary-card">
                        <div className="job-details-salary-label">{t("jobDetails.salaryRange")}</div>
                        <div className="job-details-salary-value">
                            {job.salaryMin && job.salaryMax
                                ? t("jobDetails.salaryBoth", {
                                    min: Number(job.salaryMin).toLocaleString(),
                                    max: Number(job.salaryMax).toLocaleString(),
                                  })
                                : job.salaryMin
                                    ? t("jobDetails.salaryFrom", { min: Number(job.salaryMin).toLocaleString() })
                                    : t("jobDetails.salaryUpTo", { max: Number(job.salaryMax).toLocaleString() })
                            }
                            <span className="job-details-salary-period">{t("jobDetails.salaryYear")}</span>
                        </div>
                    </div>
                )}

                {/* ── Description ── */}
                {job.description && (
                    <motion.div
                        className="job-details-section"
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.1 }}
                    >
                        <h3 className="job-details-section-title">
                            <ListIcon /> {t("jobDetails.descTitle")}
                        </h3>
                        <div className="job-details-section-body">
                            <p className="job-details-description-text">{job.description}</p>
                        </div>
                    </motion.div>
                )}

                {/* ── Responsibilities ── */}
                {job.responsibilities && job.responsibilities.length > 0 && (
                    <motion.div
                        className="job-details-section"
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.15 }}
                    >
                        <h3 className="job-details-section-title">
                            <CheckCircleIcon /> {t("jobDetails.responsibilitiesTitle")}
                        </h3>
                        <ul className="job-details-list">
                            {job.responsibilities.map((item: string, i: number) => (
                                <motion.li
                                    key={i}
                                    className="job-details-list-item"
                                    initial={{ opacity: 0, x: -8 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    transition={{ delay: 0.2 + i * 0.03 }}
                                >
                                    <span className="job-details-list-bullet" />
                                    {item}
                                </motion.li>
                            ))}
                        </ul>
                    </motion.div>
                )}

                {/* ── Requirements ── */}
                {job.requirements && job.requirements.length > 0 && (
                    <motion.div
                        className="job-details-section"
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.2 }}
                    >
                        <h3 className="job-details-section-title">
                            <CheckCircleIcon /> {t("jobDetails.requirementsTitle")}
                        </h3>
                        <ul className="job-details-list">
                            {job.requirements.map((item: string, i: number) => (
                                <motion.li
                                    key={i}
                                    className="job-details-list-item"
                                    initial={{ opacity: 0, x: -8 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    transition={{ delay: 0.25 + i * 0.03 }}
                                >
                                    <span className="job-details-list-bullet" />
                                    {item}
                                </motion.li>
                            ))}
                        </ul>
                    </motion.div>
                )}

                {/* ── Skills ── */}
                {job.skills && job.skills.length > 0 && (
                    <motion.div
                        className="job-details-section"
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.25 }}
                    >
                        <h3 className="job-details-section-title">
                            <ListIcon /> {t("jobDetails.skillsTitle")}
                        </h3>
                        <div className="job-details-skills">
                            {job.skills.map((skill: string, i: number) => (
                                <motion.span
                                    key={i}
                                    className="job-details-skill-tag"
                                    initial={{ opacity: 0, scale: 0.9 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    transition={{ delay: 0.3 + i * 0.04 }}
                                >
                                    {skill}
                                </motion.span>
                            ))}
                        </div>
                    </motion.div>
                )}
            </motion.div>

            {/* ── Applicant Stats Card ── */}
            <motion.div
                className="job-details-stats-card"
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.15 }}
            >
                <h3 className="job-details-stats-title">
                    <UsersIcon /> {t("jobDetails.statsTitle")}
                </h3>
                <div className="job-details-stats-grid">
                    <div className="job-details-stat">
                        <div className="job-details-stat-value">{applicantCounts.total}</div>
                        <div className="job-details-stat-label">{t("jobDetails.statsTotal")}</div>
                    </div>
                    <div className="job-details-stat job-details-stat--screened">
                        <div className="job-details-stat-value">{applicantCounts.screened}</div>
                        <div className="job-details-stat-label">{t("jobDetails.statsScreened")}</div>
                    </div>
                    <div className="job-details-stat job-details-stat--unscreened">
                        <div className="job-details-stat-value">{applicantCounts.unscreened}</div>
                        <div className="job-details-stat-label">{t("jobDetails.statsUnscreened")}</div>
                    </div>
                </div>
            </motion.div>

            {/* ── Actions Bar ── */}
            <motion.div
                className="job-details-actions"
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.25 }}
            >
                <div className="job-details-actions-left">
                    <motion.button
                        className="primary-btn"
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => navigate(`/hr/jobs/new?edit=${jobId}`)}
                    >
                        <EditIcon /> {t("jobDetails.actionEdit")}
                    </motion.button>
                    <motion.button
                        className="roles-card-screening-btn"
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => navigate(`/hr/applicants?jobPostId=${jobId}`)}
                    >
                        <ScreenIcon /> {t("jobDetails.actionScreen")}
                    </motion.button>
                    <motion.button
                        className="roles-card-results-btn"
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => navigate(`/hr/jobs/${jobId}/ai-results`)}
                    >
                        <ChartBarIcon /> {t("jobDetails.actionAIResults")}
                    </motion.button>
                    <motion.button
                        className="roles-card-results-btn"
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => navigate(`/hr/jobs/${jobId}/pipeline`)}
                    >
                        <LayersIcon /> {t("jobDetails.actionPipeline")}
                    </motion.button>
                </div>
                <motion.button
                    className="job-details-applicants-btn"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => navigate(`/hr/applicants?jobPostId=${jobId}`)}
                >
                    <UsersIcon /> {t("jobDetails.actionViewApplicants")}
                </motion.button>
            </motion.div>
        </div>
    );
}
