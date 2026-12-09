import React, { useMemo } from "react";
import { NavLink, useNavigate, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { authStorage } from "../config/authStorage";

// Animated icon wrapper component
const AnimatedIcon = ({
  children,
}: {
  children: React.ReactNode;
  delay?: number;
  pulseColor?: string;
}) => (
  <motion.div
    whileHover={{ scale: 1.1, rotate: 5 }}
    className="sidebar-icon"
  >
    {children}
  </motion.div>
);

function getSettingsPath(role) {
  const normalized = String(role || "").toLowerCase();
  if (normalized.includes("applicant") || normalized.includes("candidate")) {
    return "/applicant/settings";
  }
  if (normalized.includes("admin")) {
    return "/admin/settings";
  }
  return "/hr/settings";
}

export default function MainLayout({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const user = authStorage.getUser();
  const settingsPath = getSettingsPath(user?.role);

  const items = useMemo(
    () => [
      {
        to: "/profile",
        label: "Dashboard",
        delay: 0,
        icon: (
          <motion.svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <motion.rect
              x="3" y="3" width="7" height="7"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.3, delay: 0.1 }}
            />
            <motion.rect
              x="14" y="3" width="7" height="7"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.3, delay: 0.2 }}
            />
            <motion.rect
              x="14" y="14" width="7" height="7"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.3, delay: 0.3 }}
            />
            <motion.rect
              x="3" y="14" width="7" height="7"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.3, delay: 0.4 }}
            />
          </motion.svg>
        )
      },
      {
        to: "/active-roles",
        label: "Active role",
        delay: 0.3,
        icon: (
          <motion.svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <motion.rect
              x="2" y="7" width="20" height="14" rx="2" ry="2"
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.1 }}
            />
            <motion.path
              d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.5, delay: 0.3 }}
            />
          </motion.svg>
        )
      },
      {
        to: "/applicants",
        label: "Applicants",
        delay: 0.6,
        icon: (
          <motion.svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <motion.path
              d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.4, delay: 0.1 }}
            />
            <motion.circle
              cx="9" cy="7" r="4"
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ duration: 0.3, delay: 0.3, type: "spring" }}
            />
            <motion.path
              d="M23 21v-2a4 4 0 0 0-3-3.87"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.4, delay: 0.4 }}
            />
            <motion.path
              d="M16 3.13a4 4 0 0 1 0 7.75"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.4, delay: 0.5 }}
            />
          </motion.svg>
        )
      },
    ],
    []
  );

  const logout = () => {
    authStorage.clearAuth();
    navigate("/", { replace: true });
  };

  return (
    <div className="sidebar-layout">
      {/* Sidebar */}
      <aside className="sidebar-aside">
        <div className="sidebar-logo">
          {/* Logo or empty space if handled by top nav */}
        </div>

        <nav className="sidebar-nav">
          {items.map((it) => (
            <NavLink
              key={it.to}
              to={it.to}
              className={({ isActive }) =>
                `sidebar-nav-link${isActive ? " active" : ""}`
              }
            >
              <AnimatedIcon delay={it.delay}>
                {it.icon}
              </AnimatedIcon>

              <span className="sidebar-nav-label">{it.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-divider" />

          {/* Settings Link */}
          <NavLink
            to={settingsPath}
            className={({ isActive }) =>
              `sidebar-settings-link${isActive ? " active" : ""}`
            }
          >
            <AnimatedIcon delay={0.9} pulseColor="rgba(59, 130, 246, 0.15)">
              <motion.svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <motion.path
                  d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.6, delay: 0.2 }}
                />
                <motion.circle
                  cx="12"
                  cy="7"
                  r="4"
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ duration: 0.4, delay: 0.5, type: "spring" }}
                />
              </motion.svg>
            </AnimatedIcon>
            <div className="sidebar-link-info">
              <span className="sidebar-link-title">Settings</span>
              <span className="sidebar-link-subtitle">Profile and integrations</span>
            </div>
          </NavLink>

          {/* Voice Demo Link (Beta) */}
          <NavLink
            to="/voice-demo"
            className={({ isActive }) =>
              `sidebar-settings-link${isActive ? " active" : ""}`
            }
          >
            <AnimatedIcon delay={1.2} pulseColor="rgba(167, 243, 208, 0.15)">
              <motion.svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <motion.path
                  d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.5, delay: 0.1 }}
                />
                <motion.path
                  d="M19 10v2a7 7 0 0 1-14 0v-2"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.5, delay: 0.3 }}
                />
                <motion.line
                  x1="12" y1="19" x2="12" y2="23"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.3, delay: 0.5 }}
                />
                <motion.line
                  x1="8" y1="23" x2="16" y2="23"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.3, delay: 0.6 }}
                />
              </motion.svg>
            </AnimatedIcon>
            <div className="sidebar-link-info">
              <span className="sidebar-link-title">Voice Demo</span>
              <span className="sidebar-beta-tag">BETA PREVIEW</span>
            </div>
          </NavLink>

          {/* Create Job Post Button */}
          <motion.button
            type="button"
            onClick={() => navigate("/create-job-post")}
            whileHover={{ y: -1, scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="sidebar-create-btn"
          >
            <motion.svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="#10b981"
              animate={{ scale: [1, 1.2, 1], rotate: [0, 15, -15, 0] }}
              transition={{ duration: 2, repeat: Infinity }}
            >
              <path d="M12 3L14.5 9.5L21 12L14.5 14.5L12 21L9.5 14.5L3 12L9.5 9.5L12 3Z" />
            </motion.svg>
            Create Job Post
          </motion.button>

          <motion.button
            type="button"
            className="btn nav-btn solid sidebar-logout-btn"
            onClick={logout}
            whileHover={{ y: -1, scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
          >
            Log out
          </motion.button>
        </div>

      </aside>

      {/* Main area */}
      <div className="sidebar-main">{children}</div>
    </div>
  );
}
