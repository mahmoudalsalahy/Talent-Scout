import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { useJobs } from "../../../context/JobsContext";
import { SelectNative } from "@/components/ui/select-native";
import AnimatedNotification, { useNotification } from "../../../components/AnimatedNotification";
import { TalentScoutLoader } from "../../../components/Feedback";
import { generateJobPostDraft } from "../../../services/jobPostGenerator";

/* ── Animated Progress Overlay ── */
function GenerationProgressOverlay({ isComplete }: { isComplete: boolean }) {
    const [progress, setProgress] = useState(0);

    useEffect(() => {
        if (isComplete) {
            setProgress(100);
            return;
        }
        const interval = setInterval(() => {
            setProgress((prev) => {
                const remaining = 95 - prev;
                if (remaining <= 0) return 95;
                const increment = Math.max(0.5, remaining * 0.1);
                return Math.min(95, prev + increment);
            });
        }, 300);
        return () => clearInterval(interval);
    }, [isComplete]);

    const pct = Math.round(progress);
    const normalizedStatus = isComplete ? "done" : pct > 10 ? "processing" : "queued";
    const statusLabel =
        normalizedStatus === "done"
            ? "Complete"
            : normalizedStatus === "processing"
                ? "Generating draft"
                : "Queued - preparing AI assist";
    const title = normalizedStatus === "done" ? "Draft generated" : "Generating job draft";
    const hint =
        normalizedStatus === "done"
            ? "Draft generated successfully. Review the details before publishing."
            : "Talent Scout is crafting the job description from your role prompt.";
    const steps = [
        {
            key: "queued",
            label: "Queued",
            complete: normalizedStatus === "processing" || normalizedStatus === "done",
            active: normalizedStatus === "queued",
        },
        {
            key: "processing",
            label: "Generating",
            complete: normalizedStatus === "done",
            active: normalizedStatus === "processing",
        },
        {
            key: "done",
            label: "Draft",
            complete: normalizedStatus === "done",
            active: normalizedStatus === "done",
        },
    ];

    const overlay = (
        <motion.div
            className="sp-overlay sp-overlay--screening sp-overlay--generation"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.18 } }}
        >
            <motion.div
                className="sp-overlay-card"
                role="status"
                aria-live="polite"
                aria-busy={normalizedStatus !== "done"}
                initial={{ scale: 0.98, opacity: 0, y: 14 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.98, opacity: 0, y: -8 }}
                transition={{ type: "spring", damping: 24, stiffness: 210 }}
            >
                <div className="sp-overlay-head">
                    <div className="sp-overlay-icon" aria-hidden="true">
                        <TalentScoutLoader label={statusLabel} size="lg" />
                    </div>

                    <div className="sp-overlay-title-group">
                        <span className="sp-overlay-kicker">AI assist</span>
                        <h2 className="sp-overlay-title">{title}</h2>
                    </div>

                    <motion.div
                        className="sp-overlay-progress-pill"
                        key={pct}
                        initial={{ opacity: 0.75, y: 2 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.16 }}
                        aria-hidden="true"
                    >
                        <strong>{pct}</strong>
                        <span>%</span>
                    </motion.div>
                </div>

                <div className="sp-overlay-body">
                    <div className="sp-overlay-progress-meta">
                        <span>{statusLabel}</span>
                        <span>{pct}% complete</span>
                    </div>

                    <div
                        className="sp-overlay-track"
                        role="progressbar"
                        aria-label="Job draft generation progress"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={pct}
                    >
                        <motion.div
                            className="sp-overlay-bar"
                            initial={{ width: 0 }}
                            animate={{ width: `${pct}%` }}
                            transition={{ duration: 0.55, ease: "easeOut" }}
                        />
                        <div className="sp-overlay-shimmer" />
                    </div>

                    <div className="sp-overlay-steps" aria-label="Job draft generation stages">
                        {steps.map((step) => (
                            <span
                                key={step.key}
                                className={[
                                    "sp-overlay-step",
                                    step.active ? "is-active" : "",
                                    step.complete ? "is-complete" : "",
                                ]
                                    .filter(Boolean)
                                    .join(" ")}
                            >
                                <span className="sp-overlay-step-dot" aria-hidden="true" />
                                {step.label}
                            </span>
                        ))}
                    </div>

                    <p className="sp-overlay-hint">{hint}</p>
                </div>
            </motion.div>
        </motion.div>
    );

    if (typeof document === "undefined") {
        return overlay;
    }

    return createPortal(overlay, document.body);
}

/* ── Inline icons (token-aware: use currentColor) ── */
const SparkleIcon = ({ size = 18 }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 2L13.5 10.5L22 12L13.5 13.5L12 22L10.5 13.5L2 12L10.5 10.5L12 2Z" />
    </svg>
);

const BriefcaseIcon = ({ size = 28 }: { size?: number }) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
    >
        <rect x="3" y="7" width="18" height="13" rx="2" />
        <path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
        <path d="M3 12h18" />
    </svg>
);

const SendIcon = ({ size = 16 }: { size?: number }) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
    >
        <line x1="22" y1="2" x2="11" y2="13" />
        <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </svg>
);

const SaveIcon = ({ size = 16 }: { size?: number }) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
    >
        <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
        <polyline points="17 21 17 13 7 13 7 21" />
        <polyline points="7 3 7 8 15 8" />
    </svg>
);

const PlusIcon = ({ size = 14 }: { size?: number }) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
    >
        <line x1="12" y1="5" x2="12" y2="19" />
        <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
);

const ChevronRightIcon = ({ size = 14 }: { size?: number }) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
    >
        <polyline points="9 18 15 12 9 6" />
    </svg>
);

const TrashIcon = ({ size = 14 }: { size?: number }) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
    >
        <polyline points="3 6 5 6 21 6" />
        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
        <path d="M10 11v6M14 11v6" />
        <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
);

