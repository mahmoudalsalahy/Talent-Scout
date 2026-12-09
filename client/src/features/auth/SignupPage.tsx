import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { UserRole } from "@talentscout/shared";
import { apiFetch } from "../../services/api";
import { authStorage } from "../../config/authStorage";
import { getDefaultRouteForRole } from "../../config/roles";
import AnimatedNotification, {
  useNotification,
} from "../../components/AnimatedNotification";
import { TalentScoutLoader } from "../../components/Feedback";

type CompanyOption = { id: string; name: string; domains: string[] };

const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$/;

function EyeIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M2 12C3.7 8.7 7.4 6.5 12 6.5C16.6 6.5 20.3 8.7 22 12C20.3 15.3 16.6 17.5 12 17.5C7.4 17.5 3.7 15.3 2 12Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function EyeSlashIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path d="M3 3L21 21" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path
        d="M10.6 6.8C11 6.7 11.5 6.6 12 6.6C16.6 6.6 20.3 8.8 22 12C21.2 13.5 20 14.8 18.5 15.8"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14.8 14.9C14.1 15.4 13.1 15.7 12 15.7C9.9 15.7 8.2 14 8.2 11.9C8.2 10.8 8.6 9.9 9.1 9.2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6 8.1C4.3 9.2 3 10.5 2 12C3.7 15.3 7.4 17.5 12 17.5C12.8 17.5 13.7 17.4 14.4 17.2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function SignupPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const { notification, notify, hideNotification } = useNotification();

  const [busy, setBusy] = useState(false);
  const [agree, setAgree] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole | "">("");

  const [recruiter, setRecruiter] = useState({
    fullName: "",
    email: "",
    password: "",
    companyId: "",
    companyDomains: [] as string[],
  });

  const [applicant, setApplicant] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    title: "",
    phone: "",
    location: "",
    linkedinUrl: "",
    portfolioUrl: "",
  });

  const [companyQuery, setCompanyQuery] = useState("");
  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [showCompanyDropdown, setShowCompanyDropdown] = useState(false);

  const googleClientId = useMemo(
    () => import.meta.env.VITE_GOOGLE_CLIENT_ID || "",
    []
  );

  useEffect(() => {
    if (window.google?.accounts?.oauth2) return;
    const existing = document.querySelector(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) return;
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    document.body.appendChild(script);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const incomingEmail = params.get("email");
    if (!incomingEmail) return;
    setRecruiter((prev) => ({ ...prev, email: incomingEmail }));
    setApplicant((prev) => ({ ...prev, email: incomingEmail }));
  }, [location.search]);

  useEffect(() => {
    if (role !== UserRole.Recruiter) return;
    let active = true;
    const timeout = setTimeout(async () => {
      try {
        const data = await apiFetch(
          `/api/companies/approved?query=${encodeURIComponent(companyQuery)}`
        );
        if (!active) return;
        setCompanies(data.companies || []);
      } catch {
        if (!active) return;
        setCompanies([]);
      }
    }, 300);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [role, companyQuery]);

  const recruiterEmailDomain =
    recruiter.email.split("@")[1]?.trim().toLowerCase() || "";
  const recruiterDomainValid = recruiter.companyDomains.some(
    (domain) =>
      recruiterEmailDomain === domain ||
      recruiterEmailDomain.endsWith(`.${domain}`)
  );

  const onRecruiterChange =
    (key: keyof typeof recruiter) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      const value = event.target.value;
      if (key === "companyId") {
        const selected = companies.find((c) => c.id === value);
        setRecruiter((prev) => ({
          ...prev,
          companyId: value,
          companyDomains: selected?.domains || [],
        }));
        return;
      }
      setRecruiter((prev) => ({ ...prev, [key]: value }));
    };

  const onApplicantChange =
    (key: keyof typeof applicant) =>
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setApplicant((prev) => ({ ...prev, [key]: event.target.value }));
    };

  const validateBeforeSubmit = () => {
    if (!role) {
      notify.warning(t("signup.roleRequired"));
      return false;
    }
    if (!agree) {
      notify.warning(t("signup.termsRequired"));
      return false;
    }

    if (role === UserRole.Recruiter) {
      if (!recruiter.fullName.trim()) {
        notify.warning(t("signup.fullNameRequired"));
        return false;
      }
      if (!recruiter.email.trim()) {
        notify.warning(t("signup.workEmailRequired"));
        return false;
      }
      if (!passwordRegex.test(recruiter.password)) {
        notify.warning(t("signup.passwordWeak"));
        return false;
      }
      if (!recruiter.companyId) {
        notify.warning(t("signup.companyRequired"));
        return false;
      }
      if (!recruiterDomainValid) {
        notify.error(t("signup.domainMismatch"));
        return false;
      }
      return true;
    }

    if (!applicant.firstName.trim() || !applicant.lastName.trim()) {
      notify.warning(t("signup.nameRequired"));
      return false;
    }
    if (!applicant.email.trim()) {
      notify.warning(t("signup.emailRequired"));
      return false;
    }
    if (!passwordRegex.test(applicant.password)) {
      notify.warning(t("signup.passwordWeak"));
      return false;
    }
    return true;
  };

  const handleEmailSignup = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!validateBeforeSubmit()) return;
    setBusy(true);
    try {
      const payload =
        role === UserRole.Recruiter
          ? {
              email: recruiter.email,
              password: recruiter.password,
              role,
              fullName: recruiter.fullName,
              companyId: recruiter.companyId,
            }
          : {
              email: applicant.email,
              password: applicant.password,
              role,
              firstName: applicant.firstName,
              lastName: applicant.lastName,
              title: applicant.title,
              phone: applicant.phone,
              location: applicant.location,
              linkedinUrl: applicant.linkedinUrl,
              portfolioUrl: applicant.portfolioUrl,
            };

      const result = await apiFetch("/api/auth/register", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      authStorage.setToken(result.token);
      authStorage.setUser(result.user);
      notify.success(t("signup.success"), 2500);
      setTimeout(() => {
        navigate(getDefaultRouteForRole(result.user?.role), { replace: true });
      }, 900);
    } catch (error: any) {
      notify.error(error.message || t("signup.failed"));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignup = async () => {
    if (!role) {
      notify.warning(t("signup.roleRequired"));
      return;
    }
    if (!agree) {
      notify.warning(t("signup.termsRequired"));
      return;
    }
    if (!googleClientId) {
      notify.error(t("signup.missingClientId"));
      return;
    }
    if (!window.google?.accounts?.oauth2) {
      notify.error(t("signup.googleNotReady"));
      return;
    }

    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: googleClientId,
      scope: "openid email profile",
      callback: async (tokenResponse: any) => {
        setBusy(true);
        try {
          const payload: Record<string, unknown> = {
            access_token: tokenResponse.access_token,
            role,
            firstName: applicant.firstName,
            lastName: applicant.lastName,
            title: applicant.title,
            phone: applicant.phone,
            location: applicant.location,
            linkedinUrl: applicant.linkedinUrl,
            portfolioUrl: applicant.portfolioUrl,
          };
          const result = await apiFetch("/api/auth/google", {
            method: "POST",
            body: JSON.stringify(payload),
          });
          authStorage.setToken(result.token);
          authStorage.setUser(result.user);
          notify.success(t("signup.googleSuccess"), 2500);
          setTimeout(() => {
            navigate(getDefaultRouteForRole(result.user?.role), { replace: true });
          }, 900);
        } catch (error: any) {
          notify.error(error.message || t("signup.googleFailed"));
        } finally {
          setBusy(false);
        }
      },
    });

    tokenClient.requestAccessToken();
  };

  const roleOptions = [
    {
      value: UserRole.Recruiter,
      label: t("signup.hiringTeamLabel"),
      description: t("signup.hiringTeamDesc"),
    },
    {
      value: UserRole.Applicant,
      label: t("signup.candidateLabel"),
      description: t("signup.candidateDesc"),
    },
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

      <section id="signup-page" className="mts-auth-page">
        <motion.div
          className="mts-auth-card mts-auth-card--wide"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
        >
          <div className="mts-auth-head">
            <button
              type="button"
              className="mts-brand mts-brand--lg"
              onClick={() => navigate("/")}
              aria-label="Talent Scout"
            >
              <span className="mts-brand-mark mts-brand-mark--lg">
                <img src="/brand-logo.png" alt="" aria-hidden="true" />
              </span>
              <span className="mts-brand-name">Talent Scout</span>
            </button>

            <h1 className="mts-auth-title">{t("signup.title")}</h1>

            <p className="mts-auth-subtitle">
              {t("signup.alreadyAccount")}{" "}
              <button
                type="button"
                className="mts-link-inline"
                onClick={() => navigate("/login")}
              >
                {t("signup.signIn")}
              </button>
            </p>
          </div>

          <div className="mts-field">
            <label className="mts-label">{t("signup.chooseRole")}</label>
            <div className="mts-role-group" aria-label={t("signup.chooseRole")}>
              {roleOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setRole(option.value)}
                  className={`mts-role-btn ${role === option.value ? "is-active" : ""}`}
                  aria-pressed={role === option.value}
                >
                  <strong>{option.label}</strong>
                  <span>{option.description}</span>
                </button>
              ))}
            </div>
          </div>

          {role === UserRole.Applicant && (
            <button
              type="button"
              className="mts-btn mts-btn-google"
              onClick={handleGoogleSignup}
              disabled={busy}
              aria-label={t("signup.continueGoogle")}
            >
              <img src="/google-icon.png" alt="" aria-hidden="true" />
              {t("signup.continueGoogle")}
            </button>
          )}

          <form className="mts-form" onSubmit={handleEmailSignup}>
            {role === UserRole.Recruiter && (
              <>
                <div className="mts-field">
                  <label className="mts-label" htmlFor="recruiter-full-name">
                    {t("signup.fullName")}
                  </label>
                  <input
                    id="recruiter-full-name"
                    className="mts-input"
                    value={recruiter.fullName}
                    onChange={onRecruiterChange("fullName")}
                    autoComplete="name"
                    placeholder={t("signup.fullNamePlaceholder")}
                    required
                  />
                </div>

                <div className="mts-field mts-combobox">
                  <label className="mts-label" htmlFor="company-search">
                    {t("signup.company")}
                  </label>
                  <input
                    id="company-search"
                    className="mts-input"
                    value={companyQuery}
                    onChange={(e) => {
                      setCompanyQuery(e.target.value);
                      setShowCompanyDropdown(true);
                      if (recruiter.companyId) {
                        setRecruiter((prev) => ({
                          ...prev,
                          companyId: "",
                          companyDomains: [],
                        }));
                      }
                    }}
                    onFocus={() => setShowCompanyDropdown(true)}
                    onBlur={() => {
                      setTimeout(() => setShowCompanyDropdown(false), 200);
                    }}
                    placeholder={t("signup.companyPlaceholder")}
                    autoComplete="off"
                    role="combobox"
                    aria-expanded={showCompanyDropdown}
                    aria-controls="company-search-results"
                  />
                  {showCompanyDropdown && (
                    <ul
                      className="mts-combobox-list"
                      id="company-search-results"
                      role="listbox"
                    >
                      {companies.length > 0 ? (
                        companies.map((company) => (
                          <li
                            key={company.id}
                            className={`mts-combobox-item${recruiter.companyId === company.id ? " is-selected" : ""}`}
                            role="option"
                            aria-selected={recruiter.companyId === company.id}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setRecruiter((prev) => ({
                                ...prev,
                                companyId: company.id,
                                companyDomains: company.domains || [],
                              }));
                              setCompanyQuery(company.name);
                              setShowCompanyDropdown(false);
                            }}
                          >
                            {company.name}
                          </li>
                        ))
                      ) : (
                        <li className="mts-combobox-empty">
                          {t("signup.noCompanies")}
                        </li>
                      )}
                    </ul>
                  )}
                </div>

                <div className="mts-field">
                  <label className="mts-label" htmlFor="recruiter-email">
                    {t("signup.workEmail")}
                  </label>
                  <input
                    id="recruiter-email"
                    className="mts-input"
                    type="email"
                    value={recruiter.email}
                    onChange={onRecruiterChange("email")}
                    autoComplete="email"
                    inputMode="email"
                    placeholder={t("signup.emailPlaceholder")}
                    required
                  />
                </div>

                <div className="mts-field">
                  <label className="mts-label" htmlFor="recruiter-password">
                    {t("signup.password")}
                  </label>
                  <div className="mts-password">
                    <input
                      id="recruiter-password"
                      className="mts-input"
                      type={showPassword ? "text" : "password"}
                      value={recruiter.password}
                      onChange={onRecruiterChange("password")}
                      autoComplete="new-password"
                      aria-describedby="recruiter-password-help"
                      placeholder={t("signup.passwordPlaceholder")}
                      required
                    />
                    <button
                      type="button"
                      className="mts-eye"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword
                          ? t("login.hidePassword")
                          : t("login.showPassword")
                      }
                    >
                      {showPassword ? <EyeIcon /> : <EyeSlashIcon />}
                    </button>
                  </div>
                  <p className="mts-field-hint" id="recruiter-password-help">
                    {t("signup.passwordHint")}
                  </p>
                </div>

                {recruiter.companyId && recruiter.email && (
                  <p
                    className={`mts-status ${recruiterDomainValid ? "is-valid" : "is-invalid"}`}
                    role="status"
                  >
                    {recruiterDomainValid
                      ? t("signup.domainValid")
                      : t("signup.domainInvalid")}
                  </p>
                )}

                <p className="mts-field-hint">
                  {t("signup.companyNotListed")}{" "}
                  <button
                    type="button"
                    className="mts-link-inline"
                    onClick={() => navigate("/company-request")}
                  >
                    {t("signup.submitRequest")}
                  </button>
                </p>
              </>
            )}

            {role === UserRole.Applicant && (
              <>
                <div className="mts-grid-2">
                  <div className="mts-field">
                    <label className="mts-label" htmlFor="applicant-first-name">
                      {t("signup.firstName")}
                    </label>
                    <input
                      id="applicant-first-name"
                      className="mts-input"
                      value={applicant.firstName}
                      onChange={onApplicantChange("firstName")}
                      autoComplete="given-name"
                      placeholder={t("signup.firstNamePlaceholder")}
                      required
                    />
                  </div>
                  <div className="mts-field">
                    <label className="mts-label" htmlFor="applicant-last-name">
                      {t("signup.lastName")}
                    </label>
                    <input
                      id="applicant-last-name"
                      className="mts-input"
                      value={applicant.lastName}
                      onChange={onApplicantChange("lastName")}
                      autoComplete="family-name"
                      placeholder={t("signup.lastNamePlaceholder")}
                      required
                    />
                  </div>
                </div>

                <div className="mts-field">
                  <label className="mts-label" htmlFor="applicant-email">
                    {t("signup.email")}
                  </label>
                  <input
                    id="applicant-email"
                    className="mts-input"
                    type="email"
                    value={applicant.email}
                    onChange={onApplicantChange("email")}
                    autoComplete="email"
                    inputMode="email"
                    placeholder={t("signup.applicantEmailPlaceholder")}
                    required
                  />
                </div>

                <div className="mts-field">
                  <label className="mts-label" htmlFor="applicant-password">
                    {t("signup.password")}
                  </label>
                  <div className="mts-password">
                    <input
                      id="applicant-password"
                      className="mts-input"
                      type={showPassword ? "text" : "password"}
                      value={applicant.password}
                      onChange={onApplicantChange("password")}
                      autoComplete="new-password"
                      aria-describedby="applicant-password-help"
                      placeholder={t("signup.passwordPlaceholder")}
                      required
                    />
                    <button
                      type="button"
                      className="mts-eye"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword
                          ? t("login.hidePassword")
                          : t("login.showPassword")
                      }
                    >
                      {showPassword ? <EyeIcon /> : <EyeSlashIcon />}
                    </button>
                  </div>
                  <p className="mts-field-hint" id="applicant-password-help">
                    {t("signup.passwordHint")}
                  </p>
                </div>

                <div className="mts-grid-2">
                  <div className="mts-field">
                    <label className="mts-label" htmlFor="applicant-title">
                      {t("signup.jobTitle")}
                    </label>
                    <input
                      id="applicant-title"
                      className="mts-input"
                      value={applicant.title}
                      onChange={onApplicantChange("title")}
                      autoComplete="organization-title"
                      placeholder={t("signup.titlePlaceholder")}
                    />
                  </div>
                  <div className="mts-field">
                    <label className="mts-label" htmlFor="applicant-phone">
                      {t("signup.phone")}
                    </label>
                    <input
                      id="applicant-phone"
                      className="mts-input"
                      type="tel"
                      value={applicant.phone}
                      onChange={onApplicantChange("phone")}
                      autoComplete="tel"
                      placeholder={t("signup.phonePlaceholder")}
                    />
                  </div>
                </div>

                <div className="mts-field">
                  <label className="mts-label" htmlFor="applicant-location">
                    {t("signup.location")}
                  </label>
                  <input
                    id="applicant-location"
                    className="mts-input"
                    value={applicant.location}
                    onChange={onApplicantChange("location")}
                    autoComplete="address-level2"
                    placeholder={t("signup.locationPlaceholder")}
                  />
                </div>

                <div className="mts-field">
                  <label className="mts-label" htmlFor="applicant-linkedin">
                    {t("signup.linkedin")}
                  </label>
                  <input
                    id="applicant-linkedin"
                    className="mts-input"
                    type="url"
                    value={applicant.linkedinUrl}
                    onChange={onApplicantChange("linkedinUrl")}
                    autoComplete="url"
                    placeholder={t("signup.linkedinPlaceholder")}
                  />
                </div>

                <div className="mts-field">
                  <label className="mts-label" htmlFor="applicant-portfolio">
                    {t("signup.portfolio")}
                  </label>
                  <input
                    id="applicant-portfolio"
                    className="mts-input"
                    type="url"
                    value={applicant.portfolioUrl}
                    onChange={onApplicantChange("portfolioUrl")}
                    autoComplete="url"
                    placeholder={t("signup.portfolioPlaceholder")}
                  />
                </div>
              </>
            )}

            {role && (
              <>
                <label className="mts-checkbox-row">
                  <input
                    type="checkbox"
                    checked={agree}
                    onChange={(e) => setAgree(e.target.checked)}
                    required
                  />
                  <span>
                    {t("signup.terms")} <a href="/terms">{t("signup.termsLink")}</a>{" "}
                    {t("signup.and")} <a href="/privacy">{t("signup.privacyLink")}</a>
                  </span>
                </label>

                <button
                  className="mts-btn mts-btn-primary"
                  type="submit"
                  disabled={busy}
                >
                  {busy ? (
                    <>
                      <TalentScoutLoader label={t("signup.submitting")} size="sm" inline />
                      <span>{t("signup.submitting")}</span>
                    </>
                  ) : t("signup.submit")}
                </button>
              </>
            )}
          </form>
        </motion.div>
      </section>
    </>
  );
}
