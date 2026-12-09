-- ============================================================
-- SEED DATA — development / testing
-- Safe to re-run: deletes old dev data first, then re-inserts.
-- Password for all dev users: DevPass@123
-- ============================================================

DELETE FROM notification_logs WHERE id IN (
  'aa000000-0000-0000-0000-000000000001','aa000000-0000-0000-0000-000000000002',
  'aa000000-0000-0000-0000-000000000003','aa000000-0000-0000-0000-000000000004',
  'aa000000-0000-0000-0000-000000000005');
DELETE FROM interview_slots WHERE id IN (
  'ab000000-0000-0000-0000-000000000001','ab000000-0000-0000-0000-000000000002');
DELETE FROM assessment_runs WHERE id IN (
  'ac000000-0000-0000-0000-000000000001','ac000000-0000-0000-0000-000000000002');
DELETE FROM screening_results WHERE item_id IN (
  'f1000000-0000-0000-0000-000000000001','f1000000-0000-0000-0000-000000000002',
  'f1000000-0000-0000-0000-000000000003');
DELETE FROM screening_run_items WHERE id IN (
  'f1000000-0000-0000-0000-000000000001','f1000000-0000-0000-0000-000000000002',
  'f1000000-0000-0000-0000-000000000003');
DELETE FROM screening_runs WHERE id IN (
  'f0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000002');
DELETE FROM applicant_submissions WHERE id IN (
  'e0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000002',
  'e0000000-0000-0000-0000-000000000003','e0000000-0000-0000-0000-000000000004',
  'e0000000-0000-0000-0000-000000000005');
DELETE FROM job_posts WHERE id IN (
  'd0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000002',
  'd0000000-0000-0000-0000-000000000003');
DELETE FROM applicants WHERE id = 'c1000000-0000-0000-0000-000000000001';
DELETE FROM recruiters WHERE id = 'c0000000-0000-0000-0000-000000000001';
DELETE FROM company_requests WHERE id IN (
  'b2000000-0000-0000-0000-000000000001','b2000000-0000-0000-0000-000000000002');
DELETE FROM company_domains WHERE id IN (
  'b1000000-0000-0000-0000-000000000001','b1000000-0000-0000-0000-000000000002');
DELETE FROM companies WHERE id IN (
  'b0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000002');
DELETE FROM users WHERE email IN ('admin@talentscout.dev','recruiter@talentscout.dev','applicant@talentscout.dev');

-- 1) users
INSERT INTO users (id, email, password_hash, role, full_name, is_verified, auth_provider)
VALUES
  ('a0000000-0000-0000-0000-000000000001', 'admin@talentscout.dev',
   '$argon2id$v=19$m=65536,t=3,p=4$ogZ3cqF5GUxKJO9dl8/jng$YGRLjkA60Y54nZMg0exUfApNAQKYA8ISxq6qTlK/wvQ',
   'admin', 'Dev Admin', true, 'email'),

  ('a0000000-0000-0000-0000-000000000002', 'recruiter@talentscout.dev',
   '$argon2id$v=19$m=65536,t=3,p=4$ogZ3cqF5GUxKJO9dl8/jng$YGRLjkA60Y54nZMg0exUfApNAQKYA8ISxq6qTlK/wvQ',
   'recruiter', 'Dev Recruiter', true, 'email'),

  ('a0000000-0000-0000-0000-000000000003', 'applicant@talentscout.dev',
   '$argon2id$v=19$m=65536,t=3,p=4$ogZ3cqF5GUxKJO9dl8/jng$YGRLjkA60Y54nZMg0exUfApNAQKYA8ISxq6qTlK/wvQ',
   'applicant', 'Dev Applicant', true, 'email')
ON CONFLICT (email) DO NOTHING;

-- 2) companies
INSERT INTO companies (id, name, slug, industry, is_approved, created_by)
VALUES
  ('b0000000-0000-0000-0000-000000000001', 'TalentScout Inc.', 'talentscout-inc', 'Technology', true,
   'a0000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000002', 'Acme Corp', 'acme-corp', 'Manufacturing', true,
   'a0000000-0000-0000-0000-000000000001')