/* ── Helpers ── */
const CITY_TO_COUNTRY: Record<string, string> = {
    cairo: "Egypt", alexandria: "Egypt", giza: "Egypt", "new cairo": "Egypt",
    riyadh: "Saudi Arabia", jeddah: "Saudi Arabia",
    dubai: "United Arab Emirates", "abu dhabi": "United Arab Emirates",
    doha: "Qatar", amman: "Jordan", beirut: "Lebanon",
    "san francisco": "United States", "new york": "United States", chicago: "United States",
    boston: "United States", seattle: "United States", austin: "United States",
    london: "United Kingdom", manchester: "United Kingdom", birmingham: "United Kingdom",
    paris: "France", berlin: "Germany", munich: "Germany",
    madrid: "Spain", barcelona: "Spain", rome: "Italy", milan: "Italy",
    amsterdam: "Netherlands", brussels: "Belgium", zurich: "Switzerland",
    vienna: "Austria", stockholm: "Sweden", oslo: "Norway", copenhagen: "Denmark",
    dublin: "Ireland", toronto: "Canada", vancouver: "Canada", montreal: "Canada",
    sydney: "Australia", melbourne: "Australia", singapore: "Singapore",
    tokyo: "Japan", osaka: "Japan", seoul: "South Korea",
    mumbai: "India", delhi: "India", bengaluru: "India",
    "sao paulo": "Brazil", "mexico city": "Mexico", istanbul: "Turkey",
};

const inferCountryFromCity = (city: string) => {
    const key = city.toLowerCase().replace(/\./g, "").replace(/\s+/g, " ").trim();
    return CITY_TO_COUNTRY[key] || "";
};

const DEFAULT_JOB_LEVEL = "Mid-Senior Level";
const DEFAULT_EMPLOYMENT_TYPE = "Full-time";
const DEFAULT_INDUSTRY = "Software & Technology";

type TabKey = "details" | "ai";

