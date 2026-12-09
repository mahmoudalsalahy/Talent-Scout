import React, { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { authStorage } from "../config/authStorage";
import SettingsPage from "../features/settings/SettingsPage";
import WorkspaceBreadcrumb from "./WorkspaceBreadcrumb";
import LanguageSwitcher from "./LanguageSwitcher";
import ThemeToggle from "./ThemeToggle";
import { getDefaultRouteForRole } from "../config/roles";

const COLLAPSE_KEY = "mts.sidebar.collapsed";

function getSettingsPath(role: string | undefined): string {
  switch ((role || "").toLowerCase()) {
    case "applicant":
    case "candidate":
      return "/applicant/settings";
    case "hr":
    case "recruiter":
      return "/hr/settings";
    case "admin":
      return "/admin/settings";
    default:
      return "/";
  }
}

type WorkspaceNavItem = {
  to: string;
  label: string;
  meta: string;
  icon: React.ReactNode;
};

type WorkspaceNavGroup = {
  heading?: string;
  items: WorkspaceNavItem[];
};

type WorkspaceLayoutProps = {
  shellClassName: string;
  eyebrow: string;
  title: string;
  description: string;
  navGroups?: WorkspaceNavGroup[];
  /** @deprecated use navGroups instead */
  navItems?: WorkspaceNavItem[];
  topbarActions?: React.ReactNode;
  children: React.ReactNode;
};

export default function WorkspaceLayout({
  shellClassName,
  eyebrow,
  title,
  description,
  navGroups,
  navItems,
  topbarActions,
  children,
}: WorkspaceLayoutProps) {
  const resolvedGroups: WorkspaceNavGroup[] =
    navGroups ?? (navItems ? [{ items: navItems }] : []);
  const navigate = useNavigate();
  const { t } = useTranslation();

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0");
    } catch {
      /* ignore */
    }
    document.body.classList.toggle("mts-sidebar-collapsed", collapsed);
    return () => {
      document.body.classList.remove("mts-sidebar-collapsed");
    };
  }, [collapsed]);

  useEffect(() => {
    document.body.classList.add("mts-has-workspace");
    return () => {
      document.body.classList.remove("mts-has-workspace");
    };
  }, []);

  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    if (!settingsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSettingsOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [settingsOpen]);

  const logout = () => {
    authStorage.clearAuth();
    navigate("/", { replace: true });
  };

  const [userTick, setUserTick] = useState(0);
  useEffect(() => {
    const handler = () => setUserTick((n) => n + 1);
    window.addEventListener("mts:profile-updated", handler);
    return () => window.removeEventListener("mts:profile-updated", handler);
  }, []);

  const user = authStorage.getUser();
  void userTick;
  const displayName: string =
    user?.full_name ||
    user?.username ||
    (user?.email ? String(user.email).split("@")[0] : "User");
  const photo: string =
    user?.profile?.photo ||
    user?.recruiter?.profile_image_url ||
    user?.applicant?.profile_image_url ||
    user?.profile_image_url ||
    "";
  const initials = displayName
    .split(" ")
    .map((w: string) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  return (
    <div
      className={`role-layout workspace-layout mts-workspace ${shellClassName} ${collapsed ? "is-collapsed" : ""}`}
    >
      <button
        type="button"
        className="mts-sidebar-toggle"
        onClick={() => setCollapsed((v) => !v)}
        aria-label={collapsed ? t("nav.expandSidebar") : t("nav.collapseSidebar")}
        aria-pressed={!collapsed}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="mts-sidebar-toggle-chevron"
        >
          <polyline points="15 18 9 12 15 6" />
        </svg>
      </button>
      <aside className={`role-sidebar workspace-sidebar mts-sidebar ${shellClassName}-sidebar`}>
        <div className="workspace-sidebar-head mts-sidebar-head">
          <div className="mts-sidebar-brand">
            <button
              type="button"
              className="mts-brand"
              onClick={() => navigate(getDefaultRouteForRole(user?.role))}
              aria-label="Talent Scout"
            >
              <span className="mts-sidebar-brand-mark">
                <img src="/brand-logo.png" alt="" aria-hidden="true" />
              </span>
              <span className="mts-sidebar-brand-name" >Talent Scout</span>
            </button>
            
            {/* <span className="mts-sidebar-brand-name" >Talent Scout</span> */}
          </div>
          <span className="workspace-sidebar-eyebrow mts-sidebar-eyebrow">{eyebrow}</span>
          <div className="workspace-sidebar-title mts-sidebar-title">{title}</div>
          <p className="workspace-sidebar-description mts-sidebar-description">
            {description}
          </p>
        </div>

        <nav className="role-nav workspace-nav mts-sidebar-nav" aria-label={eyebrow}>
          {resolvedGroups.map((group, gi) => (
            <div key={gi} className="mts-sidebar-group">
              {group.heading && (
                <span className="mts-sidebar-group-heading" aria-hidden="true">
                  {group.heading}
                </span>
              )}
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `role-nav-item workspace-nav-item mts-sidebar-item ${isActive ? "active" : ""}`
                  }
                >
                  <span className="workspace-nav-icon mts-sidebar-icon" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className="workspace-nav-copy mts-sidebar-copy">
                    <span className="role-nav-label workspace-nav-label mts-sidebar-label">
                      {item.label}
                    </span>
                    <span className="workspace-nav-meta mts-sidebar-meta">{item.meta}</span>
                  </span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="workspace-sidebar-footer mts-sidebar-footer">
          <button
            type="button"
            className="workspace-user-info mts-sidebar-user"
            onClick={() => setSettingsOpen((v) => !v)}
            aria-haspopup="dialog"
            aria-expanded={settingsOpen}
            aria-label={t("common.openSettingsFor", { name: displayName, defaultValue: `Open settings for ${displayName}` })}
          >
            <div
              className={`workspace-user-avatar mts-sidebar-avatar${photo ? " has-photo" : ""}`}
              aria-hidden="true"
            >
              {photo ? <img src={photo} alt="" /> : initials}
            </div>
            <div className="workspace-user-copy mts-sidebar-user-copy">
              <span className="workspace-user-name mts-sidebar-user-name">{displayName}</span>
              <span className="workspace-user-role mts-sidebar-user-role">{eyebrow}</span>
            </div>
          </button>
          <NavLink
            to={getSettingsPath(user?.role)}
            className={({ isActive }) =>
              `mts-sidebar-settings${isActive ? " is-active" : ""}`
            }
            aria-label={t("nav.settings", { defaultValue: "Settings" }) as string}
          >
            <svg
              className="mts-sidebar-settings-icon"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            <span className="mts-sidebar-settings-label">
              {t("nav.settings", { defaultValue: "Settings" })}
            </span>
          </NavLink>
          <button
            type="button"
            className="role-logout workspace-logout mts-sidebar-logout"
            onClick={logout}
            aria-label={t("nav.logOut") as string}
          >
            <svg
              className="mts-sidebar-logout-icon"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            <span className="mts-sidebar-logout-label">{t("nav.logOut")}</span>
          </button>
        </div>
      </aside>

      <section className="role-content workspace-content mts-workspace-content">
        <div className="mts-workspace-topbar" role="region" aria-label="Page navigation">
          <div className="mts-workspace-topbar-left">
            <WorkspaceBreadcrumb />
          </div>
          <div className="mts-workspace-topbar-right">
            {topbarActions}
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </div>
        {children}
      </section>

      {settingsOpen && (
        <div
          className="mts-profile-modal-backdrop mts-settings-modal-backdrop"
          onClick={() => setSettingsOpen(false)}
          role="presentation"
        >
          <div
            className="mts-profile-modal mts-settings-modal"
            role="dialog"
            aria-modal="true"
            aria-label={t("nav.settings", { defaultValue: "Settings" }) as string}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mts-profile-modal-toolbar mts-settings-modal-toolbar">
              <button
                type="button"
                className="mts-profile-modal-iconbtn"
                onClick={() => {
                  setSettingsOpen(false);
                  navigate(getSettingsPath(user?.role as string | undefined));
                }}
                aria-label={t("nav.openFullSettings", { defaultValue: "Open full settings" }) as string}
                title={t("nav.openFullSettings", { defaultValue: "Open full settings" }) as string}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="15 3 21 3 21 9" />
                  <polyline points="9 21 3 21 3 15" />
                  <line x1="21" y1="3" x2="14" y2="10" />
                  <line x1="3" y1="21" x2="10" y2="14" />
                </svg>
              </button>
              <button
                type="button"
                className="mts-profile-modal-iconbtn"
                onClick={() => setSettingsOpen(false)}
                aria-label={t("common.close", { defaultValue: "Close" }) as string}
                title={t("common.close", { defaultValue: "Close" }) as string}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="6" y1="6" x2="18" y2="18" />
                  <line x1="18" y1="6" x2="6" y2="18" />
                </svg>
              </button>
            </div>
            <div className="mts-profile-modal-body mts-settings-modal-body">
              <SettingsPage
                variant="modal"
                initialSection="profile"
                onClose={() => setSettingsOpen(false)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
