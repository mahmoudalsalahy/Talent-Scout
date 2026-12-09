import React, { useEffect, useState } from "react";
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { UserRole } from "@talentscout/shared";

import { useAuthState } from "./hooks/useAuthState";
import {
  getDefaultRouteForRole,
  getLegacyRedirectTarget,
  LEGACY_ROUTE_REDIRECTS,
  normalizeRole,
  ROLE_LABELS,
} from "./config/roles";

import HomePage from "./features/auth/HomePage";
import BetaPage from "./features/candidate/interview-room/BetaPage";
import LoginPage from "./features/auth/LoginPage";
import SignupPage from "./features/auth/SignupPage";
import CompanyRequestPage from "./features/company/CompanyRequestPage";
import CandidateFeedbackPage from "./features/candidate/feedback/CandidateFeedbackPage";
import MyApplicationFeedbackPage from "./features/candidate/feedback/MyApplicationFeedbackPage";

import ProfilePage from "./features/recruiter/dashboard/ProfilePage";
import RecruiterDashboard from "./features/recruiter/dashboard/RecruiterDashboard";
import ActiveRolesPage from "./features/recruiter/jobs/ActiveRolesPage";
import JobScreeningResultsPage from "./features/recruiter/jobs/JobScreeningResultsPage";
import CreateJobPostPage from "./features/recruiter/jobs/CreateJobPostPage";
import JobDetailsPage from "./features/recruiter/jobs/JobDetailsPage";
import JobPipelinePage from "./features/recruiter/jobs/JobPipelinePage";
import PipelineHubPage from "./features/recruiter/jobs/PipelineHubPage";
import AssessmentSetupPage from "./features/recruiter/jobs/AssessmentSetupPage";
import InterviewSetupPage from "./features/recruiter/jobs/InterviewSetupPage";
import ApplicantsPage from "./features/recruiter/candidates/ApplicantsPage";
import ApplicantAnalysisPage from "./features/recruiter/candidates/ApplicantAnalysisPage";
import AssessmentPage from "./features/recruiter/candidates/AssessmentPage";
import AssessmentReviewPage from "./features/recruiter/candidates/AssessmentReviewPage";
import InterviewPage from "./features/recruiter/candidates/InterviewPage";
import InterviewAiJobsPage from "./features/recruiter/interview-ai/InterviewAiJobsPage";
import InterviewAiResultsPage from "./features/recruiter/interview-ai/InterviewAiResultsPage";
import ScreeningPage from "./features/candidate/assessment/ScreeningPage";
import SettingsPage from "./features/settings/SettingsPage";
import InterviewRoomPage from "./features/candidate/interview-room/InterviewRoomPage";

import CandidateDashboard from "./features/candidate/dashboard/CandidateDashboard";
import JobSearchPage from "./features/candidate/job-discovery/JobSearchPage";
import MyApplicationsPage from "./features/candidate/applications/MyApplicationsPage";
import ApplicationAssessmentPage from "./features/candidate/applications/ApplicationAssessmentPage";
import ApplicantScreeningPage from "./features/recruiter/candidates/ApplicantScreeningPage";
import AnalyticsPage from "./features/recruiter/analytics/AnalyticsPage";
import SchedulePage from "./features/recruiter/schedule/SchedulePage";
import BookingPage from "./features/candidate/booking/BookingPage";

import CompanyRequestsPage from "./features/admin/CompanyRequestsPage";
import CompaniesPage from "./features/admin/CompaniesPage";
import ScreeningReviewPage from "./features/admin/ScreeningReviewPage";
import PipelineTestPage from "./features/admin/PipelineTestPage";
import QuizAssessmentPage from "./features/recruiter/jobs/QuizAssessmentPage";
import VideoInterviewSetupPage from "./features/recruiter/jobs/VideoInterviewSetupPage";
import NotificationsPage from "./features/notifications/NotificationsPage";

import ProtectedRoute, {
  AUTH_GUARD_NOTICE_KEY,
} from "./components/ProtectedRoute";
import AnimatedNotification, {
  useNotification,
} from "./components/AnimatedNotification";
import ThemeToggle from "./components/ThemeToggle";
import LanguageSwitcher from "./components/LanguageSwitcher";
import HrLayout from "./layouts/HrLayout";
import ApplicantLayout from "./layouts/ApplicantLayout";
import AdminLayout from "./layouts/AdminLayout";
import { JobsProvider } from "./context/JobsContext";

