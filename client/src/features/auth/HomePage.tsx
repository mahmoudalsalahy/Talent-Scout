import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import PublicFooter from "../../components/PublicFooter";
import cvScreeningImage from "./assets/cv-screening.png";
import hireConfidenceImage from "./assets/hire-confidence.png";
import saveTimeImage from "./assets/save-time.png";

type PlanData = {
  key: string;
  featured: boolean;
  name: string;
  price: string;
  description: string;
  features: string[];
};

function ProductIcon({ type }: { type: string }) {
  if (type === "briefcase") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 7V5.8C9 4.8 9.8 4 10.8 4h2.4c1 0 1.8.8 1.8 1.8V7" />
        <path d="M5.5 7h13A1.5 1.5 0 0 1 20 8.5v9A2.5 2.5 0 0 1 17.5 20h-11A2.5 2.5 0 0 1 4 17.5v-9A1.5 1.5 0 0 1 5.5 7Z" />
        <path d="M4 12.5h16M10 12.5V14h4v-1.5" />
      </svg>
    );
  }

  if (type === "calendar") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7 4v3M17 4v3M5.5 7h13A1.5 1.5 0 0 1 20 8.5v10A1.5 1.5 0 0 1 18.5 20h-13A1.5 1.5 0 0 1 4 18.5v-10A1.5 1.5 0 0 1 5.5 7Z" />
        <path d="M4 11h16M8 15h3M13 15h3" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M10.8 18.2a7.4 7.4 0 1 1 5.3-2.2l3.9 3.9" />
      <path d="m8.5 11.2 2.1 2.1 4.2-4.6" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg
      className="mts-arrow"
      width="16"
      height="16"
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4 10h11M11 6l4 4-4 4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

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

