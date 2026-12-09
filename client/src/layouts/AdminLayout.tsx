import React from "react";
import { useTranslation } from "react-i18next";
import WorkspaceLayout from "../components/WorkspaceLayout";
import StaffNotifications from "../components/StaffNotifications";
import { getAdminCombinedNavGroups } from "./navConfig";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();

  // Admins keep every admin function and also get the full recruiter workspace.
  return (
    <WorkspaceLayout
      shellClassName="admin-layout"
      eyebrow={t("workspace.adminEyebrow")}
      title="Talent Scout"
      description={t("workspace.adminDescription")}
      navGroups={getAdminCombinedNavGroups(t)}
      topbarActions={<StaffNotifications />}
    >
      {children}
    </WorkspaceLayout>
  );
}
