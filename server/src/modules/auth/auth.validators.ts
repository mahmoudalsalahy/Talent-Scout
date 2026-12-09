import { body } from "express-validator";

const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$/;

export const registerValidators = [
  body("email").isEmail().normalizeEmail().withMessage("Invalid email format"),
  body("password")
    .isLength({ min: 8 })
    .withMessage("Password must be at least 8 characters")
    .matches(passwordRegex)
    .withMessage("Password must include uppercase, lowercase, number, and special character"),
  body("role").isIn(["recruiter", "applicant"]).withMessage("Invalid role"),
  body("fullName").optional().isString().trim(),
  body("companyId")
    .if(body("role").equals("recruiter"))
    .notEmpty()
    .withMessage("companyId is required for recruiter"),
  body("firstName")
    .if(body("role").equals("applicant"))
    .notEmpty()
    .withMessage("firstName is required for applicant"),
  body("lastName")
    .if(body("role").equals("applicant"))
    .notEmpty()
    .withMessage("lastName is required for applicant"),
  body("title").optional().isString().trim(),
  body("phone").optional().isString().trim(),
  body("location").optional().isString().trim(),
  body("linkedinUrl").optional().isString().trim(),
  body("portfolioUrl").optional().isString().trim(),
];

export const loginValidators = [
  body("email").isEmail().normalizeEmail().withMessage("Invalid email format"),
  body("password").notEmpty().withMessage("Password is required"),
];

export const googleAuthValidators = [
  body("access_token").notEmpty().withMessage("Access token is required"),
  body("role").optional().isIn(["recruiter", "applicant"]).withMessage("Invalid role"),
  body("companyId")
    .if(body("role").equals("recruiter"))
    .notEmpty()
    .withMessage("companyId is required for recruiter"),
  body("firstName").optional().isString().trim(),
  body("lastName").optional().isString().trim(),
  body("title").optional().isString().trim(),
  body("phone").optional().isString().trim(),
  body("location").optional().isString().trim(),
  body("linkedinUrl").optional().isString().trim(),
  body("portfolioUrl").optional().isString().trim(),
];

export const profileUpdateValidators = [
  body("fullName").optional().isString().trim(),
  body("title").optional().isString().trim(),
  body("email").optional().isEmail().normalizeEmail().withMessage("Invalid email format"),
  body("phone").optional().isString().trim(),
  body("location").optional().isString().trim(),
  body("password")
    .optional({ checkFalsy: true })
    .custom((value) => passwordRegex.test(value))
    .withMessage(
      "Password must be at least 8 characters and include uppercase, lowercase, number, and special character"
    ),
  body("currentPassword")
    .optional({ checkFalsy: true })
    .isString(),
];
