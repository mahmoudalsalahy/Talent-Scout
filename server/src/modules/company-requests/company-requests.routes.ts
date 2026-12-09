import { Router, Request, Response } from "express";
import { createCompanyRequest } from "./company-requests.controller";
import { createCompanyRequestValidators } from "./company-requests.validators";
import { validateRequest } from "../../middlewares/error.middleware";

const router = Router();

router.post(
  "/",
  createCompanyRequestValidators,
  validateRequest,
  (req: Request, res: Response) => createCompanyRequest(req, res)
);

export default router;