export default function HomePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();

  useEffect(() => {
    const targetId = location.state?.scrollTo as string | undefined;
    if (!targetId) return;

    const section = document.getElementById(targetId);
    if (section) {
      section.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);

  const scrollToSection = (id: string) => {
    const section = document.getElementById(id);
    if (section) {
      section.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const metrics = [
    t("home.metrics.m1", { returnObjects: true }) as { value: string; label: string },
    t("home.metrics.m2", { returnObjects: true }) as { value: string; label: string },
    t("home.metrics.m3", { returnObjects: true }) as { value: string; label: string },
  ];

  const workflowSteps = [
    {
      icon: "briefcase",
      image: saveTimeImage,
      ...(t("home.steps.s1", { returnObjects: true }) as {
        proof: string;
        title: string;
        text: string;
      }),
    },
    {
      icon: "search",
      image: cvScreeningImage,
      ...(t("home.steps.s2", { returnObjects: true }) as {
        proof: string;
        title: string;
        text: string;
      }),
    },
    {
      icon: "calendar",
      image: hireConfidenceImage,
      ...(t("home.steps.s3", { returnObjects: true }) as {
        proof: string;
        title: string;
        text: string;
      }),
    },
  ];

  const recruiterFeatures = t("home.recruiterFeatures", {
    returnObjects: true,
  }) as string[];
  const candidateFeatures = t("home.candidateFeatures", {
    returnObjects: true,
  }) as string[];

  const shortlistRows = [
    {
      initials: "MN",
      name: "Maya N.",
      score: "96",
      meta: workflowSteps[1].proof,
      tone: "strong",
    },
    {
      initials: "AR",
      name: "Amir R.",
      score: "88",
      meta: workflowSteps[2].proof,
      tone: "good",
    },
    {
      initials: "LS",
      name: "Lina S.",
      score: "81",
      meta: workflowSteps[0].proof,
      tone: "steady",
    },
  ];

  const plans: PlanData[] = [
    {
      key: "starter",
      featured: false,
      ...(t("home.plans.starter", { returnObjects: true }) as {
        name: string;
        price: string;
        description: string;
        features: string[];
      }),
    },
    {
      key: "growth",
      featured: true,
      ...(t("home.plans.growth", { returnObjects: true }) as {
        name: string;
        price: string;
        description: string;
        features: string[];
      }),
    },
    {
      key: "enterprise",
      featured: false,
      ...(t("home.plans.enterprise", { returnObjects: true }) as {
        name: string;
        price: string;
        description: string;
        features: string[];
      }),
    },
  ];

  return (
    <div className="mts-landing">
      <section
        className="mts-hero mts-hero--product"
        id="solutions"
        aria-labelledby="landing-title"
      >
        <div className="mts-hero-copy">
          <h1 id="landing-title" className="mts-h1">
            {t("home.heroTitle")} {t("home.heroTitleHighlight")}
          </h1>
          <p className="mts-lede">{t("home.heroCopy")}</p>

          <div className="mts-cta-row mts-hero-actions">
            <button
              type="button"
              className="mts-btn mts-btn-primary"
              onClick={() => navigate("/signup")}
            >
              {t("home.ctaPrimary")}
              <ArrowIcon />
            </button>
            <button
              type="button"
              className="mts-btn mts-btn-secondary"
              onClick={() => scrollToSection("workflow")}
            >
              {t("home.ctaSecondary")}
            </button>
          </div>
        </div>

        <div className="mts-hero-visual" aria-hidden="true">
          <div className="mts-product-window">
            <div className="mts-product-topbar">
              <span className="mts-window-dots">
                <span />
                <span />
                <span />
              </span>
            </div>

            <div className="mts-product-summary">
              <div>
                <p className="mts-product-role">{t("home.shortlistTitle")}</p>
              </div>
              <div className="mts-product-score">
                <strong>96</strong>
                <span>%</span>
              </div>
            </div>

            <ol className="mts-shortlist-preview">
              {shortlistRows.map((row) => (
                <li key={row.name} className={`mts-shortlist-row is-${row.tone}`}>
                  <span className="mts-shortlist-avatar">{row.initials}</span>
                  <span className="mts-shortlist-copy">
                    <strong>{row.name}</strong>
                    <span>{row.meta}</span>
                  </span>
                  <span className="mts-shortlist-score">{row.score}%</span>
                </li>
              ))}
            </ol>

            <div className="mts-product-pipeline">
              {workflowSteps.map((step, index) => (
                <div key={step.title} className="mts-product-stage">
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <strong>{step.title}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="mts-metrics" aria-label="Talent Scout outcomes">
        {metrics.map((metric) => (
          <div key={metric.label} className="mts-metric">
            <strong>{metric.value}</strong>
            <span>{metric.label}</span>
          </div>
        ))}
      </section>

      <section className="mts-section" id="workflow">
        <div className="mts-section-head">
          <h2 className="mts-h2">{t("home.workflowHeading")}</h2>
          <p className="mts-lede">{t("home.workflowBody")}</p>
        </div>

        <div className="mts-step-list">
          {workflowSteps.map((step) => (
            <article key={step.title} className="mts-step">
              <div className="mts-step-media">
                <img src={step.image} alt="" loading="lazy" aria-hidden="true" />
              </div>
              <div className="mts-step-icon">
                <ProductIcon type={step.icon} />
              </div>
              <h3 className="mts-h3">{step.title}</h3>
              <p>{step.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="mts-section" id="for-candidates">
        <div className="mts-section-head">
          <h2 className="mts-h2">{t("home.audienceHeading")}</h2>
        </div>

        <div className="mts-audience-grid">
          <article className="mts-audience-card">
            <h3 className="mts-h3">{t("home.recruiterHeading")}</h3>
            <ul className="mts-feature-list">
              {recruiterFeatures.map((item) => (
                <li key={item}>
                  <CheckIcon />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="mts-audience-actions">
              <button
                type="button"
                className="mts-btn mts-btn-primary"
                onClick={() => navigate("/signup")}
              >
                {t("home.ctaCreate")}
              </button>
              <button
                type="button"
                className="mts-btn mts-btn-secondary"
                onClick={() => navigate("/company-request")}
              >
                {t("home.ctaRequest")}
              </button>
            </div>
          </article>

          <article className="mts-audience-card">
            <h3 className="mts-h3">{t("home.candidateHeading")}</h3>
            <ul className="mts-feature-list">
              {candidateFeatures.map((item) => (
                <li key={item}>
                  <CheckIcon />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="mts-audience-actions">
              <button
                type="button"
                className="mts-btn mts-btn-primary"
                onClick={() => navigate("/signup")}
              >
                {t("home.footerLinks.createAccount")}
              </button>
              <button
                type="button"
                className="mts-btn mts-btn-secondary"
                onClick={() => navigate("/login")}
              >
                {t("home.footerLinks.signIn")}
              </button>
            </div>
          </article>
        </div>
      </section>

      <section className="mts-section" id="pricing">
        <div className="mts-section-head">
          <h2 className="mts-h2">{t("home.plansHeading")}</h2>
          <p className="mts-lede">{t("home.plansBody")}</p>
        </div>

        <div className="mts-plan-grid">
          {plans.map((plan) => (
            <article
              key={plan.key}
              className={`mts-plan ${plan.featured ? "mts-plan--featured" : ""}`}
            >
              <h3>{plan.name}</h3>
              <p className="mts-plan-price">{plan.price}</p>
              <p className="mts-plan-desc">{plan.description}</p>
              <ul className="mts-feature-list">
                {plan.features.map((feature) => (
                  <li key={feature}>
                    <CheckIcon />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>

        <div className="mts-final-cta">
          <div>
            <h2>{t("home.ctaHeading")}</h2>
            <p>{t("home.ctaBody")}</p>
          </div>
          <div className="mts-cta-row">
            <button
              type="button"
              className="mts-btn mts-btn-primary mts-btn--auto"
              onClick={() => navigate("/signup")}
            >
              {t("home.ctaCreate")}
              <ArrowIcon />
            </button>
            <button
              type="button"
              className="mts-btn mts-btn-secondary"
              onClick={() => navigate("/company-request")}
            >
              {t("home.ctaRequest")}
            </button>
          </div>
        </div>
      </section>

      <PublicFooter />
    </div>
  );
}
