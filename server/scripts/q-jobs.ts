import pool from "../src/config/db";
(async () => {
  const all = await pool.query("SELECT id, recruiter_id, title, status, deleted_at FROM job_posts ORDER BY created_at DESC LIMIT 50");
  console.log("Total rows:", all.rowCount);
  for (const r of all.rows) console.log(`- ${String(r.id).slice(0,8)} | rec=${String(r.recruiter_id).slice(0,8)} | ${r.status} | del=${r.deleted_at?'Y':'N'} | ${r.title}`);
  const grp = await pool.query("SELECT status, COUNT(*)::int FROM job_posts WHERE deleted_at IS NULL GROUP BY status");
  console.log("\nBy status (not deleted):", grp.rows);
  const recs = await pool.query("SELECT r.id, r.user_id, u.email FROM recruiters r JOIN users u ON u.id=r.user_id");
  console.log("\nRecruiters:", recs.rows.map(r=>({id:String(r.id).slice(0,8), email:r.email})));
  await pool.end();
})();
