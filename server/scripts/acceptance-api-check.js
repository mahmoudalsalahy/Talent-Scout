const base = process.env.API_BASE || "http://localhost:5000";
const results = [];

function addResult(name, ok, details = "") {
  results.push({ name, ok, details });
}

function genEmail(prefix, domain) {
  return `${prefix}.${Date.now()}.${Math.floor(Math.random() * 10000)}@${domain}`;
}

async function request(name, path, options = {}, expectedStatus = 200, validate) {
  try {
    const res = await fetch(`${base}${path}`, options);
    let body = null;
    const contentType = res.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      body = await res.json();
    } else {
      body = await res.text();
    }

    if (res.status !== expectedStatus) {
      addResult(name, false, `expected ${expectedStatus}, got ${res.status}, body=${JSON.stringify(body)}`);
      return { ok: false, status: res.status, body };
    }

    if (validate) {
      const validationMessage = validate(body, res);
      if (validationMessage) {
        addResult(name, false, validationMessage);
        return { ok: false, status: res.status, body };
      }
    }

    addResult(name, true, `status=${res.status}`);
    return { ok: true, status: res.status, body };
  } catch (error) {
    addResult(name, false, `exception: ${error.message}`);
    return { ok: false, status: 0, body: null };
  }
}

(async () => {
  const adminLogin = await request(
    "Admin login",
    "/api/auth/login",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: process.env.ADMIN_EMAIL || "admin@talentscout.local",
        password: process.env.ADMIN_PASSWORD || "Admin@12345",
      }),
    },
    200,
    (body) => (!body?.token || body?.user?.role !== "admin" ? "missing admin token/role" : "")
  );

  const adminToken = adminLogin.body?.token;

  const companies = await request(
    "Get approved companies",
    "/api/companies/approved?query=google",
    {},
    200,
    (body) => (!Array.isArray(body?.companies) || body.companies.length === 0 ? "no approved companies returned" : "")
  );

  const googleCompany = (companies.body?.companies || []).find((company) =>
    Array.isArray(company.domains) && company.domains.some((domain) => String(domain).toLowerCase().includes("google.com"))
  ) || (companies.body?.companies || [])[0];

  const applicantEmail = genEmail("qa.applicant", "gmail.com");
  const applicantSignup = await request(
    "Applicant email signup",
    "/api/auth/register",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role: "applicant",
        email: applicantEmail,
        password: "Applicant@123",
        firstName: "QA",
        lastName: "Applicant",
        title: "Tester",
        phone: "+12025550123",
        location: "Remote",
        linkedinUrl: "https://linkedin.com/in/qa-applicant",
        portfolioUrl: "https://portfolio.example.com",
      }),
    },
    201,
    (body) => (!body?.token || body?.user?.role !== "applicant" ? "applicant signup did not return token/applicant role" : "")
  );

  const applicantToken = applicantSignup.body?.token;

  if (!googleCompany?.id) {
    addResult("Recruiter tests precondition", false, "No approved company available for recruiter signup tests");
  } else {
    const recruiterSuccess = await request(
      "Recruiter signup with approved domain",
      "/api/auth/register",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: "recruiter",
          email: genEmail("qa.hr", "google.com"),
          password: "Recruiter@123",
          fullName: "QA Recruiter",
          companyId: googleCompany.id,
        }),
      },
      201,
      (body) => (!body?.token || body?.user?.role !== "recruiter" ? "recruiter signup did not return token/recruiter role" : "")
    );

    const recruiterToken = recruiterSuccess.body?.token;

    await request(
      "Recruiter signup with mismatched domain rejected",
      "/api/auth/register",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: "recruiter",
          email: genEmail("qa.hr.bad", "example.com"),
          password: "Recruiter@123",
          fullName: "QA Recruiter Bad",
          companyId: googleCompany.id,
        }),
      },
      403,
      (body) =>
        String(body?.message || "").toLowerCase().includes("domain")
          ? ""
          : "expected domain mismatch message"
    );

    await request(
      "Recruiter signup with missing company rejected",
      "/api/auth/register",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: "recruiter",
          email: genEmail("qa.hr.none", "google.com"),
          password: "Recruiter@123",
          fullName: "QA Recruiter Missing Company",
          companyId: "00000000-0000-4000-8000-000000000000",
        }),
      },
      400,
      (body) =>
        String(body?.message || "").toLowerCase().includes("does not exist")
          ? ""
          : "expected company does not exist message"
    );

    const requestDomain = `qacorp${Date.now()}.com`;
    const companyName = `QA Corp ${Date.now()}`;

    const createRequest = await request(
      "Public company request create",
      "/api/company-requests",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName,
          website: `https://${requestDomain}`,
          industry: "Technology",
          requesterName: "QA Requester",
          requesterEmail: genEmail("qa.requester", "gmail.com"),
          domains: `${requestDomain}, careers.${requestDomain}`,
        }),
      },
      201,
      (body) => (!body?.requestId ? "missing requestId" : "")
    );

    const requestId = createRequest.body?.requestId;

    await request(
      "Admin can list pending requests",
      "/api/admin/company-requests?status=pending",
      {
        headers: { Authorization: `Bearer ${adminToken}` },
      },
      200,
      (body) => {
        const exists = Array.isArray(body?.requests) && body.requests.some((item) => item.id === requestId);
        return exists ? "" : "created request not found in pending list";
      }
    );

    const approved = await request(
      "Admin approve company request",
      `/api/admin/company-requests/${requestId}/approve`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ reviewNotes: "approved by QA script" }),
      },
      200,
      (body) => (!body?.company?.id ? "missing approved company in response" : "")
    );

    const approvedCompanyId = approved.body?.company?.id;

    await request(
      "Approved company appears in admin companies list",
      "/api/admin/companies",
      {
        headers: { Authorization: `Bearer ${adminToken}` },
      },
      200,
      (body) => {
        const exists = Array.isArray(body?.companies) && body.companies.some((item) => item.id === approvedCompanyId);
        return exists ? "" : "approved company not found in companies list";
      }
    );

    await request(
      "Recruiter signup works after company approval",
      "/api/auth/register",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: "recruiter",
          email: genEmail("qa.hr.approved", requestDomain),
          password: "Recruiter@123",
          fullName: "QA Approved Recruiter",
          companyId: approvedCompanyId,
        }),
      },
      201,
      (body) => (!body?.token || body?.user?.role !== "recruiter" ? "approved-domain recruiter signup failed" : "")
    );

    await request(
      "Applicant blocked from recruiter jobs endpoint",
      "/api/jobs/my-jobs",
      {
        headers: { Authorization: `Bearer ${applicantToken}` },
      },
      403
    );

    await request(
      "Recruiter allowed on recruiter jobs endpoint",
      "/api/jobs/my-jobs",
      {
        headers: { Authorization: `Bearer ${recruiterToken}` },
      },
      200,
      (body) => (!Array.isArray(body) ? "expected array response for recruiter my-jobs" : "")
    );

    await request(
      "Recruiter blocked from admin endpoint",
      "/api/admin/company-requests?status=pending",
      {
        headers: { Authorization: `Bearer ${recruiterToken}` },
      },
      403
    );

    await request(
      "Applicant blocked from admin endpoint",
      "/api/admin/company-requests?status=pending",
      {
        headers: { Authorization: `Bearer ${applicantToken}` },
      },
      403
    );

    await request(
      "Applicant blocked from applicant-screening recruiter endpoint",
      "/api/applicant-screening",
      {
        headers: { Authorization: `Bearer ${applicantToken}` },
      },
      403
    );

    await request(
      "Recruiter allowed on applicant-screening list endpoint",
      "/api/applicant-screening",
      {
        headers: { Authorization: `Bearer ${recruiterToken}` },
      },
      200,
      (body) => (body && Array.isArray(body.submissions) ? "" : "expected submissions payload")
    );

    await request(
      "Applicant blocked from screening runs endpoint",
      "/api/screening/runs",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${applicantToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      },
      403
    );

    await request(
      "Public jobs endpoint remains public",
      "/api/jobs",
      {},
      200,
      (body) => (!Array.isArray(body) ? "expected array for public jobs" : "")
    );

    await request(
      "Recruiter jobs endpoint requires token",
      "/api/jobs/my-jobs",
      {},
      401
    );
  }

  const passed = results.filter((result) => result.ok).length;
  const failed = results.filter((result) => !result.ok).length;

  console.log("\n=== Acceptance API Test Report ===");
  for (const result of results) {
    console.log(`${result.ok ? "PASS" : "FAIL"} - ${result.name}${result.details ? ` | ${result.details}` : ""}`);
  }
  console.log(`\nSummary: ${passed} passed, ${failed} failed, total ${results.length}`);

  if (failed > 0) {
    process.exitCode = 1;
  }
})();

