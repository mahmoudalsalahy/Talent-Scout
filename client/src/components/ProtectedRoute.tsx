import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { UserRole } from "@talentscout/shared";
import { useAuthState } from "../hooks/useAuthState";
import {
  getDefaultRouteForRole,
  normalizeRole,
  ROLE_LABELS,
} from "../config/roles";

export const AUTH_GUARD_NOTICE_KEY = "auth_guard_notice";

type ProtectedRouteProps = {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
};

export default function ProtectedRoute({
  children,
  allowedRoles,
}: ProtectedRouteProps) {
  const location = useLocation();
  const { token, user } = useAuthState();
  const role = normalizeRole(user?.role);

  if (!token || !role) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  // Admin is a superuser and may enter any role's workspace (it operates its own
  // recruiter workspace in addition to the admin pages).
  if (
    allowedRoles &&
    allowedRoles.length > 0 &&
    role !== UserRole.Admin &&
    !allowedRoles.includes(role)
  ) {
    const requiredRoles = allowedRoles.map((allowedRole) => ROLE_LABELS[allowedRole]).join(" / ");
    const currentRoleLabel = ROLE_LABELS[role];
    const notice = `Access denied. ${requiredRoles} only. You are signed in as ${currentRoleLabel}.`;

    if (window.sessionStorage.getItem(AUTH_GUARD_NOTICE_KEY) !== notice) {
      window.sessionStorage.setItem(AUTH_GUARD_NOTICE_KEY, notice);
    }

    return <Navigate to={getDefaultRouteForRole(role)} replace />;
  }

  return <>{children}</>;
}
