import { Request, Response } from "express";
import pool from "../../config/db";

type Range = "week" | "month" | "quarter";

const RANGE_DAYS: Record<Range, number> = {
  week: 7,
  month: 30,
  quarter: 90,
};

const RANGE_LABEL: Record<Range, string> = {
  week: "This Week",
  month: "This Month",
  quarter: "Last 90 Days",
};

const FUNNEL_STAGES = [
  "Applied",
  "Screened",
  "Assessment",
  "Interview",
  "Offer",
] as const;

function pctChange(current: number, previous: number): number | null {
  if (previous <= 0) {
    if (current <= 0) return 0;
    return null;
  }
  return ((current - previous) / previous) * 100;
}

function safeNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export async function getRecruiterAnalytics(req: Request, res: Response) {
  try {
    const user = req.user;
    if (!user) return res.status(401).json({ message: "Unauthorized" });
    const userId = user.userId;

    const requested = String(req.query.range || "month").toLowerCase();
    const range: Range = (["week", "month", "quarter"].includes(requested)
      ? requested
      : "month") as Range;
    const days = RANGE_DAYS[range];

    const recruiterRow = await pool.query(
      "SELECT id FROM recruiters WHERE user_id = $1",
      [userId]
    );
    if (recruiterRow.rows.length === 0) {
      return res.status(404).json({ message: "Recruiter profile not found" });
    }
    const recruiterId = recruiterRow.rows[0].id as string;

    // ------ Funnel + totals (current period) ------
    const funnelSql = `
      SELECT s.status, COUNT(*)::int AS count
      FROM applicant_submissions s
      JOIN job_posts j ON s.job_post_id = j.id
      WHERE j.recruiter_id = $1
        AND s.created_at >= NOW() - ($2 || ' days')::interval
      GROUP BY s.status
    `;
    const funnelRes = await pool.query(funnelSql, [recruiterId, String(days)]);
    const funnelMap: Record<string, number> = {};
    for (const r of funnelRes.rows) funnelMap[r.status] = safeNum(r.count);

    // Cumulative funnel: each later stage counts itself + all later stages.
    // (A submission currently at "Interview" has already been "Applied" and "Screened".)
    const stageOrder = [
      "Applied",
      "Screened",
      "Assessment",
      "Interview",
      "Offer",
      "Waitlist",
      "Rejected",
    ];
    const stageIndex: Record<string, number> = {};
    stageOrder.forEach((s, i) => (stageIndex[s] = i));
    function cumulativeAtLeast(stage: string): number {
      // Anyone whose current status index >= stage index AND not in Rejected/Waitlist
      // (those are terminal off-funnel) counts. But "Applied" should count everyone.
      const target = stageIndex[stage];
      let total = 0;
      for (const [status, count] of Object.entries(funnelMap)) {
        const idx = stageIndex[status];
        if (idx === undefined) continue;
        if (status === "Waitlist" || status === "Rejected") {
          // Treat them as having reached at least Applied.
          if (target === stageIndex["Applied"]) total += count;
          continue;
        }
        if (idx >= target) total += count;
      }
      return total;
    }

    const funnel = FUNNEL_STAGES.map((label) => ({
      label,
      value: cumulativeAtLeast(label),
    }));

    const totalApplicants = funnel[0].value;
    const totalHires = funnel[funnel.length - 1].value; // Offer
    const screened = cumulativeAtLeast("Screened");
    const assessment = cumulativeAtLeast("Assessment");
    const interview = cumulativeAtLeast("Interview");

    const funnelRates = [
      {
        label: "Screen Rate",
        value: totalApplicants > 0 ? screened / totalApplicants : 0,
      },
      {
        label: "Assessment Rate",
        value: screened > 0 ? assessment / screened : 0,
      },
      {
        label: "Interview Rate",
        value: assessment > 0 ? interview / assessment : 0,
      },
      {
        label: "Hire Rate",
        value: interview > 0 ? totalHires / interview : 0,
      },
    ];

    // ------ Previous-period totals (for KPI deltas) ------
    const prevRes = await pool.query(
      `
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE s.status = 'Offer')::int AS hires
      FROM applicant_submissions s
      JOIN job_posts j ON s.job_post_id = j.id
      WHERE j.recruiter_id = $1
        AND s.created_at >= NOW() - ($2 || ' days')::interval
        AND s.created_at <  NOW() - ($3 || ' days')::interval
    `,
      [recruiterId, String(days * 2), String(days)]
    );
    const prevTotal = safeNum(prevRes.rows[0]?.total);
    const prevHires = safeNum(prevRes.rows[0]?.hires);

    const conversion =
      totalApplicants > 0 ? (totalHires / totalApplicants) * 100 : 0;
    const prevConversion = prevTotal > 0 ? (prevHires / prevTotal) * 100 : 0;

    // ------ AI Accuracy (avg final_score for recruiter's screening runs) ------
    const aiRes = await pool.query(
      `
      SELECT
        AVG(sr.final_score)::float AS avg_score,
        AVG(sr.experience_years)::float AS avg_years,
        COUNT(sr.item_id)::int AS scored_count
      FROM screening_results sr
      JOIN screening_run_items sri ON sri.id = sr.item_id
      JOIN screening_runs run ON run.id = sri.run_id
      WHERE run.recruiter_user_id = $1
        AND sr.created_at >= NOW() - ($2 || ' days')::interval
        AND sr.final_score IS NOT NULL
    `,
      [userId, String(days)]
    );
    const aiAvg = safeNum(aiRes.rows[0]?.avg_score, 0);
    const aiAvgPct = aiAvg <= 1 ? aiAvg * 100 : aiAvg; // tolerate 0-1 vs 0-100

    const aiPrevRes = await pool.query(
      `
      SELECT AVG(sr.final_score)::float AS avg_score
      FROM screening_results sr
      JOIN screening_run_items sri ON sri.id = sr.item_id
      JOIN screening_runs run ON run.id = sri.run_id
      WHERE run.recruiter_user_id = $1
        AND sr.created_at >= NOW() - ($2 || ' days')::interval
        AND sr.created_at <  NOW() - ($3 || ' days')::interval
        AND sr.final_score IS NOT NULL
    `,
      [userId, String(days * 2), String(days)]
    );
    const aiPrev = safeNum(aiPrevRes.rows[0]?.avg_score, 0);
    const aiPrevPct = aiPrev <= 1 ? aiPrev * 100 : aiPrev;

    // ------ Time to Hire (avg days from created_at to now for Offer subs) ------
    const tthRes = await pool.query(
      `
      SELECT
        AVG(EXTRACT(EPOCH FROM (NOW() - s.created_at)) / 86400.0)::float AS avg_days
      FROM applicant_submissions s
      JOIN job_posts j ON s.job_post_id = j.id
      WHERE j.recruiter_id = $1
        AND s.status = 'Offer'
        AND s.created_at >= NOW() - ($2 || ' days')::interval
    `,
      [recruiterId, String(days)]
    );
    const tth = safeNum(tthRes.rows[0]?.avg_days, 0);

    const tthPrevRes = await pool.query(
      `
      SELECT
        AVG(EXTRACT(EPOCH FROM (NOW() - s.created_at)) / 86400.0)::float AS avg_days
      FROM applicant_submissions s
      JOIN job_posts j ON s.job_post_id = j.id
      WHERE j.recruiter_id = $1
        AND s.status = 'Offer'
        AND s.created_at >= NOW() - ($2 || ' days')::interval
        AND s.created_at <  NOW() - ($3 || ' days')::interval
    `,
      [recruiterId, String(days * 2), String(days)]
    );
    const tthPrev = safeNum(tthPrevRes.rows[0]?.avg_days, 0);

    // ------ Experience distribution (buckets) ------
    const expRes = await pool.query(
      `
      SELECT
        CASE
          WHEN sr.experience_years <= 2 THEN '0-2 yrs'
          WHEN sr.experience_years <= 5 THEN '3-5 yrs'
          WHEN sr.experience_years <= 8 THEN '6-8 yrs'
          ELSE '9+ yrs'
        END AS bucket,
        COUNT(*)::int AS count
      FROM screening_results sr
      JOIN screening_run_items sri ON sri.id = sr.item_id
      JOIN screening_runs run ON run.id = sri.run_id
      WHERE run.recruiter_user_id = $1
        AND sr.created_at >= NOW() - ($2 || ' days')::interval
        AND sr.experience_years IS NOT NULL
      GROUP BY bucket
    `,
      [userId, String(days)]
    );
    const expBuckets = ["0-2 yrs", "3-5 yrs", "6-8 yrs", "9+ yrs"];
    const expCount: Record<string, number> = {};
    let expTotal = 0;
    for (const r of expRes.rows) {
      expCount[r.bucket] = safeNum(r.count);
      expTotal += safeNum(r.count);
    }
    const experience = expBuckets.map((label) => ({
      label,
      pct: expTotal > 0 ? Math.round(((expCount[label] || 0) / expTotal) * 100) : 0,
      count: expCount[label] || 0,
    }));

    // ------ AI score histogram ------
    const scoreRes = await pool.query(
      `
      SELECT
        CASE
          WHEN s.pct < 60 THEN '50-60'
          WHEN s.pct < 70 THEN '60-70'
          WHEN s.pct < 80 THEN '70-80'
          WHEN s.pct < 90 THEN '80-90'
          ELSE '90-100'
        END AS bucket,
        COUNT(*)::int AS count
      FROM (
        SELECT
          CASE WHEN sr.final_score <= 1
               THEN sr.final_score * 100
               ELSE sr.final_score
          END AS pct
        FROM screening_results sr
        JOIN screening_run_items sri ON sri.id = sr.item_id
        JOIN screening_runs run ON run.id = sri.run_id
        WHERE run.recruiter_user_id = $1
          AND sr.created_at >= NOW() - ($2 || ' days')::interval
          AND sr.final_score IS NOT NULL
      ) s
      WHERE s.pct >= 50
      GROUP BY bucket
    `,
      [userId, String(days)]
    );
    const scoreBucketLabels = ["50-60", "60-70", "70-80", "80-90", "90-100"];
    const scoreMap: Record<string, number> = {};
    for (const r of scoreRes.rows) scoreMap[r.bucket] = safeNum(r.count);
    const scores = scoreBucketLabels.map((label) => ({
      label,
      value: scoreMap[label] || 0,
    }));

    // ------ Weekly trend: 4 evenly-spaced buckets across the range ------
    const buckets = 4;
    const bucketDays = days / buckets;
    const trendRes = await pool.query(
      `
      WITH params AS (
        SELECT
          NOW() - ($2 || ' days')::interval AS start_at,
          ($3)::float AS bucket_days
      ),
      subs AS (
        SELECT
          s.created_at,
          s.status
        FROM applicant_submissions s
        JOIN job_posts j ON s.job_post_id = j.id
        WHERE j.recruiter_id = $1
          AND s.created_at >= NOW() - ($2 || ' days')::interval
      )
      SELECT
        FLOOR(EXTRACT(EPOCH FROM (subs.created_at - params.start_at))
              / (params.bucket_days * 86400.0))::int AS bucket,
        COUNT(*)::int AS applied,
        COUNT(*) FILTER (
          WHERE subs.status IN ('Screened','Assessment','Interview','Offer')
        )::int AS screened,
        COUNT(*) FILTER (WHERE subs.status = 'Offer')::int AS hires
      FROM subs, params
      GROUP BY bucket
      ORDER BY bucket
    `,
      [recruiterId, String(days), String(bucketDays)]
    );
    const trendBuckets = Array.from({ length: buckets }, (_, i) => ({
      label: `W${i + 1}`,
      applied: 0,
      screened: 0,
      hires: 0,
    }));
    for (const r of trendRes.rows) {
      const idx = Math.max(0, Math.min(buckets - 1, safeNum(r.bucket)));
      trendBuckets[idx].applied += safeNum(r.applied);
      trendBuckets[idx].screened += safeNum(r.screened);
      trendBuckets[idx].hires += safeNum(r.hires);
    }

    // ------ Active jobs (context badge) ------
    const jobsRes = await pool.query(
      `
      SELECT COUNT(*)::int AS active
      FROM job_posts
      WHERE recruiter_id = $1
        AND status = 'active'
        AND deleted_at IS NULL
    `,
      [recruiterId]
    );
    const activeJobs = safeNum(jobsRes.rows[0]?.active);

    return res.json({
      range,
      rangeLabel: RANGE_LABEL[range],
      days,
      activeJobs,
      kpis: {
        totalApplicants: {
          value: totalApplicants,
          previous: prevTotal,
          deltaPct: pctChange(totalApplicants, prevTotal),
        },
        conversionRate: {
          value: conversion,
          previous: prevConversion,
          deltaPoints: conversion - prevConversion,
        },
        aiAccuracy: {
          value: aiAvgPct,
          previous: aiPrevPct,
          deltaPoints: aiAvgPct - aiPrevPct,
          sampleSize: safeNum(aiRes.rows[0]?.scored_count),
        },
        timeToHire: {
          value: tth,
          previous: tthPrev,
          deltaDays: tth - tthPrev,
        },
      },
      funnel,
      funnelRates,
      experience,
      scores,
      trend: trendBuckets,
    });
  } catch (err) {
    console.error("[analytics] error", err);
    return res
      .status(500)
      .json({ message: "Failed to load analytics" });
  }
}

