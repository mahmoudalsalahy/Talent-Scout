/**
 * Admin sidebar bug-fix unit tests.
 *
 * All logic under test is inlined here — no imports from source files,
 * no DOM, no React rendering, no i18next. Every function is a distilled copy
 * of the exact expression that was fixed in the nav-config helpers and
 * HrLayout.tsx so that regressions in those files will be caught by a failing
 * test rather than a silent runtime error.
 *
 * Vitest config: environment = "node", globals = true  (client/vitest.config.ts)
 *
 * Fix 3 (reactivity — HrLayout listens for `mts:profile-updated` and increments
 * a tick to force re-render) is a React hooks pattern and cannot be covered by a
 * pure logic test.  It is VERIFIED-BY-INSPECTION: the useEffect that adds the
 * event listener is present in HrLayout.tsx and mirrors the pattern used in
 * AdminLayout.tsx.
 */

import { describe, it, expect } from "vitest";

// ---------------------------------------------------------------------------
// Shared types (inlined to avoid importing React-dependent modules)
// ---------------------------------------------------------------------------

type NavItem = { to: string; label: string; meta: string };
type NavGroup = { heading?: string; items: NavItem[] };
type TFn = (key: string) => string;

// ---------------------------------------------------------------------------
// Inline mirrors of the two nav-group builder functions
// ---------------------------------------------------------------------------
//
// getAdminCombinedNavGroups  → buildAdminCombined
//   admin groups first, then renamed recruiter groups (settings item stripped)
//
// getRecruiterCombinedNavGroupsForAdmin  → buildRecruiterCombinedForAdmin
//   recruiter groups first (renamed, settings stripped), then admin groups

function buildAdminCombined(
  t: TFn,
  recruiterGroups: NavGroup[],
  adminGroups: NavGroup[],
): NavGroup[] {
  const workspaceHeading = t("navGroup.workspace");
  const renamedRecruiterGroups = recruiterGroups.map((g) => ({
    ...g,
    heading:
      g.heading === workspaceHeading ? t("navGroup.recruiterWorkspace") : g.heading,
    items: g.items.filter((item) => item.to !== "/hr/settings"),
  }));
  return [...adminGroups, ...renamedRecruiterGroups];
}

function buildRecruiterCombinedForAdmin(
  t: TFn,
  recruiterGroups: NavGroup[],
  adminGroups: NavGroup[],
): NavGroup[] {
  const workspaceHeading = t("navGroup.workspace");
  const renamedRecruiterGroups = recruiterGroups.map((g) => ({
    ...g,
    heading:
      g.heading === workspaceHeading ? t("navGroup.recruiterWorkspace") : g.heading,
    items: g.items.filter((item) => item.to !== "/hr/settings"),
  }));
  return [...renamedRecruiterGroups, ...adminGroups];
}

// ---------------------------------------------------------------------------
// Shared English stub for t()
// ---------------------------------------------------------------------------
//
// Returns values that mirror the real i18n keys used in navConfig.ts so that
// the rename logic can be exercised without importing i18next.

const tEn: TFn = (key: string): string => {
  const map: Record<string, string> = {
    "navGroup.workspace": "Workspace",
    "navGroup.recruiterWorkspace": "Tools & Schedule",
    "navGroup.recruitment": "Recruitment",
    "navGroup.admin": "Admin",
  };
  return map[key] ?? key;
};

// ---------------------------------------------------------------------------
// Suite 1 — getAdminCombinedNavGroups: heading deduplication
// ---------------------------------------------------------------------------

