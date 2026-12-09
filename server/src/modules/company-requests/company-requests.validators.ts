import { body } from "express-validator";

export const createCompanyRequestValidators = [
  body("companyName").notEmpty().withMessage("companyName is required"),
  body("website").optional().isString().trim(),
  body("industry").optional().isString().trim(),
  body("requesterName").notEmpty().withMessage("requesterName is required"),
  body("requesterEmail").isEmail().normalizeEmail().withMessage("Invalid requesterEmail"),
  body("domains")
    .custom((value) => {
      if (Array.isArray(value)) {
        return value.length > 0;
      }
      if (typeof value === "string") {
        return value.trim().length > 0;
      }
      return false;
    })
    .withMessage("domains is required"),
];