const pageVariants = {
  initial: { opacity: 0, y: 18, scale: 0.985, filter: "blur(10px)" },
  animate: { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" },
  exit: { opacity: 0, y: -14, scale: 0.98, filter: "blur(6px)" },
};

const pageTransition = { duration: 0.5, ease: [0.22, 1, 0.36, 1] as const };

function PageFrame({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      className="page-transition"
      variants={pageVariants}
      initial={false}
      animate="animate"
      exit="exit"
      transition={pageTransition}
    >
      {children}
    </motion.div>
  );
}

function LegacyRedirect({
  legacyPath,
  authed,
  role,
}: {
  legacyPath: string;
  authed: boolean;
  role: UserRole | null;
}) {
  const location = useLocation();

  if (!authed || !role) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  const target = getLegacyRedirectTarget(legacyPath, role);
  return <Navigate to={`${target}${location.search}`} replace />;
}

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t, i18n } = useTranslation();

  const { token, user } = useAuthState();
  const role = normalizeRole(user?.role);
  const authed = Boolean(token && role);
  const defaultAuthedRoute = getDefaultRouteForRole(role);
  const isPublicGuestRoute =
    !authed && ["/", "/login", "/signup"].includes(location.pathname);
  const [landingNavScrolled, setLandingNavScrolled] = useState(false);

  const { notification, notify, hideNotification } = useNotification();

  useEffect(() => {
    const lang = i18n.language || localStorage.getItem("ts_lang") || "en";
    const savedTheme = localStorage.getItem("ts_theme") || "light";
    if (savedTheme === "light") {
      document.documentElement.setAttribute("data-public-theme", "light");
      document.documentElement.setAttribute("data-theme", "light");
    } else {
      document.documentElement.removeAttribute("data-public-theme");
      document.documentElement.setAttribute("data-theme", "dark");
    }
    document.documentElement.setAttribute("lang", lang);
    document.documentElement.setAttribute("dir", lang === "ar" ? "rtl" : "ltr");
  }, [isPublicGuestRoute, i18n.language]);

  useEffect(() => {
    document.body.classList.remove("prelogin-bg", "postlogin-bg");
    document.body.classList.add(authed ? "postlogin-bg" : "prelogin-bg");

    return () => {
      document.body.classList.remove("prelogin-bg", "postlogin-bg");
    };
  }, [authed]);

  useEffect(() => {
    const notice = window.sessionStorage.getItem(AUTH_GUARD_NOTICE_KEY);
    if (!notice) return;

    notify.warning(notice, 3600);
    window.sessionStorage.removeItem(AUTH_GUARD_NOTICE_KEY);
  }, [location.pathname, notify]);

  useEffect(() => {
    if (!isPublicGuestRoute) {
      setLandingNavScrolled(false);
      return;
    }

    const handleScroll = () => {
      const currentY = window.scrollY || 0;
      setLandingNavScrolled(currentY > 22);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, [isPublicGuestRoute]);

  const scrollHomeTo = (id: string) => {
    if (location.pathname === "/") {
      const target = document.getElementById(id);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      return;
    }

    navigate("/", { state: { scrollTo: id } });
  };

  const landingNavScrollClass =
    isPublicGuestRoute && landingNavScrolled ? "landing-top-nav--scrolled" : "";

  const isAuthScreen =
    !authed && (location.pathname === "/login" || location.pathname === "/signup");
  const isLandingHome = !authed && location.pathname === "/";
  const isCompanyRequestScreen = !authed && location.pathname === "/company-request";
  const usesPublicMarketingNav = isLandingHome || isCompanyRequestScreen;
  const usesPublicFooterShell = isLandingHome || isCompanyRequestScreen;

  return (
    <JobsProvider>
      <AnimatedNotification
        show={notification.show}
        type={notification.type}
        message={notification.message}
        onClose={hideNotification}
        duration={notification.duration}
      />

      {location.pathname !== "/" && <div className="stars" />}

      <a href="#main-content" className="a11y-skip-link">
        Skip to main content
      </a>

      <div
        className={`app-shell ${authed ? "app-shell--authed" : "app-shell--guest"} ${isAuthScreen ? "mts-no-shell-nav" : ""} ${usesPublicFooterShell ? "app-shell--landing" : ""}`}
      >
        {isAuthScreen ? (
          <div className="mts-auth-floating">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        ) : usesPublicMarketingNav ? (
          <header className="mts-nav">
            <button
              type="button"
              className="mts-brand"
              onClick={() => navigate("/")}
              aria-label="Talent Scout"
            >
              <span className="mts-brand-mark">
                <img src="/brand-logo.png" alt="" aria-hidden="true" />
              </span>
              <span className="mts-brand-name">Talent Scout</span>
            </button>

            <nav className="mts-nav-links" aria-label="Primary">
              <button
                type="button"
                className="mts-nav-link"
                onClick={() => scrollHomeTo("solutions")}
              >
                {t("nav.platform")}
              </button>
              <button
                type="button"
                className="mts-nav-link"
                onClick={() => scrollHomeTo("for-candidates")}
              >
                {t("nav.forCandidates")}
              </button>
              <button
                type="button"
                className="mts-nav-link"
                onClick={() => scrollHomeTo("pricing")}
              >
                {t("nav.plans")}
              </button>
            </nav>

            <div className="mts-nav-actions">
              <LanguageSwitcher />
              <ThemeToggle />
              <button
                type="button"
                className="mts-btn mts-btn-ghost mts-nav-cta"
                onClick={() => navigate("/login")}
              >
                {t("nav.signIn")}
              </button>
              <button
                type="button"
                className="mts-btn mts-btn-primary mts-nav-cta"
                style={{ width: "auto" }}
                onClick={() => navigate("/signup")}
              >
                {t("nav.startHiring")}
              </button>
            </div>
          </header>
        ) : authed ? (
          <header className="mts-app-nav">
            <button
              type="button"
              className="mts-brand mts-app-brand"
              onClick={() => navigate(defaultAuthedRoute)}
              aria-label="Talent Scout"
            >
              <span className="mts-brand-mark">
                <img src="/brand-logo.png" alt="" aria-hidden="true" />
              </span>
              <span className="mts-brand-name">Talent Scout</span>
            </button>
            <div className="mts-app-nav-actions">
              {role && <span className="mts-role-badge">{ROLE_LABELS[role]}</span>}
              <LanguageSwitcher />
              <ThemeToggle />
            </div>
          </header>
        ) : !isAuthScreen && !usesPublicMarketingNav ? (
          <header
            className={`top-nav landing-top-nav ${landingNavScrollClass}`}
          >
            <div className="nav-left">
              <button
                type="button"
                className="brand-pill brand-pill--nav"
                onClick={() => navigate("/")}
                aria-label="Go to Talent Scout home"
              >
                <img
                  className="landing-brand-app-icon"
                  src="/brand-logo.png"
                  alt=""
                  aria-hidden="true"
                />
                <span className="landing-brand-name">{t("nav.brandName")}</span>
              </button>
            </div>

            <div className="nav-actions">
              <LanguageSwitcher />
              <ThemeToggle />
            </div>
          </header>
        ) : null}

        <main
          id="main-content"
          tabIndex={-1}
          className={`app-main ${authed ? "app-main--authed" : "app-main--guest"} ${usesPublicFooterShell ? "app-main--landing" : ""}`}
        >
          <AnimatePresence mode="wait">
            <Routes location={location} key={location.pathname}>
              <Route
                path="/"
                element={
                  authed ? (
                    <Navigate to={defaultAuthedRoute} replace />
                  ) : (
                    <PageFrame>
                      <HomePage />
                    </PageFrame>
                  )
                }
              />

              <Route
                path="/login"
                element={
                  authed ? (
                    <Navigate to={defaultAuthedRoute} replace />
                  ) : (
                    <PageFrame>
                      <LoginPage />
                    </PageFrame>
                  )
                }
              />

              <Route
                path="/signup"
                element={
                  authed ? (
                    <Navigate to={defaultAuthedRoute} replace />
                  ) : (
                    <PageFrame>
                      <SignupPage />
                    </PageFrame>
                  )
                }
              />

              <Route
                path="/company-request"
                element={
                  <PageFrame>
                    <CompanyRequestPage />
                  </PageFrame>
                }
              />

              <Route
                path="/voice-demo"
                element={
                  <PageFrame>
                    <BetaPage />
                  </PageFrame>
                }
              />

              <Route
                path="/feedback/:token"
                element={
                  <PageFrame>
                    <CandidateFeedbackPage />
                  </PageFrame>
                }
              />

              <Route
                path="/book/:token"
                element={
                  <PageFrame>
                    <BookingPage />
                  </PageFrame>
                }
              />

              <Route
                path="/hr/dashboard"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Recruiter]}>
                    <HrLayout>
                      <PageFrame>
                        <RecruiterDashboard />
                      </PageFrame>
                    </HrLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/hr/jobs"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Recruiter]}>
                    <HrLayout>
                      <PageFrame>
                        <ActiveRolesPage />
                      </PageFrame>
                    </HrLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/hr/jobs/new"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Recruiter]}>
                    <HrLayout>
                      <PageFrame>
                        <CreateJobPostPage />
                      </PageFrame>
                    </HrLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/hr/jobs/:jobId"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Recruiter]}>
                    <HrLayout>
                      <PageFrame>
                        <JobDetailsPage />
                      </PageFrame>
                    </HrLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/hr/pipeline"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Recruiter]}>
                    <HrLayout>
                      <PageFrame>
                        <PipelineHubPage />
                      </PageFrame>
                    </HrLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/hr/jobs/:jobId/pipeline"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Recruiter]}>
                    <HrLayout>
                      <PageFrame>
                        <JobPipelinePage />
                      </PageFrame>
                    </HrLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/hr/jobs/:jobId/setup/assessment"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Recruiter]}>
                    <HrLayout>
                      <PageFrame>
                        <AssessmentSetupPage />
                      </PageFrame>
                    </HrLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/hr/jobs/:jobId/setup/quiz-assessment"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Recruiter]}>
                    <HrLayout>
                      <PageFrame>
                        <QuizAssessmentPage />
                      </PageFrame>
                    </HrLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/hr/jobs/:jobId/setup/video-interview"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Recruiter]}>
                    <HrLayout>
                      <PageFrame>
                        <VideoInterviewSetupPage />
                      </PageFrame>
                    </HrLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/hr/jobs/:jobId/setup/interview"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Recruiter]}>
                    <HrLayout>
                      <PageFrame>
                        <InterviewSetupPage />
                      </PageFrame>
                    </HrLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/hr/jobs/:jobPostId/ai-results"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Recruiter]}>
                    <HrLayout>
                      <PageFrame>
                        <JobScreeningResultsPage />
                      </PageFrame>
                    </HrLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/hr/applicants"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Recruiter]}>
                    <HrLayout>
                      <PageFrame>
                        <ApplicantsPage />
                      </PageFrame>
                    </HrLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/hr/assessment-review"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Recruiter]}>
                    <HrLayout>
                      <PageFrame>
                        <AssessmentReviewPage />
                      </PageFrame>
                    </HrLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/hr/applicants/:submissionId/analysis"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Recruiter]}>
                    <HrLayout>
                      <PageFrame>
                        <ApplicantAnalysisPage />
                      </PageFrame>
                    </HrLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/hr/applicants/:submissionId/assessment"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Recruiter]}>
                    <HrLayout>
                      <PageFrame>
                        <AssessmentPage />
                      </PageFrame>
                    </HrLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/hr/applicants/:submissionId/interview"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Recruiter]}>
                    <HrLayout>
                      <PageFrame>
                        <InterviewPage />
                      </PageFrame>
                    </HrLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/hr/analytics"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Recruiter]}>
                    <HrLayout>
                      <PageFrame>
                        <AnalyticsPage />
                      </PageFrame>
                    </HrLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/hr/schedule"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Recruiter]}>
                    <HrLayout>
                      <PageFrame>
                        <SchedulePage />
                      </PageFrame>
                    </HrLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/hr/interview-ai/jobs"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Recruiter]}>
                    <HrLayout>
                      <PageFrame>
                        <InterviewAiJobsPage />
                      </PageFrame>
                    </HrLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/hr/interview-ai/jobs/:jobId/results"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Recruiter]}>
                    <HrLayout>
                      <PageFrame>
                        <InterviewAiResultsPage />
                      </PageFrame>
                    </HrLayout>
                  </ProtectedRoute>
                }
              />



              <Route
                path="/hr/notifications"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Recruiter]}>
                    <HrLayout>
                      <PageFrame>
                        <NotificationsPage />
                      </PageFrame>
                    </HrLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/hr/profile"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Recruiter]}>
                    <Navigate to="/hr/settings" replace />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/hr/settings"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Recruiter]}>
                    <HrLayout>
                      <PageFrame>
                        <SettingsPage />
                      </PageFrame>
                    </HrLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/applicant/dashboard"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Applicant]}>
                    <ApplicantLayout>
                      <PageFrame>
                        <CandidateDashboard />
                      </PageFrame>
                    </ApplicantLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/applicant/jobs"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Applicant]}>
                    <ApplicantLayout>
                      <PageFrame>
                        <JobSearchPage />
                      </PageFrame>
                    </ApplicantLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/applicant/apply"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Applicant]}>
                    <ApplicantLayout>
                      <PageFrame>
                        <ApplicantScreeningPage />
                      </PageFrame>
                    </ApplicantLayout>
                  </ProtectedRoute>
                }
              />

              {/* Public interview room — accessible to external candidates without an account
                  and to authenticated applicants via MyApplicationsPage
                  (submissionId passed as query param so their AI candidate ID is linked). */}
              <Route
                path="/interview-room/:jobId"
                element={
                  <PageFrame>
                    <InterviewRoomPage />
                  </PageFrame>
                }
              />

              {/* Keep the old applicant-scoped path alive as an alias (no ProtectedRoute). */}
              <Route
                path="/applicant/interview-room/:jobId"
                element={
                  <PageFrame>
                    <InterviewRoomPage />
                  </PageFrame>
                }
              />

              <Route
                path="/applicant/applications"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Applicant]}>
                    <ApplicantLayout>
                      <PageFrame>
                        <MyApplicationsPage />
                      </PageFrame>
                    </ApplicantLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/applicant/applications/:submissionId/assessment"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Applicant]}>
                    <ApplicantLayout>
                      <PageFrame>
                        <ApplicationAssessmentPage />
                      </PageFrame>
                    </ApplicantLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/applicant/applications/:submissionId/feedback"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Applicant]}>
                    <ApplicantLayout>
                      <PageFrame>
                        <MyApplicationFeedbackPage />
                      </PageFrame>
                    </ApplicantLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/applicant/notifications"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Applicant]}>
                    <ApplicantLayout>
                      <PageFrame>
                        <NotificationsPage />
                      </PageFrame>
                    </ApplicantLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/applicant/profile"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Applicant]}>
                    <Navigate to="/applicant/settings" replace />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/applicant/settings"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Applicant]}>
                    <ApplicantLayout>
                      <PageFrame>
                        <SettingsPage />
                      </PageFrame>
                    </ApplicantLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/admin/company-requests"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Admin]}>
                    <AdminLayout>
                      <PageFrame>
                        <CompanyRequestsPage />
                      </PageFrame>
                    </AdminLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/admin/companies"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Admin]}>
                    <AdminLayout>
                      <PageFrame>
                        <CompaniesPage />
                      </PageFrame>
                    </AdminLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/admin/screening"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Admin]}>
                    <AdminLayout>
                      <PageFrame>
                        <ScreeningPage />
                      </PageFrame>
                    </AdminLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/admin/screening-review"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Admin]}>
                    <AdminLayout>
                      <PageFrame>
                        <ScreeningReviewPage />
                      </PageFrame>
                    </AdminLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/admin/pipeline-test"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Admin]}>
                    <AdminLayout>
                      <PageFrame>
                        <PipelineTestPage />
                      </PageFrame>
                    </AdminLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/admin/notifications"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Admin]}>
                    <AdminLayout>
                      <PageFrame>
                        <NotificationsPage />
                      </PageFrame>
                    </AdminLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/admin/settings"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.Admin]}>
                    <AdminLayout>
                      <PageFrame>
                        <SettingsPage />
                      </PageFrame>
                    </AdminLayout>
                  </ProtectedRoute>
                }
              />

              {Object.keys(LEGACY_ROUTE_REDIRECTS).map((legacy) => (
                <Route
                  key={legacy}
                  path={legacy}
                  element={<LegacyRedirect legacyPath={legacy} authed={authed} role={role} />}
                />
              ))}

              <Route
                path="*"
                element={<Navigate to={authed ? defaultAuthedRoute : "/"} replace />}
              />
            </Routes>
          </AnimatePresence>
        </main>
      </div>
    </JobsProvider>
  );
}