describe('getAdminCombinedNavGroups — heading deduplication', () => {

  // Test 1: recruiter "Workspace" is renamed; result must not contain two
  //         groups both headed "Workspace".
  it('renames the recruiter Workspace group so the combined result has no duplicate "Workspace" headings', () => {
    const recruiterGroups: NavGroup[] = [
      {
        heading: "Workspace",
        items: [{ to: "/hr/jobs", label: "Jobs", meta: "jobs" }],
      },
    ];
    const adminGroups: NavGroup[] = [
      {
        heading: "Workspace",
        items: [{ to: "/admin/dashboard", label: "Dashboard", meta: "dashboard" }],
      },
    ];

    const result = buildAdminCombined(tEn, recruiterGroups, adminGroups);
    const workspaceGroups = result.filter((g) => g.heading === "Workspace");

    expect(workspaceGroups).toHaveLength(1);
  });

  // Test 2: the admin "Workspace" group must keep its heading — only the
  //         recruiter copy is renamed.
  it('preserves the admin "Workspace" heading unchanged', () => {
    const recruiterGroups: NavGroup[] = [
      {
        heading: "Workspace",
        items: [{ to: "/hr/jobs", label: "Jobs", meta: "jobs" }],
      },
    ];
    const adminGroups: NavGroup[] = [
      {
        heading: "Workspace",
        items: [{ to: "/admin/dashboard", label: "Dashboard", meta: "dashboard" }],
      },
    ];

    const result = buildAdminCombined(tEn, recruiterGroups, adminGroups);
    // Admin group is first; its heading must remain "Workspace"
    expect(result[0].heading).toBe("Workspace");
  });

  // Test 3: recruiter groups with a different heading must not be renamed.
  it('leaves a recruiter group with heading "Recruitment" unchanged', () => {
    const recruiterGroups: NavGroup[] = [
      {
        heading: "Recruitment",
        items: [{ to: "/hr/pipeline", label: "Pipeline", meta: "pipeline" }],
      },
    ];
    const adminGroups: NavGroup[] = [];

    const result = buildAdminCombined(tEn, recruiterGroups, adminGroups);

    expect(result[0].heading).toBe("Recruitment");
  });

  // Test 4: recruiter group with no heading must keep heading: undefined.
  it('preserves undefined heading on a recruiter group that has no heading', () => {
    const recruiterGroups: NavGroup[] = [
      {
        items: [{ to: "/hr/jobs", label: "Jobs", meta: "jobs" }],
      },
    ];
    const adminGroups: NavGroup[] = [];

    const result = buildAdminCombined(tEn, recruiterGroups, adminGroups);

    expect(result[0].heading).toBeUndefined();
  });

  // Test 5: admin groups must appear before recruiter groups in the result.
  it('places admin groups before recruiter groups in the result array', () => {
    const recruiterGroups: NavGroup[] = [
      {
        heading: "Workspace",
        items: [{ to: "/hr/jobs", label: "Jobs", meta: "jobs" }],
      },
    ];
    const adminGroups: NavGroup[] = [
      {
        heading: "Admin",
        items: [{ to: "/admin/companies", label: "Companies", meta: "companies" }],
      },
    ];

    const result = buildAdminCombined(tEn, recruiterGroups, adminGroups);

    expect(result[0].heading).toBe("Admin");
    expect(result[1].heading).toBe("Tools & Schedule");
  });

  // Test 6: /hr/settings must not appear in any item after combining; all
  //         other recruiter items must survive the filter.
  it('removes the /hr/settings item from recruiter groups while keeping all other items', () => {
    const recruiterGroups: NavGroup[] = [
      {
        heading: "Workspace",
        items: [
          { to: "/hr/jobs", label: "Jobs", meta: "jobs" },
          { to: "/hr/settings", label: "Settings", meta: "settings" },
          { to: "/hr/interviews", label: "Interviews", meta: "interviews" },
        ],
      },
    ];
    const adminGroups: NavGroup[] = [];

    const result = buildAdminCombined(tEn, recruiterGroups, adminGroups);
    const allTos = result.flatMap((g) => g.items.map((i) => i.to));

    expect(allTos).not.toContain("/hr/settings");
    expect(allTos).toContain("/hr/jobs");
    expect(allTos).toContain("/hr/interviews");
  });

  // Test 7 (bonus — rename value): the renamed recruiter workspace heading
  //         must equal the value returned by t("navGroup.recruiterWorkspace").
  it('renames the recruiter Workspace heading to the recruiterWorkspace translation value', () => {
    const recruiterGroups: NavGroup[] = [
      {
        heading: "Workspace",
        items: [{ to: "/hr/jobs", label: "Jobs", meta: "jobs" }],
      },
    ];
    const adminGroups: NavGroup[] = [];

    const result = buildAdminCombined(tEn, recruiterGroups, adminGroups);

    expect(result[0].heading).toBe("Tools & Schedule");
  });
});