export default function CreateJobPostPage() {
    const navigate = useNavigate();
    const { addJob, getJobById, updateJob } = useJobs();
    const { notification, notify, hideNotification } = useNotification();

    const searchParams = new URLSearchParams(window.location.search);
    const editJobId = searchParams.get("edit");
    const [isEditMode, setIsEditMode] = useState(false);
    const [activeTab, setActiveTab] = useState<TabKey>("details");

    // AI Generator state
    const [aiPrompt, setAiPrompt] = useState("");
    const [jobLevel, setJobLevel] = useState(DEFAULT_JOB_LEVEL);
    const [employmentType, setEmploymentType] = useState(DEFAULT_EMPLOYMENT_TYPE);
    const [industry, setIndustry] = useState(DEFAULT_INDUSTRY);
    const [jobLevelTouched, setJobLevelTouched] = useState(false);
    const [employmentTypeTouched, setEmploymentTypeTouched] = useState(false);
    const [industryTouched, setIndustryTouched] = useState(false);

    // Job Details state
    const [jobTitle, setJobTitle] = useState("");
    const [description, setDescription] = useState("");
    const [responsibilities, setResponsibilities] = useState<string[]>([]);
    const [requirements, setRequirements] = useState<string[]>([]);
    const [skills, setSkills] = useState<string[]>([]);
    const [newSkill, setNewSkill] = useState("");
    const [location, setLocation] = useState("");
    const [salaryMin, setSalaryMin] = useState("");
    const [salaryMax, setSalaryMax] = useState("");
    const [locationHintTouched, setLocationHintTouched] = useState(false);
    const [salaryMinHintTouched, setSalaryMinHintTouched] = useState(false);
    const [salaryMaxHintTouched, setSalaryMaxHintTouched] = useState(false);
    const [isGenerating, setIsGenerating] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [autoFilled, setAutoFilled] = useState(false);
    const [showOverlay, setShowOverlay] = useState(false);
    const [overlayComplete, setOverlayComplete] = useState(false);
    const [titleError, setTitleError] = useState<string | null>(null);
    const [automatedAssessment, setAutomatedAssessment] = useState(false);
    const [automatedInterview, setAutomatedInterview] = useState(false);
    const [applicationDeadline, setApplicationDeadline] = useState("");

    // Load job data if in edit mode
    useEffect(() => {
        if (editJobId) {
            const existingJob = getJobById(editJobId);
            if (existingJob) {
                setIsEditMode(true);
                setJobTitle(existingJob.title || "");
                setDescription(existingJob.description || "");
                setResponsibilities(existingJob.responsibilities || []);
                setRequirements(existingJob.requirements || []);
                setSkills(existingJob.skills || []);
                setLocation(existingJob.location || "");
                setSalaryMin(
                    existingJob.salaryMin !== null && existingJob.salaryMin !== undefined
                        ? String(existingJob.salaryMin)
                        : ""
                );
                setSalaryMax(
                    existingJob.salaryMax !== null && existingJob.salaryMax !== undefined
                        ? String(existingJob.salaryMax)
                        : ""
                );
                setJobLevel(existingJob.level || DEFAULT_JOB_LEVEL);
                setEmploymentType(existingJob.type || DEFAULT_EMPLOYMENT_TYPE);
                setIndustry(existingJob.industry || DEFAULT_INDUSTRY);
                setAutomatedAssessment(Boolean(existingJob.automatedAssessment));
                setAutomatedInterview(Boolean(existingJob.automatedInterview));
                setApplicationDeadline(existingJob.applicationDeadline || "");
                setAutoFilled(true);
            }
        }
    }, [editJobId, getJobById]);

    const normalizeGeneratedList = (value: unknown) => {
        if (!Array.isArray(value)) return [];
        return value
            .filter((item) => typeof item === "string")
            .map((item) => item.replace(/^[\s\-*•\d\.\)\(]+/, "").trim())
            .filter(Boolean);
    };

    const normalizeGeneratedText = (value: unknown) => {
        if (typeof value !== "string") return "";
        return value.trim();
    };

    const normalizeLocationValue = (value: string) => {
        const trimmed = value.trim();
        if (!trimmed) return "";
        if (/(^|\s)(remote|hybrid|on-site|onsite)($|\s)/i.test(trimmed)) return trimmed;

        if (trimmed.includes(",")) {
            const parts = trimmed.split(",").map((part) => part.trim()).filter(Boolean);
            if (parts.length >= 2) {
                const cityPart = parts[0];
                const countryPart = parts[parts.length - 1];
                if (/^country$/i.test(countryPart)) {
                    const inferredCountry = inferCountryFromCity(cityPart);
                    if (inferredCountry) parts[parts.length - 1] = inferredCountry;
                }
            }
            return parts.join(", ");
        }

        const inferredCountry = inferCountryFromCity(trimmed);
        if (inferredCountry) return `${trimmed}, ${inferredCountry}`;
        return `${trimmed}, Country`;
    };

    const parseSalaryInput = (value: string) => {
        if (!value.trim()) return null;
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : null;
    };

    const handleGenerateJob = async () => {
        const trimmedPrompt = aiPrompt.trim();
        if (!trimmedPrompt) {
            notify.warning("Please describe the role first", 2500);
            return;
        }

        setIsGenerating(true);
        setShowOverlay(true);
        setOverlayComplete(false);
        try {
            const normalizedLocationInput = normalizeLocationValue(location);
            if (normalizedLocationInput !== location) setLocation(normalizedLocationInput);

            const locationHint = locationHintTouched ? normalizedLocationInput || undefined : undefined;
            const salaryMinHint = salaryMinHintTouched ? parseSalaryInput(salaryMin) : null;
            const salaryMaxHint = salaryMaxHintTouched ? parseSalaryInput(salaryMax) : null;

            const generated = await generateJobPostDraft({
                prompt: trimmedPrompt,
                jobLevel: jobLevelTouched ? jobLevel : undefined,
                employmentType: employmentTypeTouched ? employmentType : undefined,
                industry: industryTouched ? industry : undefined,
                locationHint,
                salaryMinHint,
                salaryMaxHint,
            });

            const generatedTitle = normalizeGeneratedText(generated?.title);
            const generatedDescription = normalizeGeneratedText(generated?.description);
            const generatedResponsibilities = normalizeGeneratedList(generated?.responsibilities);
            const generatedRequirements = normalizeGeneratedList(generated?.requirements);
            const generatedSkills = normalizeGeneratedList(generated?.skills);
            const generatedLocation = normalizeGeneratedText(generated?.location);

            if (generatedTitle) setJobTitle(generatedTitle);
            if (generatedDescription) setDescription(generatedDescription);
            if (generatedResponsibilities.length > 0) setResponsibilities(generatedResponsibilities);
            if (generatedRequirements.length > 0) setRequirements(generatedRequirements);
            if (generatedSkills.length > 0) setSkills(generatedSkills);
            if (generatedLocation) setLocation(normalizeLocationValue(generatedLocation));

            const hasGeneratedSalaryMin =
                typeof generated?.salaryMin === "number" && Number.isFinite(generated.salaryMin);
            const hasGeneratedSalaryMax =
                typeof generated?.salaryMax === "number" && Number.isFinite(generated.salaryMax);
            if (hasGeneratedSalaryMin) setSalaryMin(String(generated.salaryMin));
            if (hasGeneratedSalaryMax) setSalaryMax(String(generated.salaryMax));

            setAutoFilled(true);
            setOverlayComplete(true);

            setTimeout(() => {
                setShowOverlay(false);
                setIsGenerating(false);
                setActiveTab("details");
                if (generated?._fallback) {
                    notify.warning(
                        "AI was unavailable — a template draft was used instead. Edit the fields or try again.",
                        5000
                    );
                } else {
                    notify.success("Job post generated successfully!", 2500);
                }
            }, 1500);
        } catch (error: any) {
            console.error("Generate Job Error:", error);
            const msg = error?.data?.message || error?.message || "Unknown error";
            notify.error(`Generation failed: ${msg}`);
            setShowOverlay(false);
            setIsGenerating(false);
        }
    };

    const handleAddSkill = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter" && newSkill.trim()) {
            e.preventDefault();
            const trimmed = newSkill.trim();
            if (!skills.includes(trimmed)) setSkills([...skills, trimmed]);
            setNewSkill("");
        }
    };
    const handleRemoveSkill = (skill: string) => setSkills(skills.filter((s) => s !== skill));

    const handleAddResponsibility = () => setResponsibilities([...responsibilities, ""]);
    const handleUpdateResponsibility = (index: number, value: string) =>
        setResponsibilities((prev) => prev.map((item, i) => (i === index ? value : item)));
    const handleRemoveResponsibility = (index: number) =>
        setResponsibilities((prev) => prev.filter((_, i) => i !== index));

    const handleAddRequirement = () => setRequirements([...requirements, ""]);
    const handleUpdateRequirement = (index: number, value: string) =>
        setRequirements((prev) => prev.map((item, i) => (i === index ? value : item)));
    const handleRemoveRequirement = (index: number) =>
        setRequirements((prev) => prev.filter((_, i) => i !== index));

    const submitJob = async (status: "draft" | "active") => {
        if (isSaving) return;
        if (!jobTitle.trim()) {
            setTitleError("Job title is required.");
            notify.warning("Please enter a job title", 3000);
            setActiveTab("details");
            setTimeout(() => {
                document.getElementById("cj-title")?.focus();
            }, 50);
            return;
        }
        setTitleError(null);
        const cleanedResponsibilities = responsibilities.map((item) => item.trim()).filter(Boolean);
        const cleanedRequirements = requirements.map((item) => item.trim()).filter(Boolean);
        const parsedSalaryMin = parseSalaryInput(salaryMin);
        const parsedSalaryMax = parseSalaryInput(salaryMax);
        const normalizedLocation = normalizeLocationValue(location);
        if (normalizedLocation !== location) setLocation(normalizedLocation);

        if (
            parsedSalaryMin !== null &&
            parsedSalaryMax !== null &&
            parsedSalaryMin > parsedSalaryMax
        ) {
            notify.warning("Minimum salary cannot be greater than maximum salary", 3000);
            return;
        }

        setIsSaving(true);

        const jobData = {
            title: jobTitle,
            description,
            responsibilities: cleanedResponsibilities,
            requirements: cleanedRequirements,
            skills,
            location: normalizedLocation,
            salaryMin: parsedSalaryMin,
            salaryMax: parsedSalaryMax,
            type: employmentType,
            level: jobLevel,
            industry,
            status,
            company: "Your Company",
            automatedAssessment,
            automatedInterview,
            applicationDeadline: applicationDeadline || null,
        };

        try {
            let savedJobId = editJobId;
            if (isEditMode && editJobId) {
                await updateJob(editJobId, jobData);
                notify.success(
                    status === "active" ? "Job updated and published!" : "Job draft updated successfully!",
                    2000
                );
            } else {
                const newJob = await addJob(jobData);
                savedJobId = newJob?.id || null;
                notify.success(
                    status === "active" ? "Job published to Active Roles!" : "Job saved as draft!",
                    2000
                );
            }
            
            setTimeout(() => {
                if (savedJobId) {
                    if (automatedAssessment) {
                        navigate(`/hr/jobs/${savedJobId}/setup/quiz-assessment`);
                        return;
                    }
                    if (automatedInterview) {
                        navigate(`/hr/jobs/${savedJobId}/setup/video-interview`);
                        return;
                    }
                }
                navigate("/hr/jobs");
            }, 1500);
        } catch (error: any) {
            console.error("Save Job Error:", error);
            const msg = error?.data?.error || error?.message || "Unknown error";
            notify.error(
                `${status === "active" ? "Publish" : "Save"} failed: ${msg}`
            );
            setIsSaving(false);
        }
    };

    const handleSaveDraft = () => submitJob("draft");
    const handlePublishJob = () => submitJob("active");
    const handleCancel = () => navigate("/hr/jobs");

    // Completion meter — 7 weighted fields
    const completion = useMemo(() => {
        const checks = [
            jobTitle.trim().length > 0,
            description.trim().length >= 40,
            responsibilities.some((r) => r.trim().length > 0),
            requirements.some((r) => r.trim().length > 0),
            skills.length > 0,
            location.trim().length > 0,
            !!parseSalaryInput(salaryMin) || !!parseSalaryInput(salaryMax),
        ];
        const filled = checks.filter(Boolean).length;
        return Math.round((filled / checks.length) * 100);
    }, [jobTitle, description, responsibilities, requirements, skills, location, salaryMin, salaryMax]);

    const heroEyebrow = "Roles & openings";
    const heroTitle = isEditMode ? "Edit job post" : "Post a new job";
    const heroSubtitle = isEditMode
        ? "Refine the role details and keep the posting aligned before it goes live."
        : "Capture a clear role brief, then save it as a draft or publish it to Active Roles.";

    return (
        <>
            <AnimatePresence>
                {showOverlay && <GenerationProgressOverlay isComplete={overlayComplete} />}
            </AnimatePresence>

            <AnimatedNotification
                show={notification.show}
                type={notification.type}
                message={notification.message}
                onClose={hideNotification}
                duration={notification.duration}
                position="bottom"
            />

            <section className="page edit-profile-page profile-settings-page profile-page-v2 cj-page-v2 cj-page-v3">
                <header className="cj-pageheader" aria-label="Job post header">
                    <div className="cj-pageheader-main">
                        <div className="cj-pageheader-icon" aria-hidden="true">
                            <BriefcaseIcon size={20} />
                        </div>
                        <div className="cj-pageheader-text">
                            <h1 className="cj-pageheader-title">{heroTitle}</h1>
                            <p className="cj-pageheader-sub">{heroSubtitle}</p>
                            <ul className="cj-pageheader-meta" aria-label="Job summary">
                                <li>{jobLevel}</li>
                                <li aria-hidden="true">·</li>
                                <li>{employmentType}</li>
                                <li aria-hidden="true">·</li>
                                <li>{industry}</li>
                            </ul>
                        </div>
                    </div>

                    <div className="cj-pageheader-side">
                        <div
                            className="cj-pageheader-meter"
                            role="progressbar"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={completion}
                            aria-label={`Job post completeness ${completion}%`}
                        >
                            <div className="cj-pageheader-meter-top">
                                <span>Listing completeness</span>
                                <strong>{completion}%</strong>
                            </div>
                            <div className="cj-pageheader-meter-track">
                                <span style={{ width: `${completion}%` }} />
                            </div>
                        </div>
                        {autoFilled && (
                            <div className="cj-hero-badge" role="status">
                                <SparkleIcon size={12} /> AI draft applied
                            </div>
                        )}
                    </div>
                </header>

                <nav className="profile-tabs" role="tablist" aria-label="Job post sections">
                    <button
                        type="button"
                        role="tab"
                        id="cj-tab-details"
                        aria-controls="cj-panel-details"
                        aria-selected={activeTab === "details"}
                        className={`profile-tab${activeTab === "details" ? " is-active" : ""}`}
                        onClick={() => setActiveTab("details")}
                    >
                        Job details
                    </button>
                    <button
                        type="button"
                        role="tab"
                        id="cj-tab-ai"
                        aria-controls="cj-panel-ai"
                        aria-selected={activeTab === "ai"}
                        className={`profile-tab${activeTab === "ai" ? " is-active" : ""}`}
                        onClick={() => setActiveTab("ai")}
                    >
                        AI assist
                    </button>
                </nav>

                <form
                    className="glass edit-profile-glass profile-tab-form"
                    onSubmit={(e) => {
                        e.preventDefault();
                        handleSaveDraft();
                    }}
                    noValidate
                    aria-busy={isSaving || isGenerating}
                >
                    <fieldset className="edit-profile-form-grid" disabled={isSaving || isGenerating}>
                        {/* ── Job details panel ── */}
                        <div
                            role="tabpanel"
                            id="cj-panel-details"
                            aria-labelledby="cj-tab-details"
                            hidden={activeTab !== "details"}
                        >
                            <div className="profile-card-header">
                                <div>
                                    <h2 className="profile-card-title">Job details</h2>
                                    <p className="profile-card-subtitle">
                                        Define the role candidates will read first. Visible labels, clear scope,
                                        and explicit screening criteria.
                                    </p>
                                </div>
                            </div>

                            <fieldset className="profile-fieldset">
                                <legend>Role overview</legend>
                                <p className="profile-fieldset-hint">
                                    Title and description appear on the public posting and are the primary input
                                    for AI screening.
                                </p>
                                <div className={`field${titleError ? " field--error" : ""}`}>
                                    <label htmlFor="cj-title">
                                        Job title{" "}
                                        <span className="field-required" aria-hidden="true">*</span>
                                    </label>
                                    <input
                                        id="cj-title"
                                        type="text"
                                        value={jobTitle}
                                        onChange={(e) => {
                                            setJobTitle(e.target.value);
                                            if (titleError && e.target.value.trim()) setTitleError(null);
                                        }}
                                        placeholder="e.g. Senior Frontend Developer"
                                        required
                                        aria-required="true"
                                        aria-invalid={!!titleError}
                                        aria-describedby={titleError ? "cj-title-error" : undefined}
                                    />
                                    {titleError && (
                                        <span id="cj-title-error" className="field-error" role="alert">
                                            {titleError}
                                        </span>
                                    )}
                                </div>
                                <div className="field">
                                    <label htmlFor="cj-description">Description</label>
                                    <textarea
                                        id="cj-description"
                                        value={description}
                                        onChange={(e) => setDescription(e.target.value)}
                                        placeholder="Describe the role, the team, and what success looks like in the first 90 days."
                                        rows={6}
                                    />
                                </div>
                            </fieldset>

                            <fieldset className="profile-fieldset">
                                <legend>Classification</legend>
                                <p className="profile-fieldset-hint">
                                    Used for discovery filters and to tune the AI screening profile.
                                </p>
                                <div className="cj-three-col">
                                    <div className="field">
                                        <label htmlFor="cj-level">Job level</label>
                                        <SelectNative
                                            id="cj-level"
                                            value={jobLevel}
                                            onChange={(e) => {
                                                setJobLevelTouched(true);
                                                setJobLevel(e.target.value);
                                            }}
                                        >
                                            <option value="Entry Level">Entry Level</option>
                                            <option value="Mid-Senior Level">Mid-Senior Level</option>
                                            <option value="Senior Level">Senior Level</option>
                                            <option value="Director">Director</option>
                                            <option value="Executive">Executive</option>
                                        </SelectNative>
                                    </div>
                                    <div className="field">
                                        <label htmlFor="cj-type">Employment type</label>
                                        <SelectNative
                                            id="cj-type"
                                            value={employmentType}
                                            onChange={(e) => {
                                                setEmploymentTypeTouched(true);
                                                setEmploymentType(e.target.value);
                                            }}
                                        >
                                            <option value="Full-time">Full-time</option>
                                            <option value="Part-time">Part-time</option>
                                            <option value="Contract">Contract</option>
                                            <option value="Internship">Internship</option>
                                            <option value="Freelance">Freelance</option>
                                        </SelectNative>
                                    </div>
                                    <div className="field">
                                        <label htmlFor="cj-industry">Industry</label>
                                        <SelectNative
                                            id="cj-industry"
                                            value={industry}
                                            onChange={(e) => {
                                                setIndustryTouched(true);
                                                setIndustry(e.target.value);
                                            }}
                                        >
                                            <option value="Software & Technology">Software & Technology</option>
                                            <option value="Finance">Finance</option>
                                            <option value="Healthcare">Healthcare</option>
                                            <option value="Education">Education</option>
                                            <option value="Retail">Retail</option>
                                        </SelectNative>
                                    </div>
                                </div>
                            </fieldset>

                            <fieldset className="profile-fieldset">
                                <legend>Responsibilities</legend>
                                <p className="profile-fieldset-hint">
                                    List the day-to-day ownership areas. Each line is shown as a bullet to
                                    candidates and weighted by AI screening.
                                </p>
                                {responsibilities.length === 0 ? (
                                    <div className="cj-empty">
                                        Add responsibilities to clarify day-to-day ownership.
                                    </div>
                                ) : (
                                    <ul className="cj-list-editor" aria-label="Responsibilities">
                                        {responsibilities.map((resp, i) => (
                                            <li key={i} className="cj-list-row">
                                                <input
                                                    type="text"
                                                    value={resp}
                                                    onChange={(e) =>
                                                        handleUpdateResponsibility(i, e.target.value)
                                                    }
                                                    placeholder="Type a responsibility"
                                                    aria-label={`Responsibility ${i + 1}`}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveResponsibility(i)}
                                                    className="cj-list-remove"
                                                    aria-label={`Remove responsibility ${i + 1}`}
                                                >
                                                    <TrashIcon />
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                <button
                                    type="button"
                                    onClick={handleAddResponsibility}
                                    className="cj-add-btn"
                                >
                                    <PlusIcon /> Add responsibility
                                </button>
                            </fieldset>

                            <fieldset className="profile-fieldset">
                                <legend>Requirements</legend>
                                <p className="profile-fieldset-hint">
                                    The screening bar — qualifications, experience, certifications.
                                </p>
                                {requirements.length === 0 ? (
                                    <div className="cj-empty">
                                        Add requirements to make the screening bar explicit.
                                    </div>
                                ) : (
                                    <ul className="cj-list-editor" aria-label="Requirements">
                                        {requirements.map((req, i) => (
                                            <li key={i} className="cj-list-row">
                                                <input
                                                    type="text"
                                                    value={req}
                                                    onChange={(e) =>
                                                        handleUpdateRequirement(i, e.target.value)
                                                    }
                                                    placeholder="Type a requirement"
                                                    aria-label={`Requirement ${i + 1}`}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveRequirement(i)}
                                                    className="cj-list-remove"
                                                    aria-label={`Remove requirement ${i + 1}`}
                                                >
                                                    <TrashIcon />
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                <button
                                    type="button"
                                    onClick={handleAddRequirement}
                                    className="cj-add-btn"
                                >
                                    <PlusIcon /> Add requirement
                                </button>
                            </fieldset>

                            <fieldset className="profile-fieldset">
                                <legend>Skills</legend>
                                <p className="profile-fieldset-hint">
                                    Matched against candidate CV skills. Press Enter to add each skill.
                                </p>
                                {skills.length > 0 && (
                                    <ul className="cj-chip-row" aria-label="Selected skills">
                                        {skills.map((skill) => (
                                            <li key={skill} className="cj-chip">
                                                <span>{skill}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveSkill(skill)}
                                                    className="cj-chip-remove"
                                                    aria-label={`Remove ${skill}`}
                                                >
                                                    ×
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                <div className="field">
                                    <label htmlFor="cj-skill-input">Add a skill</label>
                                    <input
                                        id="cj-skill-input"
                                        type="text"
                                        value={newSkill}
                                        onChange={(e) => setNewSkill(e.target.value)}
                                        onKeyDown={handleAddSkill}
                                        placeholder="e.g. React, TypeScript, GraphQL — press Enter"
                                    />
                                </div>
                            </fieldset>

                            <fieldset className="profile-fieldset">
                                <legend>Hiring workflow</legend>
                                <p className="profile-fieldset-hint">
                                    Choose which automated stages to add to this job's pipeline. You can configure each stage right after publishing from the pipeline page.
                                </p>
                                <div className="cj-toggle-group" role="group" aria-label="Automated hiring stages">
                                    <label className={`cj-toggle${automatedAssessment ? " is-on" : ""}`}>
                                        <input
                                            type="checkbox"
                                            checked={automatedAssessment}
                                            onChange={(e) => setAutomatedAssessment(e.target.checked)}
                                            className="cj-toggle-input"
                                        />
                                        <span className="cj-toggle-switch" aria-hidden="true">
                                            <span className="cj-toggle-thumb" />
                                        </span>
                                        <span className="cj-toggle-body">
                                            <span className="cj-toggle-title">Automated task assessment</span>
                                            <span className="cj-toggle-blurb">
                                                Add a task stage. After publishing you'll pick the type (Knowledge / Technical / Use case) and AI will draft an editable brief.
                                            </span>
                                        </span>
                                    </label>
                                    {automatedAssessment && (
                                        <div className="cj-toggle-config">
                                            <button
                                                type="button"
                                                className="cj-secondary-btn"
                                                disabled={isSaving}
                                                onClick={async () => {
                                                    if (isEditMode && editJobId) {
                                                        navigate(`/hr/jobs/${editJobId}/setup/quiz-assessment`);
                                                    } else {
                                                        // Save as draft first to get a job ID, then navigate
                                                        if (!jobTitle.trim()) {
                                                            setTitleError("Job title is required.");
                                                            notify.warning("Please enter a job title before configuring the assessment", 3000);
                                                            setTimeout(() => document.getElementById("cj-title")?.focus(), 50);
                                                            return;
                                                        }
                                                        setTitleError(null);
                                                        setIsSaving(true);
                                                        try {
                                                            const normalizedLocation = normalizeLocationValue(location);
                                                            const savedJob = await addJob({
                                                                title: jobTitle,
                                                                description,
                                                                responsibilities: responsibilities.map(r => r.trim()).filter(Boolean),
                                                                requirements: requirements.map(r => r.trim()).filter(Boolean),
                                                                skills,
                                                                location: normalizedLocation,
                                                                salaryMin: parseSalaryInput(salaryMin),
                                                                salaryMax: parseSalaryInput(salaryMax),
                                                                type: employmentType,
                                                                level: jobLevel,
                                                                industry,
                                                                status: "draft",
                                                                company: "Your Company",
                                                                automatedAssessment,
                                                                automatedInterview,
                                                                applicationDeadline: applicationDeadline || null,
                                                            });
                                                            if (!savedJob?.id) {
                                                                notify.error("Failed to create job draft. Please try again.");
                                                                return;
                                                            }
                                                            notify.success("Job saved as draft!", 2000);
                                                            navigate(`/hr/jobs/${savedJob.id}/setup/quiz-assessment`);
                                                        } catch (error: any) {
                                                            const msg = error?.data?.error || error?.message || "Unknown error";
                                                            notify.error(`Save failed: ${msg}`);
                                                        } finally {
                                                            setIsSaving(false);
                                                        }
                                                    }
                                                }}
                                            >
                                                {isEditMode ? "Configure Quiz Assessment →" : "Set Quiz Assessment →"}
                                            </button>
                                        </div>
                                    )}
                                    <label className={`cj-toggle${automatedInterview ? " is-on" : ""}`}>
                                        <input
                                            type="checkbox"
                                            checked={automatedInterview}
                                            onChange={(e) => setAutomatedInterview(e.target.checked)}
                                            className="cj-toggle-input"
                                        />
                                        <span className="cj-toggle-switch" aria-hidden="true">
                                            <span className="cj-toggle-thumb" />
                                        </span>
                                        <span className="cj-toggle-body">
                                            <span className="cj-toggle-title">Automated interview</span>
                                            <span className="cj-toggle-blurb">
                                                Add an interview stage. You'll write the questions; candidates record one short video answer per question.
                                            </span>
                                        </span>
                                    </label>
                                    {automatedInterview && (
                                        <div className="cj-toggle-config">
                                            <button
                                                type="button"
                                                className="cj-secondary-btn"
                                                disabled={isSaving}
                                                onClick={async () => {
                                                    if (isEditMode && editJobId) {
                                                        navigate(`/hr/jobs/${editJobId}/setup/video-interview`);
                                                    } else {
                                                        if (!jobTitle.trim()) {
                                                            setTitleError("Job title is required.");
                                                            notify.warning("Please enter a job title before configuring the interview", 3000);
                                                            setTimeout(() => document.getElementById("cj-title")?.focus(), 50);
                                                            return;
                                                        }
                                                        setTitleError(null);
                                                        setIsSaving(true);
                                                        try {
                                                            const normalizedLocation = normalizeLocationValue(location);
                                                            const savedJob = await addJob({
                                                                title: jobTitle,
                                                                description,
                                                                responsibilities: responsibilities.map(r => r.trim()).filter(Boolean),
                                                                requirements: requirements.map(r => r.trim()).filter(Boolean),
                                                                skills,
                                                                location: normalizedLocation,
                                                                salaryMin: parseSalaryInput(salaryMin),
                                                                salaryMax: parseSalaryInput(salaryMax),
                                                                type: employmentType,
                                                                level: jobLevel,
                                                                industry,
                                                                status: "draft",
                                                                company: "Your Company",
                                                                automatedAssessment,
                                                                automatedInterview,
                                                                applicationDeadline: applicationDeadline || null,
                                                            });
                                                            if (!savedJob?.id) {
                                                                notify.error("Failed to create job draft. Please try again.");
                                                                return;
                                                            }
                                                            notify.success("Job saved as draft!", 2000);
                                                            navigate(`/hr/jobs/${savedJob.id}/setup/video-interview`);
                                                        } catch (error: any) {
                                                            const msg = error?.data?.error || error?.message || "Unknown error";
                                                            notify.error(`Save failed: ${msg}`);
                                                        } finally {
                                                            setIsSaving(false);
                                                        }
                                                    }
                                                }}
                                            >
                                                {isEditMode ? "Configure Video Interview →" : "Set Video Interview →"}
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </fieldset>

                            <fieldset className="profile-fieldset">
                                <legend>Application deadline</legend>
                                <p className="profile-fieldset-hint">
                                    Set a deadline for accepting applications. After this date, AI screening will run automatically for all applicants.
                                </p>
                                <div className="field">
                                    <label htmlFor="cj-deadline">Deadline date &amp; time</label>
                                    <input
                                        id="cj-deadline"
                                        type="datetime-local"
                                        value={applicationDeadline}
                                        onChange={(e) => setApplicationDeadline(e.target.value)}
                                    />
                                </div>
                                {applicationDeadline && (() => {
                                    const dl = new Date(applicationDeadline);
                                    const now = new Date();
                                    const diffMs = dl.getTime() - now.getTime();
                                    const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
                                    if (diffMs <= 0) {
                                        return <p className="cj-deadline-badge cj-deadline-badge--passed">Deadline passed — auto-screening will trigger</p>;
                                    }
                                    return <p className="cj-deadline-badge cj-deadline-badge--active">{diffDays} day{diffDays !== 1 ? "s" : ""} remaining</p>;
                                })()}
                            </fieldset>

                            <fieldset className="profile-fieldset">
                                <legend>Location & compensation</legend>
                                <p className="profile-fieldset-hint">
                                    Used for discovery filters. Salary range is optional but increases
                                    application rate.
                                </p>
                                <div className="field">
                                    <label htmlFor="cj-location">Location</label>
                                    <input
                                        id="cj-location"
                                        type="text"
                                        value={location}
                                        onChange={(e) => {
                                            setLocationHintTouched(true);
                                            setLocation(e.target.value);
                                        }}
                                        onBlur={() => setLocation(normalizeLocationValue(location))}
                                        placeholder="e.g. Cairo, Egypt — or Remote / Hybrid"
                                        autoComplete="address-level2"
                                    />
                                </div>
                                <div className="edit-profile-two-col">
                                    <div className="field">
                                        <label htmlFor="cj-salary-min">
                                            Salary min{" "}
                                            <span className="cj-optional">(optional)</span>
                                        </label>
                                        <input
                                            id="cj-salary-min"
                                            type="number"
                                            value={salaryMin}
                                            onChange={(e) => {
                                                setSalaryMinHintTouched(true);
                                                setSalaryMin(e.target.value);
                                            }}
                                            min={0}
                                            step={1000}
                                            placeholder="e.g. 15000"
                                            inputMode="numeric"
                                        />
                                    </div>
                                    <div className="field">
                                        <label htmlFor="cj-salary-max">
                                            Salary max{" "}
                                            <span className="cj-optional">(optional)</span>
                                        </label>
                                        <input
                                            id="cj-salary-max"
                                            type="number"
                                            value={salaryMax}
                                            onChange={(e) => {
                                                setSalaryMaxHintTouched(true);
                                                setSalaryMax(e.target.value);
                                            }}
                                            min={0}
                                            step={1000}
                                            placeholder="e.g. 25000"
                                            inputMode="numeric"
                                        />
                                    </div>
                                </div>
                            </fieldset>
                        </div>

                        {/* ── AI assist panel ── */}
                        <div
                            role="tabpanel"
                            id="cj-panel-ai"
                            aria-labelledby="cj-tab-ai"
                            hidden={activeTab !== "ai"}
                        >
                            <div className="profile-card-header">
                                <div>
                                    <h2 className="profile-card-title">AI assist</h2>
                                    <p className="profile-card-subtitle">
                                        Describe the role in a sentence and the assistant will draft the title,
                                        description, responsibilities, requirements, and skills. You can edit
                                        anything afterwards.
                                    </p>
                                </div>
                            </div>

                            <fieldset className="profile-fieldset">
                                <legend>Prompt</legend>
                                <p className="profile-fieldset-hint">
                                    Mention the role, seniority, stack, and work setup for the best result.
                                </p>
                                <div className="field">
                                    <label htmlFor="cj-ai-prompt">Describe the role</label>
                                    <textarea
                                        id="cj-ai-prompt"
                                        value={aiPrompt}
                                        onChange={(e) => setAiPrompt(e.target.value)}
                                        placeholder="e.g. Senior Frontend Developer with React experience for a remote role in fintech"
                                        rows={3}
                                    />
                                </div>
                            </fieldset>

                            <fieldset className="profile-fieldset">
                                <legend>Optional hints</legend>
                                <p className="profile-fieldset-hint">
                                    Override defaults to nudge the draft toward a specific level, type, or
                                    industry.
                                </p>
                                <div className="cj-three-col">
                                    <div className="field">
                                        <label htmlFor="cj-ai-level">Job level</label>
                                        <SelectNative
                                            id="cj-ai-level"
                                            value={jobLevel}
                                            onChange={(e) => {
                                                setJobLevelTouched(true);
                                                setJobLevel(e.target.value);
                                            }}
                                        >
                                            <option value="Entry Level">Entry Level</option>
                                            <option value="Mid-Senior Level">Mid-Senior Level</option>
                                            <option value="Senior Level">Senior Level</option>
                                            <option value="Director">Director</option>
                                            <option value="Executive">Executive</option>
                                        </SelectNative>
                                    </div>
                                    <div className="field">
                                        <label htmlFor="cj-ai-type">Employment type</label>
                                        <SelectNative
                                            id="cj-ai-type"
                                            value={employmentType}
                                            onChange={(e) => {
                                                setEmploymentTypeTouched(true);
                                                setEmploymentType(e.target.value);
                                            }}
                                        >
                                            <option value="Full-time">Full-time</option>
                                            <option value="Part-time">Part-time</option>
                                            <option value="Contract">Contract</option>
                                            <option value="Internship">Internship</option>
                                            <option value="Freelance">Freelance</option>
                                        </SelectNative>
                                    </div>
                                    <div className="field">
                                        <label htmlFor="cj-ai-industry">Industry</label>
                                        <SelectNative
                                            id="cj-ai-industry"
                                            value={industry}
                                            onChange={(e) => {
                                                setIndustryTouched(true);
                                                setIndustry(e.target.value);
                                            }}
                                        >
                                            <option value="Software & Technology">Software & Technology</option>
                                            <option value="Finance">Finance</option>
                                            <option value="Healthcare">Healthcare</option>
                                            <option value="Education">Education</option>
                                            <option value="Retail">Retail</option>
                                        </SelectNative>
                                    </div>
                                </div>
                                <div className="cj-ai-actions">
                                    <p className="cj-ai-note">
                                        {/* Uses Qwen on the server. Provide QWEN_API_KEY in server/.env before
                                        generating. */}
                                    </p>
                                    <motion.button
                                        type="button"
                                        onClick={handleGenerateJob}
                                        disabled={!aiPrompt.trim() || isGenerating}
                                        whileHover={{ y: -1 }}
                                        whileTap={{ scale: 0.98 }}
                                        className="btn auth-primary cj-generate-btn"
                                    >
                                        {isGenerating ? (
                                            <>
                                                <TalentScoutLoader label="Generating draft" size="sm" inline />
                                                <span>Generating...</span>
                                            </>
                                        ) : (
                                            <>
                                                <SparkleIcon size={14} />
                                                <span>{autoFilled ? "Regenerate draft" : "Generate draft"}</span>
                                            </>
                                        )}
                                    </motion.button>
                                </div>
                            </fieldset>
                        </div>

                        <div className="edit-profile-actions cj-actions">
                            <motion.button
                                type="button"
                                onClick={handlePublishJob}
                                disabled={isGenerating || isSaving}
                                whileHover={isSaving ? undefined : { y: -2 }}
                                whileTap={isSaving ? undefined : { scale: 0.98 }}
                                className="btn auth-primary edit-profile-save-btn"
                            >
                                {isSaving ? (
                                    <>
                                        <TalentScoutLoader label="Saving job" size="sm" inline />
                                        <span>Saving...</span>
                                    </>
                                ) : (
                                    <>
                                        <SendIcon />
                                        <span>{isEditMode ? "Update & publish" : "Publish job"}</span>
                                    </>
                                )}
                            </motion.button>
                            <button
                                type="button"
                                onClick={handleSaveDraft}
                                disabled={isGenerating || isSaving}
                                className="cj-secondary-btn"
                            >
                                <SaveIcon />
                                Save as draft
                            </button>
                            <button
                                type="button"
                                onClick={handleCancel}
                                disabled={isSaving}
                                className="edit-profile-cancel-btn"
                            >
                                Cancel
                            </button>
                        </div>
                    </fieldset>
                </form>
            </section>
        </>
    );
}
