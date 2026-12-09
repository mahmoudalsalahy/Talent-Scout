import React, { useState } from "react";
import { motion } from "framer-motion";
import { useNavigate, useSearchParams } from "react-router-dom";
import { FeedbackNotice, TalentScoutLoader } from "../../../components/Feedback";
import { SelectNative } from "@/components/ui/select-native";
import { authStorage } from "../../../config/authStorage";
import { apiFetch } from "../../../services/api";
import { CvUpload } from "@/components/ui/cv-upload";

type ApplicantForm = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  githubUrl: string;
  gender: string;
  degree: string;
};

function buildInitialForm(): ApplicantForm {
  const userData = authStorage.getUser();
  const applicant = userData?.applicant || {};
  return {
    firstName: applicant.first_name || "",
    lastName: applicant.last_name || "",
    email: userData?.email || "",
    phone: applicant.phone || "",
    githubUrl: "",
    gender: applicant.gender || "",
    degree: applicant.degree || "",
  };
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}


export default function ApplicantScreeningPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const jobPostId = searchParams.get("jobPostId") || searchParams.get("job");
  const linkedJobPostId = jobPostId && isUuid(jobPostId) ? jobPostId : null;
  const userData = authStorage.getUser();
  const applicant = userData?.applicant || {};
  const profileCvName = applicant.resume_original_name || applicant.resumeOriginalName || applicant.resume_storage_path || "";
  const hasProfileCv = Boolean(applicant.resume_storage_path || applicant.resumeStoragePath || applicant.resume_url);

  const [form, setForm] = useState<ApplicantForm>(() => buildInitialForm());
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onChange = (key: keyof ApplicantForm) => (event: React.ChangeEvent<HTMLInputElement>) => {
    setForm((prev) => ({ ...prev, [key]: event.target.value }));
  };

  const removeFile = () => setCvFile(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setDone(false);

    if (
      !form.firstName.trim() ||
      !form.lastName.trim() ||
      !form.email.trim() ||
      !form.phone.trim() ||
      !form.gender.trim() ||
      !form.degree.trim()
    ) {
      setError("Please complete all required fields before submitting.");
      return;
    }

    if (!cvFile && !hasProfileCv) {
      setError("Please attach a CV file or upload a main CV in your profile first.");
      return;
    }

    setLoading(true);
    try {
      const formData = new FormData();
      Object.entries(form).forEach(([key, value]) => formData.append(key, value));
      if (cvFile) formData.append("cv", cvFile);
      else formData.append("useProfileCv", "true");
      if (linkedJobPostId) formData.append("jobPostId", linkedJobPostId);
      else if (jobPostId) {
        setError("The selected job reference is invalid. Please reopen the job application page from the job listing.");
        setLoading(false);
        return;
      }

      await apiFetch("/api/applicants", { method: "POST", body: formData });

      setDone(true);
      setForm(buildInitialForm());
      setCvFile(null);
    } catch (submitError: any) {
      setError(submitError.message || "Failed to submit application.");
    } finally {
      setLoading(false);
    }
  };

  const cvStatusLabel = cvFile ? "Custom CV" : hasProfileCv ? "Profile CV" : "Missing";
  const submitStatusLabel = loading ? "Submitting" : done ? "Submitted" : "Ready";

  return (
    <section className="page applicant-screening-page screening-page-top">
      <div className="profile-root screening-profile-page">
        <div className="profile-header screening-profile-header">
          <div className="profile-header-copy">
            <p className="eyebrow">Application Intake</p>
            <h1 className="profile-title">Applicant Screening</h1>
            <p className="profile-subtitle">
              Submit your profile and CV for AI-assisted screening. Keep your details accurate for
              better matching quality.
            </p>
          </div>

          <div className="screening-profile-header-side">
            <div className="profile-stats-group" aria-label="Application overview">
              <div>
                <div
                  className="profile-stats-value screening-profile-stat-text"
                  title={linkedJobPostId ? "Linked to job post" : "No job linked"}
                >
                  {linkedJobPostId ? "Linked" : "None"}
                </div>
                <div className="profile-stats-label">Job reference</div>
              </div>
              <div>
                <div className="profile-stats-value screening-profile-stat-text">
                  {cvStatusLabel}
                </div>
                <div className="profile-stats-label">CV file</div>
              </div>
              <div>
                <div className="profile-stats-value screening-profile-stat-text">
                  {submitStatusLabel}
                </div>
                <div className="profile-stats-label">Status</div>
              </div>
            </div>

            <motion.button
              className="btn cta secondary screening-back-btn"
              type="button"
              onClick={() => navigate("/applicant/jobs")}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
            >
              Return to Jobs
            </motion.button>
          </div>
        </div>

        <form className="profile-grid screening-profile-grid" onSubmit={submit}>
          {/* ── CV upload card ── */}
          <motion.div
            className="glass profile-card screening-profile-card screening-profile-card--full"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
          >
            <div className="profile-card-header">
              <div>
                <span className="profile-card-kicker">Step 1</span>
                <h2 className="profile-card-title">Choose application CV</h2>
              </div>
            </div>

            <div className="screening-card-body">
              <CvUpload
                localFile={cvFile}
                profileFallback={!cvFile && hasProfileCv ? (profileCvName || "Main profile CV") : undefined}
                busy={loading}
                onFile={(file) => { setCvFile(file); setError(null); }}
                onRemove={cvFile ? removeFile : undefined}
                disabled={loading}
              />
              {!cvFile && !hasProfileCv && (
                <FeedbackNotice tone="info" title="No profile CV found">
                  Upload a CV here for this application, or add a main CV from your profile first.
                </FeedbackNotice>
              )}
            </div>
          </motion.div>

          {/* ── Personal info card ── */}
          <motion.div
            className="glass profile-card screening-profile-card screening-profile-card--full"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.05 }}
          >
            <div className="profile-card-header">
              <div>
                <span className="profile-card-kicker">Step 2</span>
                <h2 className="profile-card-title">Your details</h2>
              </div>
            </div>

            <div className="screening-card-body">
              <div className="applicant-screening-grid">
                <div className="field applicant-screening-field">
                  <label htmlFor="applicant-first-name">First Name</label>
                  <input
                    id="applicant-first-name"
                    value={form.firstName}
                    onChange={onChange("firstName")}
                    autoComplete="given-name"
                    placeholder="Enter your first name"
                    required
                  />
                </div>

                <div className="field applicant-screening-field">
                  <label htmlFor="applicant-last-name">Last Name</label>
                  <input
                    id="applicant-last-name"
                    value={form.lastName}
                    onChange={onChange("lastName")}
                    autoComplete="family-name"
                    placeholder="Enter your last name"
                    required
                  />
                </div>
              </div>

              <div className="field applicant-screening-field">
                <label htmlFor="applicant-email">Email Address</label>
                <input
                  id="applicant-email"
                  type="email"
                  value={form.email}
                  onChange={onChange("email")}
                  autoComplete="email"
                  placeholder="name@example.com"
                  required
                />
              </div>

              <div className="field applicant-screening-field">
                <label htmlFor="applicant-phone">Phone Number</label>
                <input
                  id="applicant-phone"
                  type="tel"
                  value={form.phone}
                  onChange={onChange("phone")}
                  autoComplete="tel"
                  placeholder="Enter phone number"
                  required
                />
              </div>

              <div className="applicant-screening-grid">
                <div className="field applicant-screening-field">
                  <label htmlFor="applicant-gender">Gender</label>
                  <SelectNative
                    id="applicant-gender"
                    value={form.gender}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, gender: event.target.value }))
                    }
                    required
                  >
                    <option value="">Select...</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                  </SelectNative>
                </div>

                <div className="field applicant-screening-field">
                  <label htmlFor="applicant-degree">Degree / Education</label>
                  <input
                    id="applicant-degree"
                    value={form.degree}
                    onChange={onChange("degree")}
                    placeholder="B.Sc. Computer Science"
                    required
                  />
                </div>
              </div>

              <div className="field applicant-screening-field">
                <label htmlFor="applicant-github">GitHub URL (optional)</label>
                <input
                  id="applicant-github"
                  type="url"
                  value={form.githubUrl}
                  onChange={onChange("githubUrl")}
                  placeholder="https://github.com/username"
                />
              </div>
            </div>
          </motion.div>

          {/* ── Tips card ── */}
          <motion.div
            className="glass profile-card screening-profile-card"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.08 }}
          >
            <div className="profile-card-header">
              <div>
                <span className="profile-card-kicker">Tips</span>
                <h2 className="profile-card-title">Before you submit</h2>
              </div>
            </div>

            <div className="screening-card-body">
              <ul className="applicant-screening-tips">
                <li>Use a CV with clear section titles and updated contact info.</li>
                <li>Add your strongest technical stack and measurable outcomes.</li>
                <li>Include your GitHub profile if you have public project work.</li>
                <li>Double-check email and phone number for interview communication.</li>
              </ul>
            </div>
          </motion.div>

          {/* ── Submit card ── */}
          <motion.div
            className="glass profile-card screening-profile-card"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.1 }}
          >
            <div className="profile-card-header">
              <div>
                <span className="profile-card-kicker">Step 3</span>
                <h2 className="profile-card-title">Submit application</h2>
              </div>
              <motion.button
                whileHover={loading ? {} : { y: -2 }}
                whileTap={loading ? {} : { scale: 0.98 }}
                type="submit"
                className="btn auth-primary sp-run-btn"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <TalentScoutLoader label="Submitting application" size="sm" inline />
                    <span>Submitting...</span>
                  </>
                ) : "Submit Application"}
              </motion.button>
            </div>

            <div className="screening-card-body">
              {error && (
                <FeedbackNotice tone="error">
                  {error}
                </FeedbackNotice>
              )}
              {done && (
                <div
                  className="applicant-screening-message success"
                  role="status"
                >
                  Application submitted successfully.
                </div>
              )}
              {!error && !done && (
                <div className="screening-run-hint">
                  {cvFile
                    ? "Your CV is attached. Review your details, then submit when ready."
                    : "Attach your CV and complete the required fields to enable submission."}
                </div>
              )}
            </div>
          </motion.div>
        </form>
      </div>
    </section>
  );
}
