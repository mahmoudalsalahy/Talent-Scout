import { Router, Request, Response } from "express";
import { authenticateToken } from "../../middlewares/auth.middleware";
import { requireRole } from "../../middlewares/role.middleware";
import { UserRole } from "@talentscout/shared";
import { validateRequest } from "../../middlewares/error.middleware";
import {
  addCompanyDomain,
  approveCompanyRequest,
  deleteCompanyDomain,
  listCompanies,
  listCompanyRequests,
  rejectCompanyRequest,
} from "./admin.controller";
import {
  addDomainValidators,
  approveRejectValidators,
  companyRequestStatusQueryValidator,
  deleteDomainValidators,
} from "./admin.validators";

const router = Router();

router.use(authenticateToken, requireRole(UserRole.Admin));

router.get(
  "/company-requests",
  companyRequestStatusQueryValidator,
  validateRequest,
  (req: Request, res: Response) => listCompanyRequests(req, res)
);

router.post(
  "/company-requests/:id/approve",
  approveRejectValidators,
  validateRequest,
  (req: Request, res: Response) => approveCompanyRequest(req, res)
);

router.post(
  "/company-requests/:id/reject",
  approveRejectValidators,
  validateRequest,
  (req: Request, res: Response) => rejectCompanyRequest(req, res)
);

router.get("/companies", (req: Request, res: Response) => listCompanies(req, res));

router.post(
  "/companies/:id/domains",
  addDomainValidators,
  validateRequest,
  (req: Request, res: Response) => addCompanyDomain(req, res)
);

router.delete(
  "/companies/:id/domains/:domain",
  deleteDomainValidators,
  validateRequest,
  (req: Request, res: Response) => deleteCompanyDomain(req, res)
);

export default router;