ON CONFLICT (slug) DO NOTHING;

-- 3) company_domains
INSERT INTO company_domains (id, company_id, domain, is_primary)
VALUES
  ('b1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'talentscout.dev', true),
  ('b1000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', 'acme.com', true)
ON CONFLICT (company_id, domain) DO NOTHING;

-- 4) company_requests (one pending, one approved)
INSERT INTO company_requests (id, company_name, website, industry, requester_name, requester_email, requested_domains, status)
VALUES
  ('b2000000-0000-0000-0000-000000000001', 'Startup Labs', 'https://startuplabs.io', 'Technology',
   'Sara Ahmed', 'sara@startuplabs.io', ARRAY['startuplabs.io'], 'pending'),
  ('b2000000-0000-0000-0000-000000000002', 'Acme Corp', 'https://acme.com', 'Manufacturing',
   'John Acme', 'john@acme.com', ARRAY['acme.com'], 'approved')
ON CONFLICT (id) DO NOTHING;

-- 5) recruiters
INSERT INTO recruiters (id, user_id, company_id, company_name, company_website, phone, position, location)
VALUES
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002',
   'b0000000-0000-0000-0000-000000000001', 'TalentScout Inc.', 'https://talentscout.dev',
   '+201000000000', 'Lead Recruiter', 'Cairo')
ON CONFLICT (user_id) DO NOTHING;

-- 6) applicants
INSERT INTO applicants (id, user_id, first_name, last_name, title, phone, location, linkedin_url, portfolio_url)
VALUES
  ('c1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003',
   'Dev', 'Applicant', 'Frontend Developer', '+201111111111', 'Cairo',
   'https://linkedin.com/in/dev-applicant', 'https://portfolio.dev-applicant.local')
ON CONFLICT (user_id) DO NOTHING;

-- 7) job_posts (two active, one draft)
INSERT INTO job_posts (id, recruiter_id, title, description, requirements, responsibilities, skills,
                       location, industry, job_type, experience_level, salary_min, salary_max, status)
VALUES
  ('d0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001',
   'Senior Frontend Developer',
   'We are looking for an experienced frontend developer to build modern, responsive web applications using React and TypeScript.',
   '["3+ years React experience","Strong TypeScript skills","CSS/Tailwind expertise","Git proficiency"]'::jsonb,
   '["Build and maintain frontend features","Code review and mentoring","Write unit and integration tests","Collaborate with design team"]'::jsonb,
   '["React","TypeScript","Tailwind CSS","Vite","Jest"]'::jsonb,
   'Cairo, Egypt', 'Technology', 'Full-time', 'Mid-Senior Level', 15000, 25000, 'active'),

  ('d0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001',
   'Backend Engineer (Node.js)',
   'Join our backend team to design and implement scalable APIs and microservices using Node.js, Express, and PostgreSQL.',
   '["2+ years Node.js experience","SQL and database design","REST API design","Docker basics"]'::jsonb,
   '["Design and build RESTful APIs","Database schema design","Performance optimization","Write documentation"]'::jsonb,
   '["Node.js","Express","PostgreSQL","Redis","Docker"]'::jsonb,
   'Remote', 'Technology', 'Full-time', 'Mid-Senior Level', 18000, 30000, 'active'),

  ('d0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001',
   'UX/UI Designer',
   'We need a creative designer to craft intuitive user experiences for our hiring platform.',
   '["Portfolio of web/mobile designs","Figma proficiency","Understanding of accessibility","User research experience"]'::jsonb,
   '["Create wireframes and prototypes","Conduct user research","Maintain design system","Collaborate with developers"]'::jsonb,
   '["Figma","Adobe XD","User Research","Design Systems","Prototyping"]'::jsonb,
   'Cairo, Egypt', 'Technology', 'Contract', 'Entry Level', 8000, 15000, 'draft')
ON CONFLICT (id) DO NOTHING;

-- 8) applicant_submissions (various pipeline stages)
INSERT INTO applicant_submissions (id, user_id, first_name, last_name, email, phone, title, location,
                                   linkedin_url, job_post_id, application_source, status)
