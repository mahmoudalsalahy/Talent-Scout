import { body } from "express-validator";

export const createApplicantValidators = [
  body("firstName")
    .isString()
    .trim()
    .notEmpty()
    .withMessage("firstName is required"),
  body("lastName")
    .isString()
    .trim()
    .notEmpty()
    .withMessage("lastName is required"),
  body("title").optional({ checkFalsy: true }).isString().trim(),
  body("phone").optional({ checkFalsy: true }).isString().trim(),
  body("location").optional({ checkFalsy: true }).isString().trim(),
  body("linkedinUrl")
    .optional({ checkFalsy: true })
    .isURL({ require_protocol: false })
    .withMessage("linkedinUrl must be a valid URL"),
  body("portfolioUrl")
    .optional({ checkFalsy: true })
    .isURL({ require_protocol: false })
    .withMessage("portfolioUrl must be a valid URL"),
  body("jobPostId")
    .optional({ checkFalsy: true })
    .isUUID()
    .withMessage("jobPostId must be a valid UUID"),
];

export const publicApplicantValidators = [
  body("firstName")
    .isString()
    .trim()
    .notEmpty()
    .withMessage("firstName is required"),
  body("lastName")
    .isString()
    .trim()
    .notEmpty()
    .withMessage("lastName is required"),
  body("email")
    .isEmail()
    .withMessage("email must be a valid email"),
  body("phone").optional({ checkFalsy: true }).isString().trim(),
  body("githubUrl")
    .optional({ checkFalsy: true })
    .isURL({ require_protocol: false })
    .withMessage("githubUrl must be a valid URL"),
  body("title").optional({ checkFalsy: true }).isString().trim(),
  body("location").optional({ checkFalsy: true }).isString().trim(),
  body("gender").optional({ checkFalsy: true }).isString().trim(),
  body("degree").optional({ checkFalsy: true }).isString().trim(),
  body("linkedinUrl")
    .optional({ checkFalsy: true })
    .isURL({ require_protocol: false })
    .withMessage("linkedinUrl must be a valid URL"),
  body("portfolioUrl")
    .optional({ checkFalsy: true })
    .isURL({ require_protocol: false })
    .withMessage("portfolioUrl must be a valid URL"),
  body("jobPostId")
    .optional({ checkFalsy: true })
    .isUUID()
    .withMessage("jobPostId must be a valid UUID"),
];
