import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { apiFetch } from "../../../services/api";
import { SelectNative } from "@/components/ui/select-native";
import { FeedbackNotice, LoadingState, TalentScoutLoader } from "../../../components/Feedback";
import {
  computeInterviewScores,
  createInterviewAiCandidate,
  fetchInterviewAiJobInfo,
  uploadInterviewCv,
  uploadInterviewVideo,
  type InterviewAiJob,
} from "../../../services/interviewAi.service";
import "./InterviewRoomPage.css";

// How long (seconds) a candidate has to answer each question before recording
// auto-stops and moves on. This is a live, single-take interview.
const ANSWER_SECONDS = 120;
// Short beat between the AI finishing the question and recording starting, so
// the candidate isn't caught mid-thought.
const PRE_RECORD_DELAY_MS = 900;

type Step = "setup" | "live" | "done";
type LivePhase = "asking" | "answering";

// Lightweight inline icons (Lucide-style, 1.75 stroke) — keeps the bundle lean
// and lets them inherit `currentColor` from the design tokens.
function CameraIcon(props: { className?: string }) {
  return (
    <svg
      className={props.className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M23 7l-7 5 7 5V7z" />
      <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
    </svg>
  );
}

function CheckIcon(props: { className?: string }) {
  return (
    <svg
      className={props.className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 6L9 17l-5-5" />
    </svg>
  );
}

/** Three-step progress indicator shown above the job header. */
function Stepper({ step }: { step: Step }) {
  const steps: { key: Step; label: string }[] = [
    { key: "setup", label: "Setup" },
    { key: "live", label: "Interview" },
    { key: "done", label: "Complete" },
  ];
  const activeIdx = steps.findIndex((s) => s.key === step);
  return (
    <div className="interview-stepper" aria-label="Interview progress">
      {steps.map((s, i) => (
        <Fragment key={s.key}>
          {i > 0 && <div className="interview-step-line" aria-hidden="true" />}
          <div
            className={`interview-step${i === activeIdx ? " is-active" : i < activeIdx ? " is-done" : ""}`}
            aria-current={i === activeIdx ? "step" : undefined}
          >
            <span className="interview-step-num">
              {i < activeIdx ? <CheckIcon /> : String(i + 1)}
            </span>
            <span className="interview-step-label">{s.label}</span>
          </div>
        </Fragment>
      ))}
    </div>
  );
}

/** Pick the best container/codec this browser can record, in preference order. */
function pickMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4",
  ];
  for (const t of candidates) {
    if (MediaRecorder.isTypeSupported(t)) return t;
  }
  return "";
}

