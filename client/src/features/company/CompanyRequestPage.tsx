import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { apiFetch } from "../../services/api";
import AnimatedNotification, {
  useNotification,
} from "../../components/AnimatedNotification";
import { TalentScoutLoader } from "../../components/Feedback";
import PublicFooter from "../../components/PublicFooter";
import "./CompanyRequestPage.css";

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M4.5 10.5l3.5 3.5 7.5-8"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function CompanyRequestPage() {
  const navigate = useNavigate();
  const { notification, notify, hideNotification } = useNotification();
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    companyName: "",
    website: "",
    industry: "",
    requesterName: "",
    requesterEmail: "",
    domains: "",
  });

  const onChange =
    (key: keyof typeof form) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setForm((prev) => ({ ...prev, [key]: event.target.value }));
    };

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (
      !form.companyName.trim() ||
      !form.requesterName.trim() ||
      !form.requesterEmail.trim() ||
      !form.domains.trim()
    ) {
      notify.warning("Please fill all required fields");
      return;
    }

    setBusy(true);

    try {
      await apiFetch("/api/company-requests", {
        method: "POST",
        body: JSON.stringify({
          companyName: form.companyName,
          website: form.website,
          industry: form.industry,
          requesterName: form.requesterName,
          requesterEmail: form.requesterEmail,
          domains: form.domains,
        }),
      });

      notify.success(
        "Company request submitted successfully! An admin will review it shortly.",
        4000
      );
      setForm({
        companyName: "",
        website: "",
        industry: "",
        requesterName: "",
        requesterEmail: "",
        domains: "",
      });
      setTimeout(() => navigate("/signup"), 1500);
    } catch (error: any) {
      notify.error(error.message || "Failed to submit company request");
    } finally {
      setBusy(false);
    }
  };

  const reviewNotes = [
    "We verify the company details and website you share.",
    "Approved work domains become available during recruiter signup.",
    "Your team can return to signup once the company is approved.",
  ];

  const formRequirements = [
    "A company name people recognize",
    "A public website, if one is available",
    "The work email domains your recruiters use",
  ];

  return (
    <>
      <AnimatedNotification
        show={notification.show}
        type={notification.type}
        message={notification.message}
        onClose={hideNotification}
        duration={notification.duration}
      />

      <div className="mts-landing mts-company-request-page">
        <section
          id="company-request-page"
          className="mts-company-request"
          aria-labelledby="company-request-title"
        >
          <motion.div
            className="mts-company-request-shell"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
          >
            {/* ── Copy column ── */}
            <aside className="mts-company-request-copy">
              <span className="co-req-eyebrow">Company Onboarding</span>
              <h1 id="company-request-title" className="mts-h1">
                Let's get your company added.
              </h1>
              <p className="mts-lede">
                Tell us who you are hiring for. We will review the details and
                make the company available for recruiter signup when everything
                checks out.
              </p>

              <div className="mts-company-proof" aria-label="Approval flow">
                {reviewNotes.map((step) => (
                  <div key={step} className="mts-company-proof-row">
                    <CheckIcon />
                    <p>{step}</p>
                  </div>
                ))}
              </div>
            </aside>

            {/* ── Form card ── */}
            <div className="mts-company-request-card">
              <div className="mts-company-request-card-head">
                <h2>Tell us about the company.</h2>
                <p>
                  A few clear details help us match recruiters to the right
                  organization and keep company access controlled.
                </p>
              </div>

              {/* Requirements banner */}
              <div className="mts-company-requirements">
                <p>What helps the review</p>
                <ul aria-label="Helpful details">
                  {formRequirements.map((item) => (
                    <li key={item}>
                      <CheckIcon />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              <form className="mts-form mts-company-form" onSubmit={onSubmit}>
                <div className="mts-field">
                  <label className="mts-label" htmlFor="company-name">
                    Company name <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="company-name"
                    className="mts-input"
                    value={form.companyName}
                    onChange={onChange("companyName")}
                    autoComplete="organization"
                    placeholder="Acme Talent Group"
                    required
                  />
                  <p className="mts-field-hint">
                    Use the name your team uses publicly or on job posts.
                  </p>
                </div>

                <div className="mts-grid-2">
                  <div className="mts-field">
                    <label className="mts-label" htmlFor="company-website">
                      Website
                    </label>
                    <input
                      id="company-website"
                      className="mts-input"
                      type="url"
                      value={form.website}
                      onChange={onChange("website")}
                      autoComplete="url"
                      placeholder="https://example.com"
                    />
                  </div>

                  <div className="mts-field">
                    <label className="mts-label" htmlFor="company-industry">
                      Industry
                    </label>
                    <input
                      id="company-industry"
                      className="mts-input"
                      value={form.industry}
                      onChange={onChange("industry")}
                      placeholder="Technology, finance, healthcare"
                    />
                  </div>
                </div>

                <div className="mts-grid-2">
                  <div className="mts-field">
                    <label className="mts-label" htmlFor="requester-name">
                      Requester name <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="requester-name"
                      className="mts-input"
                      value={form.requesterName}
                      onChange={onChange("requesterName")}
                      autoComplete="name"
                      placeholder="Your full name"
                      required
                    />
                  </div>

                  <div className="mts-field">
                    <label className="mts-label" htmlFor="requester-email">
                      Requester email <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="requester-email"
                      className="mts-input"
                      type="email"
                      value={form.requesterEmail}
                      onChange={onChange("requesterEmail")}
                      autoComplete="email"
                      inputMode="email"
                      placeholder="name@company.com"
                      required
                    />
                  </div>
                </div>

                <div className="mts-field">
                  <label className="mts-label" htmlFor="company-domains">
                    Approved email domains <span aria-hidden="true">*</span>
                  </label>
                  <textarea
                    id="company-domains"
                    className="mts-textarea mts-company-domains"
                    value={form.domains}
                    onChange={onChange("domains")}
                    placeholder="example.com, careers.example.com"
                    rows={4}
                    aria-describedby="company-domains-help"
                    required
                  />
                  <p className="mts-field-hint" id="company-domains-help">
                    Add domains like company.com or careers.company.com. Separate
                    multiple domains with commas.
                  </p>
                </div>

                <div className="mts-company-form-actions">
                  <button
                    type="submit"
                    className="mts-btn mts-btn-primary"
                    disabled={busy}
                    aria-busy={busy}
                  >
                    {busy ? (
                      <>
                        <TalentScoutLoader
                          label="Submitting company request"
                          size="sm"
                          inline
                        />
                        <span>Submitting request...</span>
                      </>
                    ) : (
                      "Submit request"
                    )}
                  </button>
                  <button
                    type="button"
                    className="mts-btn mts-btn-secondary"
                    onClick={() => navigate("/signup")}
                  >
                    Back to signup
                  </button>
                </div>
              </form>
            </div>
          </motion.div>
        </section>

        <PublicFooter />
      </div>
    </>
  );
}
