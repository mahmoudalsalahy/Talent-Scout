import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { authStorage } from "../../config/authStorage";
import EditProfilePage from "../candidate/profile/EditProfilePage";

type SettingsSection = "profile" | "integrations" | "preferences";
type SettingsVariant = "page" | "modal";

type SettingsPageProps = {
  variant?: SettingsVariant;
  initialSection?: SettingsSection;
  onClose?: () => void;
};

type PreferenceKey = "emailUpdates" | "interviewReminders" | "compactWorkspace";

const SETTINGS_PREFS_KEY = "mts.settings.preferences";

const DEFAULT_PREFERENCES: Record<PreferenceKey, boolean> = {
  emailUpdates: true,
  interviewReminders: true,
  compactWorkspace: false,
};

function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </svg>
  );
}

function PlugIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 22v-5" />
      <path d="M9 8V2" />
      <path d="M15 8V2" />
      <path d="M6 8h12v4a6 6 0 0 1-12 0V8Z" />
    </svg>
  );
}

function SlidersIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 21v-7M4 10V3" />
      <path d="M12 21v-9M12 8V3" />
      <path d="M20 21v-5M20 12V3" />
      <path d="M2 14h4M10 8h4M18 16h4" />
    </svg>
  );
}

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

function getSettingsPath(role: unknown) {
  const normalized = String(role || "").toLowerCase();
  if (normalized.includes("applicant") || normalized.includes("candidate")) return "/applicant/settings";
  if (normalized.includes("admin")) return "/admin/settings";
  return "/hr/settings";
}

function getRoleLabel(role: unknown, t: (key: string) => string): string {
  const normalized = String(role || "").toLowerCase();
  if (normalized.includes("applicant") || normalized.includes("candidate")) return t("settings.roleCandidate");
  if (normalized.includes("admin")) return t("settings.roleAdmin");
  if (normalized.includes("recruiter") || normalized.includes("hr")) return t("settings.roleRecruiter");
  return t("settings.roleWorkspace");
}