VALUES
  ('e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003',
   'Dev', 'Applicant', 'applicant@talentscout.dev', '+201111111111',
   'Frontend Developer', 'Cairo', 'https://linkedin.com/in/dev-applicant',
   'd0000000-0000-0000-0000-000000000001', 'applicant_user', 'Screened'),

  ('e0000000-0000-0000-0000-000000000002', NULL,
   'Nour', 'Hassan', 'nour.hassan@example.com', '+201222222222',
   'Full Stack Developer', 'Alexandria', 'https://linkedin.com/in/nour-hassan',
   'd0000000-0000-0000-0000-000000000001', 'guest', 'Assessment'),

  ('e0000000-0000-0000-0000-000000000003', NULL,
   'Ahmed', 'Salem', 'ahmed.salem@example.com', '+201333333333',
   'Backend Developer', 'Giza', NULL,
   'd0000000-0000-0000-0000-000000000002', 'guest', 'Interview'),

  ('e0000000-0000-0000-0000-000000000004', NULL,
   'Mona', 'Fathy', 'mona.fathy@example.com', '+201444444444',
   'Senior Node.js Developer', 'Remote', 'https://linkedin.com/in/mona-fathy',
   'd0000000-0000-0000-0000-000000000002', 'guest', 'Applied'),

  ('e0000000-0000-0000-0000-000000000005', NULL,
   'Youssef', 'Khaled', 'youssef.k@example.com', '+201555555555',
   'React Developer', 'Cairo', NULL,
   'd0000000-0000-0000-0000-000000000001', 'guest', 'Rejected')
ON CONFLICT (id) DO NOTHING;

-- 9) screening_runs
INSERT INTO screening_runs (id, recruiter_user_id, job_post_id, job_title, job_description,
                            role_profile, status, progress, started_at, finished_at)
VALUES
  ('f0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002',
   'd0000000-0000-0000-0000-000000000001', 'Senior Frontend Developer',
   'We are looking for an experienced frontend developer...',
   'frontend', 'done', 1.0, NOW() - INTERVAL '2 hours', NOW() - INTERVAL '1 hour'),

  ('f0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002',
   'd0000000-0000-0000-0000-000000000002', 'Backend Engineer (Node.js)',
   'Join our backend team to design and implement scalable APIs...',
   'backend', 'done', 1.0, NOW() - INTERVAL '1 hour', NOW() - INTERVAL '30 minutes')
ON CONFLICT (id) DO NOTHING;

-- 10) screening_run_items
INSERT INTO screening_run_items (id, run_id, original_filename, stored_path, extracted_email, extracted_phone)
VALUES
  ('f1000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001',
   'dev_applicant_cv.pdf', '/uploads/resumes/dev_applicant_cv.pdf',
   'applicant@talentscout.dev', '+201111111111'),

  ('f1000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000001',
   'nour_hassan_cv.pdf', '/uploads/resumes/nour_hassan_cv.pdf',
   'nour.hassan@example.com', '+201222222222'),

  ('f1000000-0000-0000-0000-000000000003', 'f0000000-0000-0000-0000-000000000002',
   'ahmed_salem_cv.pdf', '/uploads/resumes/ahmed_salem_cv.pdf',
   'ahmed.salem@example.com', '+201333333333')
ON CONFLICT (id) DO NOTHING;

-- 11) screening_results
INSERT INTO screening_results (item_id, semantic_score, skills_score, experience_years, experience_score,
                               final_score, skills_json, ai_status, ai_summary)
