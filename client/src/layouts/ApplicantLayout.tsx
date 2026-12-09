import React from "react";
import { useTranslation } from "react-i18next";
import ApplicantNotifications from "../components/ApplicantNotifications";
import WorkspaceLayout from "../components/WorkspaceLayout";
import { getApplicantNavGroups } from "./navConfig";

export default function ApplicantLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { t } = useTranslation();

  return (
    <WorkspaceLayout
      shellClassName="applicant-layout"
      eyebrow={t("workspace.candidateEyebrow")}
      title="Talent Scout"
      description={t("workspace.candidateDescription")}
      navGroups={getApplicantNavGroups(t)}
      topbarActions={<ApplicantNotifications />}
    >
      {children}
    </WorkspaceLayout>
  );
}