export default function InterviewRoomPage() {
  const { jobId: jobIdParam } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // Present when an authenticated applicant opens the room from MyApplicationsPage.
  // In that case identity + CV come from their existing application — they only
  // sit the live interview.
  const submissionId = searchParams.get("submissionId") || null;
  const integrated = Boolean(submissionId);
  const jobId = Number.parseInt(jobIdParam || "", 10);

  const [job, setJob] = useState<InterviewAiJob | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [step, setStep] = useState<Step>("setup");

  // Media / recording state.
  const [mediaReady, setMediaReady] = useState(false);
  const [mediaError, setMediaError] = useState("");
  const [livePhase, setLivePhase] = useState<LivePhase>("asking");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(ANSWER_SECONDS);
  const [busy, setBusy] = useState(false);
  const [uploadStep, setUploadStep] = useState("");

  // Persists across retries so the candidate profile is never created twice.
  const [candidateId, setCandidateId] = useState<number | null>(null);
  const candidateIdRef = useRef<number | null>(null);

  // Standalone (external candidate) identity + CV.
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [gender, setGender] = useState("");
  const [degree, setDegree] = useState("");
  const [cvFile, setCvFile] = useState<File | null>(null);

  // Imperative media handles (kept in refs to dodge stale closures).
  const streamRef = useRef<MediaStream | null>(null);
  const previewRef = useRef<HTMLVideoElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const [mimeType] = useState(pickMimeType);

  // ── Load the job + its questions ──────────────────────────────────────────
  useEffect(() => {
    if (!Number.isFinite(jobId)) {
      setError("Invalid interview link.");
      setLoading(false);
      return;
    }
    let active = true;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await fetchInterviewAiJobInfo(jobId);
        if (active) setJob(data);
      } catch (err: any) {
        if (active) setError(err?.message || "Failed to load job details.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [jobId]);

  // ── Acquire camera + mic (retryable) ─────────────────────────────────────────
  const [requestingMedia, setRequestingMedia] = useState(false);

  async function requestMedia() {
    setMediaError("");
    setRequestingMedia(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw Object.assign(new Error("unsupported"), { name: "NotSupportedError" });
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: true,
      });
      // Drop any earlier stream before keeping the new one.
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = stream;
      setMediaReady(true);
      if (previewRef.current) previewRef.current.srcObject = stream;
    } catch (err: any) {
      setMediaReady(false);
      const name = err?.name || "";
      let msg =
        "We couldn't access your camera and microphone. Click “Enable camera & mic” to try again.";
      if (name === "NotAllowedError" || name === "SecurityError") {
        msg =
          "Camera/microphone permission was blocked. Allow it via the icon in your browser's address bar, then click “Enable camera & mic”.";
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        msg = "No camera or microphone was found. Please connect one, then try again.";
      } else if (name === "NotReadableError") {
        msg = "Your camera or microphone is in use by another app. Close it, then try again.";
      } else if (name === "NotSupportedError") {
        msg =
          "Live interviews need a secure connection (https or localhost) with camera support. Your browser/page doesn't allow it.";
      }
      setMediaError(msg);
    } finally {
      setRequestingMedia(false);
    }
  }

  useEffect(() => {
    void requestMedia();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-bind the stream to whichever <video> element is currently mounted.
  useEffect(() => {
    if (previewRef.current && streamRef.current) {
      previewRef.current.srcObject = streamRef.current;
    }
  }, [step, mediaReady]);

  // ── Teardown on unmount ──────────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      try {
        window.speechSynthesis?.cancel();
      } catch {
        /* ignore */
      }
      if (timerRef.current) window.clearInterval(timerRef.current);
      const r = recorderRef.current;
      if (r && r.state !== "inactive") {
        try {
          r.stop();
        } catch {
          /* ignore */
        }
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  function stopAllMedia() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    try {
      window.speechSynthesis?.cancel();
    } catch {
      /* ignore */
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
  }

  // ── Live question lifecycle ──────────────────────────────────────────────────
  function askQuestion(index: number) {
    const q = job?.questions?.[index];
    if (!q) return;
    setCurrentIndex(index);
    setLivePhase("asking");
    setSecondsLeft(ANSWER_SECONDS);

    let begun = false;
    const begin = () => {
      if (begun) return;
      begun = true;
      window.setTimeout(() => startRecording(index), PRE_RECORD_DELAY_MS);
    };

    const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
    if (synth && typeof SpeechSynthesisUtterance !== "undefined") {
      synth.cancel();
      const u = new SpeechSynthesisUtterance(`Question ${index + 1}. ${q.question}`);
      u.rate = 1;
      u.onend = begin;
      u.onerror = begin;
      synth.speak(u);
      // Fallback: some browsers never fire onend — start anyway after a bit.
      window.setTimeout(begin, Math.max(4000, q.question.length * 90));
    } else {
      begin();
    }
  }

  function startRecording(index: number) {
    const stream = streamRef.current;
    if (!stream) {
      setError("Camera stream was lost. Please reload and try again.");
      return;
    }
    chunksRef.current = [];
    let recorder: MediaRecorder;
    try {
      recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    } catch {
      recorder = new MediaRecorder(stream);
    }
    recorderRef.current = recorder;
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mimeType || "video/webm" });
      void handleAnswerComplete(index, blob);
    };
    recorder.start();
    setLivePhase("answering");
    setSecondsLeft(ANSWER_SECONDS);

    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = window.setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          stopRecording();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  }

  function stopRecording() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const r = recorderRef.current;
    if (r && r.state !== "inactive") {
      try {
        r.stop();
      } catch {
        /* ignore */
      }
    }
  }

  async function handleAnswerComplete(index: number, blob: Blob) {
    const q = job?.questions?.[index];
    const id = candidateIdRef.current;
    if (!q || id == null) return;

    setLivePhase("asking");
    setBusy(true);
    setError("");
    setUploadStep(`Saving your answer to question ${index + 1}...`);
    try {
      const ext = mimeType.includes("mp4") ? "mp4" : "webm";
      const file = new File([blob], `answer-${q.id}.${ext}`, {
        type: blob.type || mimeType || "video/webm",
      });
      await uploadInterviewVideo(id, jobId, q.id, file);

      const isLast = index + 1 >= (job?.questions?.length || 0);
      if (!isLast) {
        setBusy(false);
        askQuestion(index + 1);
        return;
      }

      // The last answer is now uploaded — the candidate's part is done. Trigger
      // scoring, but treat a trigger failure as non-fatal: the recruiter can
      // re-run scoring, and the candidate must not be trapped on the last
      // question. (compute-scores is recruiter-gated, so authenticated
      // applicants finalize through their own submission endpoint instead.)
      setUploadStep("Submitting your interview...");
      try {
        if (integrated && submissionId) {
          await apiFetch(`/api/applicants/${submissionId}/submit-ai-interview`, {
            method: "POST",
            body: JSON.stringify({}),
          });
        } else {
          await computeInterviewScores({ user_id: id, job_id: jobId });
        }
      } catch (scoreErr) {
        console.warn("Interview scoring trigger failed (answers were saved):", scoreErr);
      }

      stopAllMedia();
      setBusy(false);
      setStep("done");
      setSuccess(
        "Your live interview has been submitted. The AI analysis is now running for the hiring team."
      );
    } catch (err: any) {
      setBusy(false);
      setError(
        err?.message ||
          "We couldn't save that answer. Use “Retry this question” below to record it again."
      );
    }
  }

  // ── Start the interview (provision candidate, then begin Q1) ─────────────────
  async function handleStart(e?: FormEvent) {
    e?.preventDefault();
    setError("");
    setSuccess("");

    if (!job?.questions?.length) {
      setError("No interview questions found for this job.");
      return;
    }
    if (!streamRef.current) {
      setError("Please enable your camera and microphone first.");
      return;
    }
    if (!integrated) {
      if (
        !firstName.trim() ||
        !lastName.trim() ||
        !email.trim() ||
        !phone.trim() ||
        !gender ||
        !degree.trim()
      ) {
        setError("All fields are required.");
        return;
      }
      if (!cvFile) {
        setError("Please attach your CV as a PDF.");
        return;
      }
    }

    setBusy(true);
    try {
      let resolvedId = candidateIdRef.current;
      if (resolvedId === null) {
        if (integrated) {
          setUploadStep("Preparing your interview...");
          const started: any = await apiFetch(
            `/api/applicants/${submissionId}/start-ai-interview`,
            { method: "POST", body: JSON.stringify({}) }
          );
          resolvedId = Number(started?.aiCandidateId);
          if (!Number.isFinite(resolvedId)) {
            throw new Error("Could not start the interview. Please try again.");
          }
        } else {
          setUploadStep("Creating your candidate profile...");
          const candidate = await createInterviewAiCandidate({
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            email: email.trim(),
            phone: phone.trim(),
            gender,
            degree: degree.trim(),
            jobId,
          });
          resolvedId = candidate.id;
          setUploadStep("Uploading your CV...");
          await uploadInterviewCv(resolvedId, jobId, cvFile!);
        }
        candidateIdRef.current = resolvedId;
        setCandidateId(resolvedId);
      }

      setUploadStep("");
      setBusy(false);
      setStep("live");
      askQuestion(0);
    } catch (err: any) {
      setBusy(false);
      setUploadStep("");
      setError(
        err?.message ||
          "Failed to start the interview. You can try again — your profile won't be duplicated."
      );
    }
  }

  // ── Render ───────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <section className="page interview-page">
        <div className="glass interview-shell">
          <LoadingState label="Loading interview room..." />
        </div>
      </section>
    );
  }

  if (!job) {
    return (
      <section className="page interview-page">
        <div className="glass interview-shell">
          <FeedbackNotice tone="error">{error || "Interview job not found."}</FeedbackNotice>
        </div>
      </section>
    );
  }

  const totalQuestions = job.questions?.length || 0;
  const currentQuestion = job.questions?.[currentIndex];
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <section className="page interview-page">
      <div className="glass interview-shell">
        <Stepper step={step} />

        <div className="interview-header">
          <p className="interview-eyebrow">AI Interview Room</p>
          <h1 className="interview-title">{job.title}</h1>
          <p className="interview-subtitle">
            {job.company} · {job.job_type}
          </p>
        </div>

        {error && <FeedbackNotice tone="error">{error}</FeedbackNotice>}
        {success && step !== "done" && (
          <FeedbackNotice tone="success" title="Interview submitted">
            {success}
          </FeedbackNotice>
        )}

        {/* ── DONE ─────────────────────────────────────────────────────────── */}
        {step === "done" && (
          <div className="interview-complete">
            <div className="interview-complete-icon" aria-hidden="true">
              <CheckIcon />
            </div>
            <h2>Interview Complete</h2>
            <p>
              Your live answers have been submitted. The AI analysis is now running for the hiring
              team — you'll receive an update once it's reviewed.
            </p>
            <button
              type="button"
              className="btn cta primary"
              onClick={() => navigate("/applicant/applications")}
            >
              Back to My Applications
            </button>
          </div>
        )}

        {/* ── SETUP ────────────────────────────────────────────────────────── */}
        {step === "setup" && (
          <form className="interview-form" onSubmit={handleStart}>
            <p className="interview-intro">
              This is a <strong>live, AI-led interview</strong> — your interviewer asks each question
              on camera and records your answer automatically. Set up your camera below, then start
              when you're ready.
            </p>

            <div className="setup-grid">
              <div className="camera-card">
                <h2>
                  <CameraIcon /> Camera &amp; microphone check
                </h2>
                <div className="live-video-wrap">
                  <video ref={previewRef} className="live-video" autoPlay playsInline muted />
                  {!mediaReady && (
                    <div className="live-video-placeholder">
                      <CameraIcon />
                      <span>
                        {mediaError
                          ? "Camera unavailable"
                          : "Starting your camera preview…"}
                      </span>
                    </div>
                  )}
                </div>
                {mediaError ? (
                  <>
                    <div className="device-status">
                      <span className="device-dot error" />
                      {mediaError}
                    </div>
                    <button
                      type="button"
                      className="btn cta primary interview-submit-btn"
                      onClick={() => void requestMedia()}
                      disabled={requestingMedia}
                    >
                      {requestingMedia ? "Requesting..." : "Enable camera & mic"}
                    </button>
                  </>
                ) : (
                  <div className="device-status">
                    <span className={`device-dot ${mediaReady ? "ready" : ""}`} />
                    {mediaReady
                      ? "Camera and microphone are ready."
                      : "Waiting for camera and microphone permission..."}
                  </div>
                )}
              </div>

              <div>
                {integrated ? (
                  <>
                    <FeedbackNotice tone="info" title="Using your application details">
                      We'll use the name, contact details, and CV from your application — just sit
                      the interview when you're ready.
                    </FeedbackNotice>
                    <h2 className="interview-section-heading interview-section-heading--spaced">
                      What to expect
                    </h2>
                    <ul className="setup-tips">
                      <li>
                        <CheckIcon />
                        The AI interviewer reads each question aloud, then a {Math.round(
                          ANSWER_SECONDS / 60
                        )}
                        -minute timer starts.
                      </li>
                      <li>
                        <CheckIcon />
                        Your answer records automatically — nothing to upload or attach.
                      </li>
                      <li>
                        <CheckIcon />
                        Tap “Submit answer” to move on early, or let the timer advance you.
                      </li>
                      <li>
                        <CheckIcon />
                        {totalQuestions} question{totalQuestions === 1 ? "" : "s"} total. Find a
                        quiet, well-lit spot first.
                      </li>
                    </ul>
                  </>
                ) : (
                  <>
                    <h2 className="interview-section-heading">Your Information</h2>
                    <div className="interview-form-grid">
                      <label className="interview-field">
                        <span className="interview-field-label">First Name</span>
                        <input
                          type="text"
                          className="interview-input"
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          required
                        />
                      </label>
                      <label className="interview-field">
                        <span className="interview-field-label">Last Name</span>
                        <input
                          type="text"
                          className="interview-input"
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          required
                        />
                      </label>
                      <label className="interview-field">
                        <span className="interview-field-label">Email</span>
                        <input
                          type="email"
                          className="interview-input"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          required
                        />
                      </label>
                      <label className="interview-field">
                        <span className="interview-field-label">Phone</span>
                        <input
                          type="tel"
                          className="interview-input"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          required
                        />
                      </label>
                      <label className="interview-field">
                        <span className="interview-field-label">Gender</span>
                        <SelectNative
                          className="interview-input"
                          value={gender}
                          onChange={(e) => setGender(e.target.value)}
                          required
                        >
                          <option value="">Select...</option>
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                        </SelectNative>
                      </label>
                      <label className="interview-field">
                        <span className="interview-field-label">Degree</span>
                        <input
                          type="text"
                          className="interview-input"
                          value={degree}
                          onChange={(e) => setDegree(e.target.value)}
                          placeholder="B.Sc. Computer Science"
                          required
                        />
                      </label>
                    </div>

                    <h2 className="interview-section-heading interview-section-heading--spaced">
                      Upload Your CV
                    </h2>
                    <label className="interview-field">
                      <span className="interview-field-label">CV (PDF)</span>
                      <input
                        type="file"
                        accept=".pdf"
                        className="interview-input"
                        onChange={(e) => setCvFile(e.target.files?.[0] || null)}
                        required
                      />
                    </label>
                  </>
                )}

                <button
                  type="submit"
                  className="btn cta primary interview-submit-btn"
                  disabled={busy || !mediaReady}
                >
                  {busy ? (
                    <>
                      <TalentScoutLoader label="Preparing" size="sm" inline />
                      <span>Preparing...</span>
                    </>
                  ) : (
                    "Start Live Interview"
                  )}
                </button>
                {busy && uploadStep && <p className="interview-upload-step">{uploadStep}</p>}
                {!mediaReady && (
                  <p className="live-hint">
                    {mediaError
                      ? "Enable your camera and microphone above to start the interview."
                      : "The button enables once your camera is ready."}
                  </p>
                )}
              </div>
            </div>
          </form>
        )}

        {/* ── LIVE ─────────────────────────────────────────────────────────── */}
        {step === "live" && (
          <div className="live-stage">
            <div className="live-progress">
              <span>
                Question {currentIndex + 1} of {totalQuestions}
              </span>
              <div className="live-progress-track">
                <div
                  className="live-progress-fill"
                  style={{ width: `${((currentIndex + 1) / totalQuestions) * 100}%` }}
                />
              </div>
            </div>

            <div className="live-video-wrap">
              <video ref={previewRef} className="live-video" autoPlay playsInline muted />

              <div className="live-question-banner">
                <div className="live-question-eyebrow">
                  {livePhase === "asking" ? (
                    <>
                      <span className="speaking-bars">
                        <span />
                        <span />
                        <span />
                        <span />
                      </span>
                      AI interviewer is asking...
                    </>
                  ) : (
                    "Your turn — answer now"
                  )}
                </div>
                <div className="live-question-text">{currentQuestion?.question}</div>
              </div>

              <div className="live-status-bar">
                {livePhase === "answering" ? (
                  <>
                    <span className="rec-indicator">
                      <span className="rec-dot" />
                      Recording
                    </span>
                    <span className={`live-timer ${secondsLeft <= 15 ? "low" : ""}`}>
                      {mm}:{ss}
                    </span>
                    <button type="button" className="btn cta primary" onClick={stopRecording}>
                      Submit answer
                    </button>
                  </>
                ) : (
                  <span className="rec-indicator">Listen to the question…</span>
                )}
              </div>

              {busy && (
                <div className="live-busy-overlay">
                  <TalentScoutLoader label="Saving" size="md" />
                  <span>{uploadStep || "Saving your answer..."}</span>
                </div>
              )}
            </div>

            {error && (
              <div className="live-retry">
                <button
                  type="button"
                  className="btn cta primary"
                  onClick={() => {
                    setError("");
                    askQuestion(currentIndex);
                  }}
                >
                  Retry this question
                </button>
              </div>
            )}
            {!error && (
              <p className="live-hint">
                Answer naturally. Recording stops automatically when the timer ends, or tap “Submit
                answer” when you're done.
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