function loadPreferences() {
  if (typeof window === "undefined") return DEFAULT_PREFERENCES;
  try {
    const stored = window.localStorage.getItem(SETTINGS_PREFS_KEY);
    if (!stored) return DEFAULT_PREFERENCES;
    return { ...DEFAULT_PREFERENCES, ...JSON.parse(stored) };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function getInitials(name: string) {
  return name.split(" ").filter(Boolean).map((part) => part[0]).join("").toUpperCase().slice(0, 2);
}

export default function SettingsPage({
  variant = "page",
  initialSection = "profile",
  onClose,
}: SettingsPageProps = {}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = authStorage.getUser();
  const [activeSection, setActiveSection] = useState<SettingsSection>(initialSection);
  const [preferences, setPreferences] = useState<Record<PreferenceKey, boolean>>(loadPreferences);

  useEffect(() => { setActiveSection(initialSection); }, [initialSection]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(SETTINGS_PREFS_KEY, JSON.stringify(preferences));
  }, [preferences]);

  const displayName =
    user?.full_name ||
    user?.username ||
    (user?.email ? String(user.email).split("@")[0] : "User");
  const email = user?.email || t("settings.noEmail");
  const roleLabel = getRoleLabel(user?.role, t);
  const settingsPath = useMemo(() => getSettingsPath(user?.role), [user?.role]);
  const photo =
    user?.profile?.photo ||
    user?.recruiter?.profile_image_url ||
    user?.applicant?.profile_image_url ||
    user?.profile_image_url ||
    "";
  const initials = getInitials(displayName) || "TS";

  const openFullSettings = () => {
    onClose?.();
    navigate(settingsPath);
  };
  void openFullSettings;

  const togglePreference = (key: PreferenceKey) => {
    setPreferences((current) => ({ ...current, [key]: !current[key] }));
  };

  const SETTINGS_SECTIONS = [
    {
      key: "profile" as SettingsSection,
      label: t("settings.navProfile"),
      description: t("settings.navProfileDesc"),
      icon: <UserIcon />,
    },
    {
      key: "integrations" as SettingsSection,
      label: t("settings.navIntegrations"),
      description: t("settings.navIntegrationsDesc"),
      icon: <PlugIcon />,
    },
    {
      key: "preferences" as SettingsSection,
      label: t("settings.navPreferences"),
      description: t("settings.navPreferencesDesc"),
      icon: <SlidersIcon />,
    },
  ];

  const INTEGRATIONS = [
    {
      name: t("settings.intGoogleCal"),
      category: t("settings.intGoogleCalCat"),
      status: t("settings.intNotConnected"),
      description: t("settings.intGoogleCalDesc"),
      details: [t("settings.intGoogleCalD1"), t("settings.intGoogleCalD2"), t("settings.intGoogleCalD3")],
    },
    {
      name: t("settings.intOutlook"),
      category: t("settings.intOutlookCat"),
      status: t("settings.intNotConnected"),
      description: t("settings.intOutlookDesc"),
      details: [t("settings.intOutlookD1"), t("settings.intOutlookD2"), t("settings.intOutlookD3")],
    },
    {
      name: t("settings.intSlack"),
      category: t("settings.intSlackCat"),
      status: t("settings.intNotConnected"),
      description: t("settings.intSlackDesc"),
      details: [t("settings.intSlackD1"), t("settings.intSlackD2"), t("settings.intSlackD3")],
    },
    {
      name: t("settings.intGDrive"),
      category: t("settings.intGDriveCat"),
      status: t("settings.intNotConnected"),
      description: t("settings.intGDriveDesc"),
      details: [t("settings.intGDriveD1"), t("settings.intGDriveD2"), t("settings.intGDriveD3")],
    },
    {
      name: t("settings.intEmail"),
      category: t("settings.intEmailCat"),
      status: t("settings.intNotConnected"),
      description: t("settings.intEmailDesc"),
      details: [t("settings.intEmailD1"), t("settings.intEmailD2"), t("settings.intEmailD3")],
    },
  ];

  const PREFERENCE_ITEMS: Array<{ key: PreferenceKey; label: string; description: string }> = [
    {
      key: "emailUpdates",
      label: t("settings.prefEmailUpdates"),
      description: t("settings.prefEmailUpdatesDesc"),
    },
    {
      key: "interviewReminders",
      label: t("settings.prefInterviewReminders"),
      description: t("settings.prefInterviewRemindersDesc"),
    },
    {
      key: "compactWorkspace",
      label: t("settings.prefCompactWorkspace"),
      description: t("settings.prefCompactWorkspaceDesc"),
    },
  ];

  return (
    <section className={`settings-page-v1 settings-page-v1--${variant}`} aria-label={t("settings.title")}>
      <header className="settings-hero">
        <div className="settings-hero-mark" aria-hidden="true">
          <GearIcon />
        </div>
        <div className="settings-hero-copy">
          <p className="settings-eyebrow">{t("settings.eyebrow", { role: roleLabel })}</p>
          <h1 className="settings-title">{t("settings.title")}</h1>
          <p className="settings-subtitle">{t("settings.subtitle")}</p>
        </div>
        <div className="settings-account-chip" aria-label={`${displayName}, ${roleLabel}`}>
          <span className={`settings-account-avatar${photo ? " has-photo" : ""}`} aria-hidden="true">
            {photo ? <img src={photo} alt="" /> : initials}
          </span>
          <span className="settings-account-copy">
            <strong>{displayName}</strong>
            <span>{email}</span>
          </span>
        </div>
      </header>

      <div className="settings-shell">
        <nav className="settings-nav" aria-label={t("settings.title")} role="tablist">
          {SETTINGS_SECTIONS.map((section) => {
            const isActive = activeSection === section.key;
            return (
              <button
                key={section.key}
                id={`settings-tab-${section.key}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`settings-panel-${section.key}`}
                className={`settings-nav-item${isActive ? " is-active" : ""}`}
                onClick={() => setActiveSection(section.key)}
              >
                <span className="settings-nav-icon">{section.icon}</span>
                <span className="settings-nav-copy">
                  <strong>{section.label}</strong>
                  <span>{section.description}</span>
                </span>
              </button>
            );
          })}
        </nav>

        <div className="settings-panel">
          {activeSection === "profile" && (
            <section
              id="settings-panel-profile"
              role="tabpanel"
              aria-labelledby="settings-tab-profile"
              className="settings-section settings-section--profile"
            >
              <div className="settings-section-head">
                <span className="settings-section-kicker">{t("settings.profileKicker")}</span>
                <h2>{t("settings.profileTitle")}</h2>
                <p>{t("settings.profileDesc")}</p>
              </div>
              <div className="settings-profile-embed">
                <EditProfilePage
                  onClose={variant === "modal" ? onClose : undefined}
                  onSaved={variant === "modal" ? onClose : undefined}
                />
              </div>
            </section>
          )}

          {activeSection === "integrations" && (
            <section
              id="settings-panel-integrations"
              role="tabpanel"
              aria-labelledby="settings-tab-integrations"
              className="settings-section"
            >
              <div className="settings-section-head">
                <span className="settings-section-kicker">{t("settings.integrationsKicker")}</span>
                <h2>{t("settings.integrationsTitle")}</h2>
                <p>{t("settings.integrationsDesc")}</p>
              </div>
              <div className="settings-integrations-grid">
                {INTEGRATIONS.map((integration) => (
                  <article key={integration.name} className="settings-integration-card">
                    <div className="settings-integration-top">
                      <div>
                        <span className="settings-integration-category">{integration.category}</span>
                        <h3>{integration.name}</h3>
                      </div>
                      <span className="settings-status-badge">{integration.status}</span>
                    </div>
                    <p>{integration.description}</p>
                    <ul aria-label={`${integration.name} integration details`}>
                      {integration.details.map((detail) => (
                        <li key={detail}>{detail}</li>
                      ))}
                    </ul>
                    <button type="button" className="rec-jobs-btn rec-jobs-btn--ghost settings-integration-action" disabled>
                      {t("settings.comingSoon")}
                    </button>
                  </article>
                ))}
              </div>
            </section>
          )}

          {activeSection === "preferences" && (
            <section
              id="settings-panel-preferences"
              role="tabpanel"
              aria-labelledby="settings-tab-preferences"
              className="settings-section"
            >
              <div className="settings-section-head">
                <span className="settings-section-kicker">{t("settings.prefsKicker")}</span>
                <h2>{t("settings.prefsTitle")}</h2>
                <p>{t("settings.prefsDesc")}</p>
              </div>
              <div className="settings-preferences-list">
                {PREFERENCE_ITEMS.map((item) => (
                  <div key={item.key} className="settings-preference-item">
                    <div className="settings-preference-copy">
                      <h3>{item.label}</h3>
                      <p>{item.description}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={preferences[item.key]}
                      className={`settings-switch${preferences[item.key] ? " is-on" : ""}`}
                      onClick={() => togglePreference(item.key)}
                    >
                      <span aria-hidden="true" />
                      <span className="settings-switch-label">
                        {preferences[item.key] ? t("settings.prefOn") : t("settings.prefOff")}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </section>
  );
}
