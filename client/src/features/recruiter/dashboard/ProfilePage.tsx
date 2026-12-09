import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { authStorage } from "../../../config/authStorage";
import { apiFetch } from "../../../services/api";

function MoreIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="5" cy="12" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="19" cy="12" r="1.8" />
    </svg>
  );
}

function OpenIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 8h8v8" />
      <path d="m8 16 8-8" />
      <path d="M6 5h12a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" />
    </svg>
  );
}

function EditIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 20h4.5L19 9.5 14.5 5 4 15.5V20Z" />
      <path d="m13.5 6 4.5 4.5" />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m4 12 16-8-5 16-3-6-8-2Z" />
      <path d="m12 14 8-10" />
    </svg>
  );
}

export default function ProfilePage() {
  const navigate = useNavigate();
  const [userName, setUserName] = useState("User");
  const [dashboard, setDashboard] = useState({
    stats: {
      totalOpenings: 0,
      newApplicants: 0,
      screened: 0,
      inPipeline: 0,
      shortlisted: 0,
    },
    roles: [],
    schedule: [],
    recentActivity: [],
  });
  const [dashboardError, setDashboardError] = useState("");

  useEffect(() => {
    const userData = authStorage.getUser();
    if (userData) {
      const applicantName = `${userData?.applicant?.first_name || ""} ${userData?.applicant?.last_name || ""}`.trim();
      const displayName =
        userData?.full_name ||
        userData?.username ||
        applicantName ||
        (userData?.email ? userData.email.split("@")[0] : "User");
      setUserName(displayName);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const loadDashboard = async () => {
      setDashboardError("");
      try {
        const data = await apiFetch("/api/auth/dashboard-data");
        if (active) {
          setDashboard((prev) => ({ ...prev, ...data }));
        }
      } catch (err) {
        if (active) {
          setDashboardError(err.message || "Failed to load dashboard data");
        }
      }
    };

    loadDashboard();
    return () => {
      active = false;
    };
  }, []);

  const roles = dashboard.roles || [];
  const schedule = dashboard.schedule || [];
  const recentActivity = dashboard.recentActivity || [];
  const stats = dashboard.stats || {
    totalOpenings: 0,
    newApplicants: 0,
    screened: 0,
    inPipeline: 0,
    shortlisted: 0,
  };

  const totalOpenings = stats.totalOpenings || 0;
  const newApplicants = stats.newApplicants || 0;
  const shortlisted = stats.shortlisted || 0;
  // "Reviewed" = every candidate processed past Applied (screened + shortlisted),
  // matching the server's screened/shortlisted stat split.
  const reviewed = (stats.screened || 0) + shortlisted;
  const shortlistRate = reviewed
    ? Math.round((shortlisted / reviewed) * 100)
    : 0;
  const applicantsPerRole = totalOpenings
    ? (newApplicants / totalOpenings).toFixed(1)
    : "0";

  const scheduleDays = useMemo(() => {
    return Array.from({ length: 6 }).map((_, index) => {
      const date = new Date();
      date.setDate(date.getDate() + index);
      const dayLabel = date.toLocaleDateString("en-US", { weekday: "short" }).charAt(0);
      return {
        key: date.toISOString(),
        day: dayLabel,
        date: String(date.getDate()),
        isActive: index === 0,
      };
    });
  }, []);

  return (
    <div className="profile-root recruiter-profile-page">
      <div className="profile-header">
        <div className="profile-header-copy">
          <p className="eyebrow">Recruiter profile</p>
          <h1 className="profile-title">Hi, {userName}!</h1>
          <p className="profile-subtitle">
            Monitor open roles, screening progress, and candidate movement from one workspace.
          </p>
        </div>
        <div className="profile-stats-group" aria-label="Recruiter dashboard metrics">
          <div>
            <div className="profile-stats-value">{totalOpenings}</div>
            <div className="profile-stats-label">Open roles</div>
          </div>
          <div>
            <div className="profile-stats-value">{newApplicants}</div>
            <div className="profile-stats-label">New applicants</div>
          </div>
          <div>
            <div className="profile-stats-value">{reviewed}</div>
            <div className="profile-stats-label">Reviewed</div>
          </div>
          <div>
            <div className="profile-stats-value">{shortlisted}</div>
            <div className="profile-stats-label">Shortlisted</div>
          </div>
        </div>
      </div>

      {dashboardError && (
        <div className="profile-error" role="alert">
          {dashboardError}
        </div>
      )}

      <div className="profile-grid">
        <div className="glass profile-card profile-card--primary">
          <div className="profile-card-header">
            <div>
              <span className="profile-card-kicker">Pipeline health</span>
              <h2 className="profile-card-title">Role pipeline snapshot</h2>
            </div>
            <div className="profile-btn-group">
              <button type="button" className="profile-btn-icon profile-btn-icon--lg profile-btn-icon--dark" aria-label="More pipeline actions">
                <MoreIcon />
              </button>
              <button type="button" className="profile-btn-icon profile-btn-icon--lg profile-btn-icon--dark" aria-label="Edit pipeline view" onClick={() => navigate("/hr/jobs")}>
                <EditIcon />
              </button>
            </div>
          </div>

          <div className="profile-table-body">
            <div className="profile-table-header">
              <div>Job opening</div>
              <div className="profile-text-center">Applied</div>
              <div className="profile-text-center">Interview</div>
              <div className="profile-text-center">Offer</div>
              <div className="profile-text-center">Hired</div>
            </div>
            {roles.length === 0 ? (
              <div className="profile-empty-state">
                No active roles yet. Create a role to start tracking applicants.
              </div>
            ) : (
              roles.map((job, index) => {
                const roleMeta = [job.jobType, job.experienceLevel].filter(Boolean).join(" - ") || "Role";
                return (
                  <div key={job.id || index} className="profile-table-row">
                    <div>
                      <div className="profile-job-title">{job.title}</div>
                      <div className="profile-job-meta">{roleMeta}</div>
                    </div>
                    <div className="profile-table-cell">{job.applied}</div>
                    <div className="profile-table-cell">{job.interviewSet}</div>
                    <div className="profile-table-cell">{job.offerSent}</div>
                    <div className="profile-table-cell">{job.hired}</div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="glass profile-card profile-card--primary">
          <div className="profile-card-header">
            <div>
              <span className="profile-card-kicker">This week</span>
              <h2 className="profile-card-title">Upcoming work</h2>
            </div>
            <button type="button" className="profile-btn-icon profile-btn-icon--lg profile-btn-icon--light profile-btn-icon--bold" aria-label="Open full schedule" onClick={() => navigate("/hr/applicants")}>
              <OpenIcon />
            </button>
          </div>
          <div className="profile-days-row" aria-label="Upcoming six day schedule">
            {scheduleDays.map((item) => (
              <div key={item.key} className={`profile-day-item${item.isActive ? " profile-day-item--active" : ""}`}>
                <span className="profile-day-letter">{item.day}</span>
                <span className="profile-day-date">{item.date}</span>
              </div>
            ))}
          </div>

          <div className="profile-tabs" aria-label="Schedule categories">
            <span className="profile-tab--active">Screening</span>
            <span className="profile-tab--inactive">Tasks</span>
            <span className="profile-tab--inactive">Interviews</span>
          </div>

          <div className="profile-schedule-list">
            {schedule.length === 0 ? (
              <div className="profile-empty-text">
                No upcoming events yet.
              </div>
            ) : (
              schedule.map((item, index) => (
                <div key={index} className={`profile-schedule-item${item.transparent ? " profile-schedule-item--transparent" : ""}`}>
                  <span className="profile-schedule-time">{item.time}</span>
                  <span className="profile-schedule-separator" aria-hidden="true" />
                  <span>{item.title}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="glass profile-card profile-card--secondary profile-card--centered">
          <div className="profile-card-header profile-card-header--full profile-card-header--sm-mb">
            <h3 className="profile-card-subtitle">Shortlist rate</h3>
            <button type="button" className="profile-btn-icon profile-btn-icon--sm profile-btn-icon--dark" aria-label="More shortlist rate actions">
              <MoreIcon />
            </button>
          </div>

          <div
            className="profile-donut"
            style={{
              background: `conic-gradient(from 0deg, #ffffff ${shortlistRate}%, rgba(255,255,255,0.1) ${shortlistRate}%)`,
            }}
            aria-label={`${shortlistRate}% shortlist rate`}
          >
            <div className="profile-donut-inner">
              <span className="profile-donut-value">{shortlistRate}%</span>
              <span className="profile-donut-label">Shortlisted</span>
            </div>
          </div>

          <div className="profile-ratio-footer">
            <div className="profile-ratio-footer-value">
              {shortlisted} shortlisted / {reviewed} reviewed
            </div>
            <div className="profile-ratio-footer-hint">Trend data appears once roles have history.</div>
          </div>
        </div>

        <div className="glass profile-card profile-card--secondary">
          <div className="profile-card-header profile-card-header--full">
            <h3 className="profile-card-subtitle">Applicants per role</h3>
            <button type="button" className="profile-btn-icon profile-btn-icon--sm profile-btn-icon--light" aria-label="Open applicant ratio details" onClick={() => navigate("/hr/applicants")}>
              <OpenIcon />
            </button>
          </div>

          <div className="profile-applying-stats">
            {newApplicants} applicants / {totalOpenings} roles
          </div>
          <p className="profile-applying-desc">
            Average: {applicantsPerRole} applicants per active role.
          </p>

          <div className="profile-applying-section">
            <div className="profile-big-number">
              {applicantsPerRole}
              <span className="profile-big-number-unit"> avg</span>
            </div>
            <div className="profile-trend-text">Use applicants to compare role demand.</div>
          </div>

          <div className="profile-bar-chart" aria-hidden="true">
            <div className="profile-bar--dim"></div>
            <div className="profile-bar--bright"></div>
          </div>
        </div>

        <div className="glass profile-card profile-card--secondary">
          <div className="profile-card-header profile-card-header--full">
            <h3 className="profile-card-subtitle">Recent activity</h3>
            <button type="button" className="profile-btn-icon profile-btn-icon--sm profile-btn-icon--dark" aria-label="More activity actions">
              <MoreIcon />
            </button>
          </div>

          <div className="profile-activity-list">
            {recentActivity.length === 0 ? (
              <div className="profile-empty-text">No recent activity yet.</div>
            ) : (
              recentActivity.map((act, index) => (
                <div key={index} className="profile-activity-item">
                  <div className="profile-activity-avatar" aria-hidden="true"></div>
                  <div className="profile-activity-text">
                    <strong>{act.name}</strong> {act.action} <br />
                    <span className="profile-activity-time">{act.time}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="profile-chat-widget">
        <div className="profile-chat-header">
          <div className="profile-chat-header-left">
            <div className="profile-chat-indicator" aria-hidden="true"></div>
            <span className="profile-chat-ask">Recruiting assistant</span>
          </div>
          <button type="button" className="profile-chat-expand-btn" aria-label="Open assistant" onClick={() => navigate("/hr/applicants")}>
            <OpenIcon />
          </button>
        </div>
        <div className="profile-chat-body">
          Ready to find top candidates or review your hiring process?
        </div>
        <div className="profile-chat-tags">
          {["Find matches", "View shortlisted", "Check stats"].map((tag) => (
            <span key={tag} className="profile-chat-tag">{tag}</span>
          ))}
        </div>
        <button type="button" className="profile-chat-input" onClick={() => navigate("/hr/applicants")}>
          <span>Ask me anything...</span>
          <SendIcon />
        </button>
      </div>
    </div>
  );
}