VALUES
  ('f1000000-0000-0000-0000-000000000001', 0.920, 0.850, 4, 0.780, 0.875,
   '["React","TypeScript","CSS","Git","Jest"]'::jsonb, 'done',
   '{"strengths":["Strong React skills","Good TypeScript knowledge"],"weaknesses":["Limited backend experience"],"recommendation":"Shortlist"}'::jsonb),

  ('f1000000-0000-0000-0000-000000000002', 0.810, 0.780, 3, 0.650, 0.770,
   '["React","JavaScript","Node.js","MongoDB","Tailwind"]'::jsonb, 'done',
   '{"strengths":["Full stack capability","Fast learner"],"weaknesses":["TypeScript needs improvement"],"recommendation":"Consider"}'::jsonb),

  ('f1000000-0000-0000-0000-000000000003', 0.880, 0.900, 5, 0.850, 0.885,
   '["Node.js","Express","PostgreSQL","Docker","Redis"]'::jsonb, 'done',
   '{"strengths":["Excellent backend skills","Strong database knowledge"],"weaknesses":["No frontend experience"],"recommendation":"Shortlist"}'::jsonb)
ON CONFLICT (item_id) DO NOTHING;

-- 12) assessment_runs
INSERT INTO assessment_runs (id, submission_id, type, status, external_link, score, max_score, due_at, completed_at, notes)
VALUES
  ('ac000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000002',
   'technical', 'sent', 'https://codility.com/test/demo-frontend-001', NULL, NULL,
   NOW() + INTERVAL '5 days', NULL, 'React + TypeScript coding challenge'),

  ('ac000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000003',
   'coding_challenge', 'completed', 'https://hackerrank.com/test/demo-backend-001', 82.500, 100.000,
   NOW() - INTERVAL '2 days', NOW() - INTERVAL '1 day', 'Node.js API design challenge — scored well')
ON CONFLICT (id) DO NOTHING;

-- 13) interview_slots
INSERT INTO interview_slots (id, submission_id, format, status, scheduled_at, duration_minutes,
                             interviewer_name, interviewer_email, meeting_link, location, notes)
VALUES
  ('ab000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000003',
   'video_call', 'scheduled', NOW() + INTERVAL '3 days', 45,
   'Dev Recruiter', 'recruiter@talentscout.dev', 'https://meet.google.com/abc-defg-hij',
   NULL, 'First round technical interview — focus on system design'),

  ('ab000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001',
   'phone_call', 'completed', NOW() - INTERVAL '4 days', 30,
   'Dev Recruiter', 'recruiter@talentscout.dev', NULL,
   NULL, 'Quick intro call — candidate was very prepared')
ON CONFLICT (id) DO NOTHING;

-- 14) notification_logs
INSERT INTO notification_logs (id, submission_id, event_type, recipient_email, recipient_name, channel, status, payload, sent_at)
VALUES
  ('aa000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001',
   'application_received', 'applicant@talentscout.dev', 'Dev Applicant', 'email', 'sent',
   '{"jobTitle":"Senior Frontend Developer"}'::jsonb, NOW() - INTERVAL '7 days'),

  ('aa000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000002',
   'assessment_invited', 'nour.hassan@example.com', 'Nour Hassan', 'email', 'sent',
   '{"assessmentId":"ac000000-0000-0000-0000-000000000001","type":"technical"}'::jsonb, NOW() - INTERVAL '3 days'),

  ('aa000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000003',
   'assessment_completed', 'ahmed.salem@example.com', 'Ahmed Salem', 'email', 'sent',
   '{"assessmentId":"ac000000-0000-0000-0000-000000000002","score":82.5}'::jsonb, NOW() - INTERVAL '1 day'),

  ('aa000000-0000-0000-0000-000000000004', 'e0000000-0000-0000-0000-000000000003',
   'interview_scheduled', 'ahmed.salem@example.com', 'Ahmed Salem', 'email', 'sent',
   '{"interviewId":"ab000000-0000-0000-0000-000000000001","format":"video_call"}'::jsonb, NOW() - INTERVAL '12 hours'),

  ('aa000000-0000-0000-0000-000000000005', 'e0000000-0000-0000-0000-000000000005',
   'rejected', 'youssef.k@example.com', 'Youssef Khaled', 'email', 'sent',
   '{"jobTitle":"Senior Frontend Developer","reason":"Not enough experience"}'::jsonb, NOW() - INTERVAL '2 days')
ON CONFLICT (id) DO NOTHING;

-- login_rate_limits: no seed needed (operational data only)
-- ============================================================