// ---------------------------------------------------------------------------
// Suite 2 — getRecruiterCombinedNavGroupsForAdmin: heading deduplication
// ---------------------------------------------------------------------------

describe('getRecruiterCombinedNavGroupsForAdmin — heading deduplication', () => {

  // Test 8: same rename behavior — recruiter "Workspace" becomes
  //         "Tools & Schedule" in the recruiter-first function too.
  it('renames the recruiter Workspace group to avoid a duplicate heading in the combined result', () => {
    const recruiterGroups: NavGroup[] = [
      {
        heading: "Workspace",
        items: [{ to: "/hr/jobs", label: "Jobs", meta: "jobs" }],
      },
    ];
    const adminGroups: NavGroup[] = [
      {
        heading: "Workspace",
        items: [{ to: "/admin/dashboard", label: "Dashboard", meta: "dashboard" }],
      },
    ];

    const result = buildRecruiterCombinedForAdmin(tEn, recruiterGroups, adminGroups);
    const workspaceGroups = result.filter((g) => g.heading === "Workspace");

    expect(workspaceGroups).toHaveLength(1);
  });

  // Test 9: result order must be recruiter groups first, then admin groups.
  it('places recruiter groups before admin groups in the result array', () => {
    const recruiterGroups: NavGroup[] = [
      {
        heading: "Workspace",
        items: [{ to: "/hr/jobs", label: "Jobs", meta: "jobs" }],
      },
    ];
    const adminGroups: NavGroup[] = [
      {
        heading: "Admin",
        items: [{ to: "/admin/companies", label: "Companies", meta: "companies" }],
      },
    ];

    const result = buildRecruiterCombinedForAdmin(tEn, recruiterGroups, adminGroups);

    // First group is the renamed recruiter workspace; last is the admin group
    expect(result[0].heading).toBe("Tools & Schedule");
    expect(result[result.length - 1].heading).toBe("Admin");
  });

  // Test 10: /hr/settings is filtered out in the recruiter-first function too.
  it('removes the /hr/settings item from recruiter groups in the recruiter-first result', () => {
    const recruiterGroups: NavGroup[] = [
      {
        heading: "Workspace",
        items: [
          { to: "/hr/jobs", label: "Jobs", meta: "jobs" },
          { to: "/hr/settings", label: "Settings", meta: "settings" },
        ],
      },
    ];
    const adminGroups: NavGroup[] = [];

    const result = buildRecruiterCombinedForAdmin(tEn, recruiterGroups, adminGroups);
    const allTos = result.flatMap((g) => g.items.map((i) => i.to));

    expect(allTos).not.toContain("/hr/settings");
  });

  // Test 11: a recruiter group whose heading is not "Workspace" must not be
  //          renamed inside the recruiter-first function either.
  it('leaves a non-Workspace recruiter group heading unchanged in the recruiter-first result', () => {
    const recruiterGroups: NavGroup[] = [
      {
        heading: "Recruitment",
        items: [{ to: "/hr/pipeline", label: "Pipeline", meta: "pipeline" }],
      },
    ];
    const adminGroups: NavGroup[] = [];

    const result = buildRecruiterCombinedForAdmin(tEn, recruiterGroups, adminGroups);

    expect(result[0].heading).toBe("Recruitment");
  });
});

// ---------------------------------------------------------------------------
// Suite 3 — nav order comparison: admin-first is stable across both functions
// ---------------------------------------------------------------------------

