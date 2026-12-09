import { ApplicationStatus, UserRole } from "@talentscout/shared";

export interface CreateApplicationDto {
  applicantId: string;
  jobPostId: string;
  status: ApplicationStatus;
}

export interface AuthUserDto {
  id: string;
  email: string;
  role: UserRole;
}
