import { Router, Request, Response } from "express";
import { listApprovedCompanies } from "./companies.controller";

const router = Router();

router.get("/approved", (req: Request, res: Response) => listApprovedCompanies(req, res));

export default router;
