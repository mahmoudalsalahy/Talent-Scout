import { motion } from "framer-motion";
import "./CandidateFeedbackPage.css";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface FeedbackData {
  jobTitle: string;
  matchLevel: "Strong Match" | "Moderate Match" | "Needs Development";
  skillsFound: string[];
  skillsToImprove: string[];
  strengths: string[];
  suggestions: string[];
  /** Present only for recruiter-shared token links; omitted for the in-app view. */
  createdAt?: string;
  expiresAt?: string;
}

/* ------------------------------------------------------------------ */
/*  Inline SVG icons                                                   */
/* ------------------------------------------------------------------ */

function CheckCircleIcon() {
  return (
    <svg className="cfb-section-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <path d="M22 4 12 14.01l-3-3" />
    </svg>
  );
}

function TrendUpIcon() {
  return (
    <svg className="cfb-section-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
      <polyline points="17 6 23 6 23 12" />
    </svg>
  );
}

function RocketIcon() {
  return (
    <svg className="cfb-section-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" />
      <path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" />
      <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0" />
      <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" />
    </svg>
  );
}

function HeartIcon() {
  return (
    <svg className="cfb-section-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
    </svg>
  );
}

function ShieldOffIcon() {
  return (
    <svg className="cfb-error-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 2.8 1.6 5.6 4 7.5" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg className="cfb-section-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}

function BookIcon() {
  return (
    <svg className="cfb-tip-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/*  Human-friendly copy based on match level                           */
/* ------------------------------------------------------------------ */

function getGreeting(matchLevel: FeedbackData["matchLevel"]): { title: string; message: string } {
  switch (matchLevel) {
    case "Strong Match":
      return {
        title: "Great news! You're a strong match 🎉",
        message:
          "Your profile closely aligns with what this role requires. You've clearly built a solid foundation of relevant skills — keep it up! Here's a detailed look at how your background fits.",
      };
    case "Moderate Match":
      return {
        title: "You're on the right track! 💪",
        message:
          "Your profile shows real potential for this role. You already have several key skills, and with a bit of focused growth in a few areas, you could become an even stronger candidate. Here's what stood out and where you can level up.",
      };
    case "Needs Development":
      return {
        title: "Thank you for applying 🌱",
        message:
          "We appreciate your interest in this position. While there's a gap between your current profile and this particular role, that's completely normal — every expert started somewhere. Here's a roadmap of skills to focus on so you can come back even stronger.",
      };
    default:
      return {
        title: "Here's your feedback",
        message: "Thank you for applying. Here's a breakdown of how your profile matched this role.",
      };
  }
}

function getSkillsFoundMessage(count: number): string {
  if (count >= 5) return "Impressive! We identified a strong set of relevant skills from your profile:";
  if (count >= 3) return "Nice — we found several key skills that match what this role needs:";
  if (count >= 1) return "We spotted some relevant skills in your background:";
  return "";
}

function getSkillsToImproveMessage(count: number, matchLevel: FeedbackData["matchLevel"]): string {
  if (matchLevel === "Strong Match") {
    return "These would take you from great to outstanding — consider exploring them when you get the chance:";
  }
  if (count >= 4) {
    return "These are the key skills this role focuses on. Don't feel overwhelmed — pick one or two to start with and build from there:";
  }
  return "Strengthening these areas would significantly boost your fit for similar roles in the future:";
}

function getClosingMessage(matchLevel: FeedbackData["matchLevel"]): string {
  switch (matchLevel) {
    case "Strong Match":
      return "You're in a great position. Keep building on your strengths, and don't hesitate to apply for similar roles — your profile stands out.";
    case "Moderate Match":
      return "You have a solid foundation to build on. Focus on one skill at a time, and you'll see real progress. The best candidates are the ones who keep growing.";
    case "Needs Development":
      return "Every career is a journey, not a race. Use this feedback as a guide, invest time in learning, and revisit similar opportunities when you're ready. We're rooting for you!";
    default:
      return "We wish you all the best in your career journey.";
  }
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function matchBadgeClass(level: FeedbackData["matchLevel"]): string {
  switch (level) {
    case "Strong Match":
      return "cfb-match-badge--strong";
    case "Moderate Match":
      return "cfb-match-badge--moderate";
    case "Needs Development":
      return "cfb-match-badge--needs";
    default:
      return "cfb-match-badge--moderate";
  }
}

function formatExpiry(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

/* ------------------------------------------------------------------ */
/*  Framer-motion presets                                              */
/* ------------------------------------------------------------------ */

const fadeUp = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
};

const stagger = {
  animate: { transition: { staggerChildren: 0.12 } },
};

/* ------------------------------------------------------------------ */
/*  Shared brand header + loading / error states                       */
/* ------------------------------------------------------------------ */

function FeedbackBrand() {
  return (
    <div className="cfb-brand">
      <img className="cfb-brand-logo" src="/brand-logo.png" alt="" aria-hidden="true" />
      <span className="cfb-brand-name">Talent Scout</span>
    </div>
  );
}

export function FeedbackLoading() {
  return (
    <div className="cfb-page">
      <FeedbackBrand />
      <div className="cfb-card">
        <div className="cfb-loading" role="status" aria-live="polite">
          <div className="cfb-spinner" aria-hidden="true" />
          <span className="cfb-loading-text">Loading your feedback…</span>
        </div>
      </div>
    </div>
  );
}

export function FeedbackError({ message }: { message?: string }) {
  return (
    <div className="cfb-page">
      <FeedbackBrand />
      <div className="cfb-card">
        <div className="cfb-error" role="alert">
          <ShieldOffIcon />
          <h2 className="cfb-error-title">Feedback unavailable</h2>
          <p className="cfb-error-text">
            {message ||
              "This feedback isn't available yet or the link has expired. If you believe this is a mistake, please contact the hiring team."}
          </p>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Success view — reused by the public token page and the in-app view */
/* ------------------------------------------------------------------ */

export default function FeedbackView({ data }: { data: FeedbackData }) {
  const greeting = getGreeting(data.matchLevel);

  return (
    <div className="cfb-page">
      <FeedbackBrand />

      <motion.div className="cfb-card" variants={stagger} initial="initial" animate="animate">
        {/* Header with warm greeting */}
        <motion.div className="cfb-header" variants={fadeUp} transition={{ duration: 0.45, ease: "easeOut" }}>
          <p className="cfb-eyebrow">Application Feedback</p>
          <h1 className="cfb-job-title">{data.jobTitle}</h1>
          <span className={`cfb-match-badge ${matchBadgeClass(data.matchLevel)}`}>{data.matchLevel}</span>
        </motion.div>

        {/* Warm personal message */}
        <motion.div className="cfb-greeting" variants={fadeUp} transition={{ duration: 0.4, ease: "easeOut" }}>
          <h2 className="cfb-greeting-title">{greeting.title}</h2>
          <p className="cfb-greeting-text">{greeting.message}</p>
        </motion.div>

        {/* Skills found */}
        {data.skillsFound.length > 0 && (
          <motion.section className="cfb-section" variants={fadeUp} transition={{ duration: 0.4, ease: "easeOut" }}>
            <h2 className="cfb-section-title">
              <CheckCircleIcon />
              What stood out
            </h2>
            <p className="cfb-section-desc">{getSkillsFoundMessage(data.skillsFound.length)}</p>
            <div className="cfb-tags">
              {data.skillsFound.map((skill) => (
                <span className="cfb-tag cfb-tag--found" key={skill}>{skill}</span>
              ))}
            </div>
          </motion.section>
        )}

        {/* AI-generated strengths / highlights */}
        {data.strengths && data.strengths.length > 0 && (
          <motion.section className="cfb-section" variants={fadeUp} transition={{ duration: 0.4, ease: "easeOut" }}>
            <h2 className="cfb-section-title">
              <StarIcon />
              Your highlights
            </h2>
            <p className="cfb-section-desc">Here's what our analysis highlighted about your profile for this role:</p>
            <ul className="cfb-strengths">
              {data.strengths.map((s, i) => (
                <li className="cfb-strength" key={i}>
                  <span className="cfb-strength-bullet" aria-hidden="true">✦</span>
                  <span className="cfb-strength-text">{s}</span>
                </li>
              ))}
            </ul>
          </motion.section>
        )}

        {/* Skills to improve */}
        {data.skillsToImprove.length > 0 && (
          <motion.section className="cfb-section" variants={fadeUp} transition={{ duration: 0.4, ease: "easeOut" }}>
            <h2 className="cfb-section-title">
              <TrendUpIcon />
              Growth opportunities
            </h2>
            <p className="cfb-section-desc">{getSkillsToImproveMessage(data.skillsToImprove.length, data.matchLevel)}</p>
            <div className="cfb-tags">
              {data.skillsToImprove.map((skill) => (
                <span className="cfb-tag cfb-tag--improve" key={skill}>{skill}</span>
              ))}
            </div>
            <div className="cfb-tip">
              <BookIcon />
              <span className="cfb-tip-text">
                <strong>Tip:</strong> Free resources like Coursera, freeCodeCamp, and YouTube tutorials are great places to start learning these skills.
              </span>
            </div>
          </motion.section>
        )}

        {/* Suggestions */}
        {data.suggestions.length > 0 && (
          <motion.section className="cfb-section" variants={fadeUp} transition={{ duration: 0.4, ease: "easeOut" }}>
            <h2 className="cfb-section-title">
              <RocketIcon />
              How to level up
            </h2>
            <p className="cfb-section-desc">Here are some specific things you can work on to strengthen your profile for roles like this:</p>
            <ul className="cfb-suggestions">
              {data.suggestions.map((s, i) => (
                <li className="cfb-suggestion" key={i}>
                  <span className="cfb-suggestion-number" aria-hidden="true">{i + 1}</span>
                  <span className="cfb-suggestion-text">{s}</span>
                </li>
              ))}
            </ul>
          </motion.section>
        )}

        {/* Encouraging closing */}
        <motion.div className="cfb-closing" variants={fadeUp} transition={{ duration: 0.4, ease: "easeOut" }}>
          <HeartIcon />
          <p className="cfb-closing-text">{getClosingMessage(data.matchLevel)}</p>
        </motion.div>

        {/* Footer */}
        <motion.div variants={fadeUp} transition={{ duration: 0.35, ease: "easeOut" }}>
          <hr className="cfb-divider" />
          <footer className="cfb-footer">
            <p className="cfb-footer-line">This feedback was generated by Talent Scout AI to help you in your career journey.</p>
            {data.expiresAt && (
              <p className="cfb-footer-line">This link expires on {formatExpiry(data.expiresAt)}.</p>
            )}
          </footer>
        </motion.div>
      </motion.div>
    </div>
  );
}
