import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { UserRole } from "@talentscout/shared";
import WorkspaceLayout from "../components/WorkspaceLayout";
import StaffNotifications from "../components/StaffNotifications";
import { authStorage } from "../config/authStorage";
import { normalizeRole } from "../config/roles";
import { getRecruiterNavGroups, getAdminCombinedNavGroups } from "./navConfig";

export default function HrLayout({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();

  // Reactive role — re-evaluates when profile-updated fires (e.g. after token refresh).
  const [userTick, setUserTick] = useState(0);
  useEffect(() => {
    const handler = () => setUserTick((n) => n + 1);
    window.addEventListener("mts:profile-updated", handler);
    return () => window.removeEventListener("mts:profile-updated", handler);
  }, []);
  void userTick;

  const isAdmin = normalizeRole(authStorage.getUser()?.role) === UserRole.Admin;

  // Admins always see admin-first combined nav regardless of whether they are on
  // /admin/* (AdminLayout) or /hr/* (HrLayout). This prevents the sidebar from
  // re-ordering itself when crossing the layout boundary.
  const navGroups = isAdmin
    ? getAdminCombinedNavGroups(t)
    : getRecruiterNavGroups(t);

  return (
    <WorkspaceLayout
      shellClassName="hr-layout"
      eyebrow={isAdmin ? t("workspace.adminEyebrow") : t("workspace.recruiterEyebrow")}
      title="Talent Scout"
      description={isAdmin ? t("workspace.adminDescription") : t("workspace.recruiterDescription")}
      navGroups={navGroups}
      topbarActions={<StaffNotifications />}
    >
      {children}
    </WorkspaceLayout>
  );
}
