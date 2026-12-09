import React, { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { apiFetch } from "../../services/api";
import { authStorage } from "../../config/authStorage";
import {
  getDefaultRouteForRole,
  isPathAllowedForRole,
  normalizeRole,
} from "../../config/roles";
import AnimatedNotification, {
  useNotification,
} from "../../components/AnimatedNotification";
import { AUTH_GUARD_NOTICE_KEY } from "../../components/ProtectedRoute";
import { TalentScoutLoader } from "../../components/Feedback";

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

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const { notification, notify, hideNotification } = useNotification();

  const validateEmail = (value: string) => {
    if (!value.trim()) return t("login.required");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()))
      return t("login.invalidEmailFormat");
    return "";
  };

  const validatePassword = (value: string) => {
    if (!value.trim()) return t("login.required");
    return "";
  };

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

  const googleClientId = useMemo(
    () => import.meta.env.VITE_GOOGLE_CLIENT_ID || "",
    []
  );

  const redirectAfterLogin = (userRole: unknown) => {
    const role = normalizeRole(userRole);
    const fromPath =
      typeof location.state?.from === "string"
        ? location.state.from.trim()
        : "";
    const fallback = getDefaultRouteForRole(role);
    const destination =
      role && isPathAllowedForRole(fromPath, role) ? fromPath : fallback;
    navigate(destination || fallback, { replace: true });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!email.trim() || !password.trim()) {
      notify.warning(t("login.required"));
      return;
    }

    setBusy(true);
    try {
      const data = await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });

      authStorage.setToken(data.token);
      window.sessionStorage.removeItem(AUTH_GUARD_NOTICE_KEY);
      authStorage.setUser(data.user);
      notify.success(t("login.loginSuccess"), 2200);

      setTimeout(() => {
        redirectAfterLogin(data.user?.role);
      }, 600);
    } catch (error: any) {
      notify.error(error.message || t("login.loginFailed"));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = useCallback(() => {
    if (!googleClientId) {
      notify.error(t("login.missingClientId"));
      return;
    }
    if (!window.google?.accounts?.oauth2) {
      notify.error(t("login.googleNotReady"));
      return;
    }

    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: googleClientId,
      scope: "openid email profile",
      callback: async (tokenResponse: any) => {
        setBusy(true);
        try {
          const data = await apiFetch("/api/auth/google", {
            method: "POST",
            body: JSON.stringify({ access_token: tokenResponse.access_token }),
          });

          authStorage.setToken(data.token);
          window.sessionStorage.removeItem(AUTH_GUARD_NOTICE_KEY);
          authStorage.setUser(data.user);
          notify.success(t("login.googleSuccess"), 2200);

          setTimeout(() => {
            redirectAfterLogin(data.user?.role);
          }, 600);
        } catch (error: any) {
          if ((error.message || "").includes("Role is required for new Google signup")) {
            notify.warning(t("login.newGoogleUser"));
            setTimeout(() => {
              navigate("/signup", { replace: true });
            }, 800);
            return;
          }
          notify.error(error.message || t("login.googleFailed"));
        } finally {
          setBusy(false);
        }
      },
    });

    tokenClient.requestAccessToken();
  }, [googleClientId, navigate, notify, t]);

  return (
    <>
      <AnimatedNotification
        show={notification.show}
        type={notification.type}
        message={notification.message}
        onClose={hideNotification}
        duration={notification.duration}
      />

      <section id="login-page" className="mts-auth-page mts-auth-page--center">
        <motion.div
          className="mts-auth-card"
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

            <h1 className="mts-auth-title">{t("login.title")}</h1>

            <p className="mts-auth-subtitle">
              {t("login.noAccount")}{" "}
              <button
                type="button"
                className="mts-link-inline"
                onClick={() => navigate("/signup")}
              >
                {t("login.signUp")}
              </button>
            </p>
          </div>

          <button
            type="button"
            className="mts-btn mts-btn-google"
            onClick={handleGoogleLogin}
            disabled={busy}
            aria-label={t("login.continueGoogle")}
          >
            <img src="/google-icon.png" alt="" aria-hidden="true" />
            {t("login.continueGoogle")}
          </button>

          <div className="mts-divider" aria-hidden="true">
            {t("login.emailSignIn")}
          </div>

          <form className="mts-form" onSubmit={handleSubmit}>
            <div className="mts-field">
              <div className="mts-label-row">
                <label className="mts-label" htmlFor="login-email">
                  {t("login.emailLabel")}
                </label>
              </div>
              <input
                id="login-email"
                className="mts-input"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) setEmailError("");
                }}
                onBlur={(e) => setEmailError(validateEmail(e.target.value))}
                autoComplete="email"
                inputMode="email"
                placeholder={t("login.emailPlaceholder")}
                aria-describedby={emailError ? "login-email-error" : undefined}
                aria-invalid={emailError ? true : undefined}
                required
              />
              {emailError && (
                <p className="mts-field-error" id="login-email-error" role="alert">
                  {emailError}
                </p>
              )}
            </div>

            <div className="mts-field">
              <div className="mts-label-row">
                <label className="mts-label" htmlFor="login-password">
                  {t("login.passwordLabel")}
                </label>
              </div>
              <div className="mts-password">
                <input
                  id="login-password"
                  className="mts-input"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (passwordError) setPasswordError("");
                  }}
                  onBlur={(e) => setPasswordError(validatePassword(e.target.value))}
                  autoComplete="current-password"
                  placeholder={t("login.passwordPlaceholder")}
                  aria-describedby={
                    passwordError ? "login-password-error" : undefined
                  }
                  aria-invalid={passwordError ? true : undefined}
                  required
                />
                <button
                  type="button"
                  className="mts-eye"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword ? t("login.hidePassword") : t("login.showPassword")
                  }
                >
                  {showPassword ? <EyeIcon /> : <EyeSlashIcon />}
                </button>
              </div>
              {passwordError && (
                <p className="mts-field-error" id="login-password-error" role="alert">
                  {passwordError}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="mts-btn mts-btn-primary"
              disabled={busy}
            >
              {busy ? (
                <>
                  <TalentScoutLoader label={t("login.submitting")} size="sm" inline />
                  <span>{t("login.submitting")}</span>
                </>
              ) : t("login.submit")}
            </button>
          </form>
        </motion.div>
      </section>
    </>
  );
}