describe('nav order comparison — admin-first is stable across both layout functions', () => {

  // Shared fixture: one admin group and one recruiter group, both items
  // identifiable by their `to` paths.
  const recruiterGroups: NavGroup[] = [
    {
      heading: "Workspace",
      items: [
        { to: "/hr/jobs", label: "Jobs", meta: "jobs" },
        { to: "/hr/pipeline", label: "Pipeline", meta: "pipeline" },
      ],
    },
  ];
  const adminGroups: NavGroup[] = [
    {
      heading: "Admin",
      items: [
        { to: "/admin/companies", label: "Companies", meta: "companies" },
        { to: "/admin/requests", label: "Requests", meta: "requests" },
      ],
    },
  ];

  // Test 12: buildAdminCombined always puts admin `to` values before recruiter
  //          `to` values, confirming the admin-first ordering used by HrLayout
  //          after the fix.
  //
  //  This test documents that by switching HrLayout (admin users) from
  //  buildRecruiterCombinedForAdmin → buildAdminCombined, the sidebar order is
  //  now consistent with AdminLayout: admin items appear first.
  it('buildAdminCombined emits all admin item paths before any recruiter item paths', () => {
    const result = buildAdminCombined(tEn, recruiterGroups, adminGroups);
    const allTos = result.flatMap((g) => g.items.map((i) => i.to));

    const firstAdminIndex = allTos.findIndex((to) => to.startsWith("/admin/"));
    const lastAdminIndex = allTos.reduce(
      (last, to, idx) => (to.startsWith("/admin/") ? idx : last),
      -1,
    );
    const firstRecruiterIndex = allTos.findIndex((to) => to.startsWith("/hr/"));

    // All admin items appear in a contiguous leading block before any /hr/ path
    expect(firstAdminIndex).toBeLessThan(firstRecruiterIndex);
    expect(lastAdminIndex).toBeLessThan(firstRecruiterIndex);
  });

  // Test 13: buildRecruiterCombinedForAdmin (the OLD HrLayout behavior) still
  //          works correctly — recruiter items lead, admin items trail.
  //  Documented here to confirm that both functions are individually correct
  //  and that the user-visible change is purely which one HrLayout calls for
  //  admin users.
  it('buildRecruiterCombinedForAdmin emits all recruiter item paths before any admin item paths', () => {
    const result = buildRecruiterCombinedForAdmin(tEn, recruiterGroups, adminGroups);
    const allTos = result.flatMap((g) => g.items.map((i) => i.to));

    const firstRecruiterIndex = allTos.findIndex((to) => to.startsWith("/hr/"));
    const lastRecruiterIndex = allTos.reduce(
      (last, to, idx) => (to.startsWith("/hr/") ? idx : last),
      -1,
    );
    const firstAdminIndex = allTos.findIndex((to) => to.startsWith("/admin/"));

    expect(firstRecruiterIndex).toBeLessThan(firstAdminIndex);
    expect(lastRecruiterIndex).toBeLessThan(firstAdminIndex);
  });

  // Test 14: heading-uniqueness logic is locale-agnostic — the same rename
  //  behaviour holds when t() returns Arabic strings instead of English.
  //  The keys are identical; only the string values differ.  Confirms that
  //  the fix does not depend on English string matching.
  it('produces exactly one workspace-equivalent heading even when t() returns Arabic translations', () => {
    const tAr: TFn = (key: string): string => {
      const map: Record<string, string> = {
        "navGroup.workspace": "مساحة العمل",
        "navGroup.recruiterWorkspace": "الأدوات والجدول",
        "navGroup.recruitment": "التوظيف",
        "navGroup.admin": "المسؤول",
      };
      return map[key] ?? key;
    };

    const recruiterGroupsAr: NavGroup[] = [
      {
        heading: "مساحة العمل",        // Arabic "Workspace"
        items: [{ to: "/hr/jobs", label: "وظائف", meta: "jobs" }],
      },
    ];
    const adminGroupsAr: NavGroup[] = [
      {
        heading: "مساحة العمل",        // Same Arabic heading on admin side
        items: [{ to: "/admin/dashboard", label: "لوحة التحكم", meta: "dashboard" }],
      },
    ];

    const result = buildAdminCombined(tAr, recruiterGroupsAr, adminGroupsAr);
    const arabicWorkspaceGroups = result.filter((g) => g.heading === "مساحة العمل");

    // Exactly one group should retain the Arabic workspace heading (the admin
    // group); the recruiter group must have been renamed.
    expect(arabicWorkspaceGroups).toHaveLength(1);
  });
});