export async function getActivityFeed(req: Request, res: Response) {
  try {
    const user = req.user;
    if (!user) return res.status(401).json({ message: "Unauthorized" });

    let limit = Number(req.query.limit);
    if (!limit || isNaN(limit) || limit > 50) limit = 20;

    let recruiterId: string;
    const recruiterRow = await pool.query(
      "SELECT id FROM recruiters WHERE user_id = $1",
      [user.userId]
    );
    if (recruiterRow.rows.length === 0) {
      return res.status(404).json({ message: "Recruiter profile not found" });
    }
    recruiterId = recruiterRow.rows[0].id;

    // Fetch notifications related to submissions on this recruiter's jobs
    const feedRes = await pool.query(
      `
      SELECT
        nl.id,
        nl.event_type,
        nl.payload,
        nl.created_at,
        s.first_name,
        s.last_name,
        s.email,
        s.id AS submission_id,
        j.id AS job_post_id,
        j.title AS job_title
      FROM notification_logs nl
      JOIN applicant_submissions s ON nl.submission_id = s.id
      JOIN job_posts j ON s.job_post_id = j.id
      WHERE j.recruiter_id = $1
      ORDER BY nl.created_at DESC
      LIMIT $2
      `,
      [recruiterId, limit]
    );

    const activities = feedRes.rows.map(row => ({
      id: row.id,
      type: row.event_type,
      payload: row.payload,
      createdAt: row.created_at,
      applicant: {
        id: row.submission_id,
        name: `${row.first_name || ""} ${row.last_name || ""}`.trim() || row.email,
      },
      job: {
        id: row.job_post_id,
        title: row.job_title,
      }
    }));

    return res.json({ activities });
  } catch (err) {
    console.error("[analytics] getActivityFeed error", err);
    return res.status(500).json({ message: "Failed to load activity feed" });
  }
}

