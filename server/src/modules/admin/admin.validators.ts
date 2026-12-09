import { body, param, query } from "express-validator";

export const companyRequestStatusQueryValidator = [
  query("status").optional().isIn(["pending", "approved", "rejected"]),
];

export const approveRejectValidators = [
  param("id").isUUID().withMessage("Invalid request id"),
  body("reviewNotes").optional().isString().trim(),
];

export const companyIdParamValidator = [
  param("id").isUUID().withMessage("Invalid company id"),
];

export const addDomainValidators = [
  ...companyIdParamValidator,
  body("domain").notEmpty().withMessage("domain is required"),
  body("isPrimary").optional().isBoolean(),
];

export const deleteDomainValidators = [
  ...companyIdParamValidator,
  param("domain").notEmpty().withMessage("domain is required"),
];
