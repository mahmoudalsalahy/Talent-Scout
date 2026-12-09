// Compatibility mount. Applicant submissions now live under /api/applicants,
// but older recruiter screens and acceptance checks still call /api/applicant-screening.
import applicantsRoutes from "./applicants.routes";

export default applicantsRoutes;
