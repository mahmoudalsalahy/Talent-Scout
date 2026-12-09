import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { FeedbackNotice, LoadingState, TalentScoutLoader } from "../../../components/Feedback";
import { SelectNative } from "@/components/ui/select-native";
import {
  createInterviewAiJob,
  fetchInterviewAiJobs,
  type InterviewAiJob,
} from "../../../services/interviewAi.service";

const starterQuestions = [
  "Tell us about your background and why it fits this role.",
  "Walk through a project that shows your strongest work.",
  "Why do you want this job, and what would make you effective here?",
];

export default function InterviewAiJobsPage() {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState<InterviewAiJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Form state
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");
  const [salary, setSalary] = useState("");
  const [jobType, setJobType] = useState("Full-time");
  const [skills, setSkills] = useState("");
  const [requirements, setRequirements] = useState("");
  const [description, setDescription] = useState("");
  const [questions, setQuestions] = useState<string[]>([...starterQuestions]);

  useEffect(() => {
    loadJobs();
  }, []);

  async function loadJobs() {
    setLoading(true);
    try {
      const data = await fetchInterviewAiJobs();
      setJobs(data.jobs || []);
    } catch (err: any) {
      // 503 = interview engine offline
      if (err?.status === 503) {
        setError("Interview AI Engine is offline. Start it with npm run dev:full.");
      } else {
        setError(err?.message || "Failed to load jobs.");
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateJob(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!title.trim() || !company.trim() || !description.trim()) {
      setError("Title, company, and description are required.");
      return;
    }

    const salaryNum = Number(salary);
    if (!Number.isFinite(salaryNum) || salaryNum <= 0) {
      setError("Salary must be a valid positive number.");
      return;
    }

    if (questions.some((q) => !q.trim())) {
      setError("All interview questions must be filled in.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createInterviewAiJob({
        title: title.trim(),
        description: description.trim(),
        salary: salaryNum,
        company: company.trim(),
        job_type: jobType,
        skills: skills.trim(),
        requirements: requirements.trim(),
        questions: questions.map((q) => ({ question: q.trim() })),
      });
      setJobs((prev) => [created, ...prev]);
      setSuccess(`Job "${created.title}" created successfully!`);
      setTitle("");
      setCompany("");
      setSalary("");
      setSkills("");
      setRequirements("");
      setDescription("");
      setQuestions([...starterQuestions]);
    } catch (err: any) {
      setError(err?.message || "Failed to create job.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="page interview-page">
      <div className="glass interview-shell">
        <div className="interview-header">
          <div>
            <p className="eyebrow">Interview AI</p>
            <h1 className="interview-title">Video Interview Jobs</h1>
            <p className="interview-subtitle">
              Create interview roles with video questions. Candidates will record
              answers that are analyzed by AI.
            </p>
          </div>
        </div>

        {error && (
          <FeedbackNotice tone="error">
            {error}
          </FeedbackNotice>
        )}
        {success && (
          <FeedbackNotice tone="success" title="Interview job created">
            {success}
          </FeedbackNotice>
        )}

        {/* ── Create Job Form ── */}
        <form className="interview-form" onSubmit={handleCreateJob}>
          <h2 style={{ marginBottom: "1rem", fontSize: "1.15rem", fontWeight: 600 }}>
            Create Interview Job
          </h2>
          <div className="interview-form-grid">
            <label className="interview-field">
              <span className="interview-field-label">Job Title</span>
              <input
                type="text"
                className="interview-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Machine Learning Engineer"
                required
              />
            </label>
            <label className="interview-field">
              <span className="interview-field-label">Company</span>
              <input
                type="text"
                className="interview-input"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Northwind Labs"
                required
              />
            </label>
            <label className="interview-field">
              <span className="interview-field-label">Salary</span>
              <input
                type="number"
                className="interview-input"
                value={salary}
                onChange={(e) => setSalary(e.target.value)}
                placeholder="18000"
                required
              />
            </label>
            <label className="interview-field">
              <span className="interview-field-label">Job Type</span>
              <SelectNative
                className="interview-input"
                value={jobType}
                onChange={(e) => setJobType(e.target.value)}
              >
                <option value="Full-time">Full-time</option>
                <option value="Part-time">Part-time</option>
                <option value="Internship">Internship</option>
              </SelectNative>
            </label>
            <label className="interview-field interview-field--wide">
              <span className="interview-field-label">Description</span>
              <textarea
                className="interview-input interview-textarea"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the role and ideal candidate..."
                rows={3}
                required
              />
            </label>
            <label className="interview-field">
              <span className="interview-field-label">Skills</span>
              <input
                type="text"
                className="interview-input"
                value={skills}
                onChange={(e) => setSkills(e.target.value)}
                placeholder="Python, React, NLP"
              />
            </label>
            <label className="interview-field">
              <span className="interview-field-label">Requirements</span>
              <input
                type="text"
                className="interview-input"
                value={requirements}
                onChange={(e) => setRequirements(e.target.value)}
                placeholder="3+ years experience..."
              />
            </label>
          </div>

          <h3 style={{ margin: "1.5rem 0 0.75rem", fontSize: "1rem", fontWeight: 600 }}>
            Interview Questions ({questions.length})
          </h3>
          {questions.map((q, i) => (
            <label key={i} className="interview-field" style={{ marginBottom: "0.5rem" }}>
              <span className="interview-field-label">Question {i + 1}</span>
              <textarea
                className="interview-input interview-textarea"
                value={q}
                onChange={(e) => {
                  const updated = [...questions];
                  updated[i] = e.target.value;
                  setQuestions(updated);
                }}
                rows={2}
              />
            </label>
          ))}

          <button
            type="submit"
            className="btn cta primary interview-submit-btn"
            disabled={submitting}
          >
            {submitting ? (
              <>
                <TalentScoutLoader label="Creating interview job" size="sm" inline />
                <span>Creating...</span>
              </>
            ) : "Publish Interview Job"}
          </button>
        </form>

        {/* ── Jobs List ── */}
        <div className="interview-history">
          <h2 className="interview-history-title">Interview Jobs</h2>
          {loading && <LoadingState label="Loading interview jobs..." compact />}
          {!loading && jobs.length === 0 && (
            <div className="interview-empty">No interview jobs yet. Create one above.</div>
          )}
          {!loading && jobs.length > 0 && (
            <div className="interview-list">
              {jobs.map((job) => (
                <div
                  key={job.id}
                  className="interview-card"
                  style={{ cursor: "pointer" }}
                  onClick={() => navigate(`/hr/interview-ai/jobs/${job.id}/results`)}
                >
                  <div className="interview-card-header">
                    <span className="interview-card-format">{job.title}</span>
                    <span className="interview-badge interview-badge--active">
                      {job.job_type}
                    </span>
                  </div>
                  <div className="interview-card-details">
                    <div className="interview-card-detail">
                      <span>Company</span>
                      <span>{job.company}</span>
                    </div>
                    <div className="interview-card-detail">
                      <span>Salary</span>
                      <span>
                        {typeof job.salary === "number"
                          ? job.salary.toLocaleString()
                          : job.salary}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
