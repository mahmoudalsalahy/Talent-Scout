import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../../../services/api";
import { authStorage } from "../../../config/authStorage";
import AnimatedNotification, { useNotification } from "../../../components/AnimatedNotification";
import { TalentScoutLoader } from "../../../components/Feedback";
import { CvUpload } from "../../../components/ui/cv-upload";

const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$/;
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type EditProfilePageProps = {
  onClose?: () => void;
  onSaved?: () => void;
};

function SaveIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 4h11l3 3v13H5V4Z" />
      <path d="M8 4v6h8V4" />
      <path d="M8 17h8" />
    </svg>
  );
}

function EyeIcon({ off }: { off?: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12Z" />
      <circle cx="12" cy="12" r="3" />
      {off && <line x1="3" y1="3" x2="21" y2="21" />}
    </svg>
  );
}

type FieldKey = "fullName" | "title" | "email" | "phone" | "location";
type PwdKey = "currentPassword" | "password" | "confirmPassword";
type ErrorKey = FieldKey | PwdKey;

export default function EditProfilePage({ onClose, onSaved }: EditProfilePageProps = {}) {
  const navigate = useNavigate();

  const [profile, setProfile] = useState({
    fullName: "",
    title: "",
    email: "",
    phone: "",
    location: "",
    photo: "" as string,
  });
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [cvBusy, setCvBusy] = useState(false);
  const [profileCvName, setProfileCvName] = useState("");
  const [passwords, setPasswords] = useState({
    currentPassword: "",
    password: "",
    confirmPassword: "",
  });
  const [errors, setErrors] = useState<Partial<Record<ErrorKey, string>>>({});
  const [pwdVisible, setPwdVisible] = useState({
    currentPassword: false,
    password: false,
    confirmPassword: false,
  });
  const [busy, setBusy] = useState(false);
  const [hasPassword, setHasPassword] = useState(false);
  const [profileMode, setProfileMode] = useState<"recruiter" | "candidate" | "profile">("profile");
  const [activeTab, setActiveTab] = useState<"personal" | "security">("personal");

  const fullNameRef = useRef<HTMLInputElement | null>(null);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const currentPwdRef = useRef<HTMLInputElement | null>(null);
  const newPwdRef = useRef<HTMLInputElement | null>(null);
  const confirmPwdRef = useRef<HTMLInputElement | null>(null);

  const { notification, notify, hideNotification } = useNotification();

  useEffect(() => {
    const userData = authStorage.getUser();
    const storedProfile = userData?.profile || {};
    const roleValue = String(userData?.role || "").toLowerCase();
    const applicantName = `${userData?.applicant?.first_name || ""} ${userData?.applicant?.last_name || ""}`.trim();
    const fallbackName =
      userData?.full_name ||
      userData?.username ||
      applicantName ||
      (userData?.email ? userData.email.split("@")[0] : "");

    setHasPassword(userData?.hasPassword === true);
    setProfileMode(
      roleValue.includes("recruiter")
        ? "recruiter"
        : roleValue.includes("applicant")
          ? "candidate"
          : "profile"
    );
    setProfile((prev) => ({
      ...prev,
      fullName: storedProfile.fullName || fallbackName,
      title:
        storedProfile.title ||
        userData?.recruiter?.position ||
        userData?.applicant?.title ||
        "",
      email: storedProfile.email || userData?.email || "",
      phone:
        storedProfile.phone ||
        userData?.recruiter?.phone ||
        userData?.applicant?.phone ||
        "",
      location:
        storedProfile.location ||
        userData?.recruiter?.location ||
        userData?.applicant?.location ||
        "",
      photo:
        storedProfile.photo ||
        userData?.recruiter?.profile_image_url ||
        userData?.applicant?.profile_image_url ||
        userData?.profile_image_url ||
        "",
    }));
    setProfileCvName(
      userData?.applicant?.resume_original_name ||
      userData?.applicant?.resumeStoragePath ||
      userData?.applicant?.resume_storage_path ||
      ""
    );
  }, []);

  const completedFields = useMemo(() => {
    const { photo: _photo, ...rest } = profile;
    return Object.values(rest).filter((value) => String(value || "").trim()).length;
  }, [profile]);
  const completionDenominator = Object.keys(profile).length - 1;
  const profileCompletion = Math.round((completedFields / completionDenominator) * 100);
  const profileLabel =
    profileMode === "candidate" ? "Candidate" : profileMode === "recruiter" ? "Recruiter" : "Profile";
  const profileDescription =
    profileMode === "candidate"
      ? "Keep your candidate details accurate so hiring teams can evaluate and contact you quickly."
      : "Keep your recruiter profile current so candidates and hiring teams see reliable contact context.";

  const setError = (key: ErrorKey, msg: string | undefined) =>
    setErrors((prev) => {
      const next = { ...prev };
      if (msg) next[key] = msg;
      else delete next[key];
      return next;
    });

  const onChange =
    (key: FieldKey) => (event: React.ChangeEvent<HTMLInputElement>) => {
      const value = event.target.value;
      setProfile((prev) => ({ ...prev, [key]: value }));
      if (errors[key]) setError(key, undefined);
    };

  const onPasswordChange =
    (key: PwdKey) => (event: React.ChangeEvent<HTMLInputElement>) => {
      const value = event.target.value;
      setPasswords((prev) => ({ ...prev, [key]: value }));
      if (errors[key]) setError(key, undefined);
      if (key === "confirmPassword" && errors.confirmPassword && value === passwords.password) {
        setError("confirmPassword", undefined);
      }
    };

  const validateAll = (): { ok: boolean; firstInvalid?: HTMLInputElement | null } => {
    const next: Partial<Record<ErrorKey, string>> = {};
    if (!profile.fullName.trim()) next.fullName = "Full name is required.";
    if (!profile.email.trim()) next.email = "Email is required.";
    else if (!emailRegex.test(profile.email.trim())) next.email = "Enter a valid email address.";

    if (passwords.password || passwords.confirmPassword || passwords.currentPassword) {
      if (!passwords.password) next.password = "Enter a new password.";
      else if (!passwordRegex.test(passwords.password))
        next.password = "8+ chars with upper, lower, number, and symbol.";
      if (passwords.password !== passwords.confirmPassword)
        next.confirmPassword = "Passwords do not match.";
      if (hasPassword && passwords.password && !passwords.currentPassword)
        next.currentPassword = "Enter your current password.";
    }

    setErrors(next);
    if (Object.keys(next).length === 0) return { ok: true };
    const order: Array<{ k: ErrorKey; r: React.RefObject<HTMLInputElement> }> = [
      { k: "fullName", r: fullNameRef },
      { k: "email", r: emailRef },
      { k: "currentPassword", r: currentPwdRef },
      { k: "password", r: newPwdRef },
      { k: "confirmPassword", r: confirmPwdRef },
    ];
    const first = order.find((o) => next[o.k])?.r.current ?? null;
    return { ok: false, firstInvalid: first };
  };

  const onEmailBlur = () => {
    const v = profile.email.trim();
    if (v && !emailRegex.test(v)) setError("email", "Enter a valid email address.");
  };

  const onSave = async (event: React.FormEvent) => {
    event.preventDefault();
    const userData = authStorage.getUser();
    if (!userData) {
      notify.error("Session expired. Please sign in again.");
      return;
    }

    const { ok, firstInvalid } = validateAll();
    if (!ok) {
      if (firstInvalid) firstInvalid.focus();
      notify.warning("Please fix the highlighted fields.");
      return;
    }

    setBusy(true);
    try {
      const { photo: _photoLocal, ...serverProfile } = profile;
      void _photoLocal;
      const payload: Record<string, unknown> = { ...serverProfile };
      if (passwords.password) {
        payload.password = passwords.password;
        if (passwords.currentPassword) payload.currentPassword = passwords.currentPassword;
      }

      const data = await apiFetch("/api/auth/profile", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const updatedUser = data?.user;
      const mergedUser = { ...userData, ...updatedUser, profile };
      authStorage.setUser(mergedUser);

      setPasswords({ currentPassword: "", password: "", confirmPassword: "" });
      setErrors({});
      notify.success("Profile saved successfully.");
      onSaved?.();
    } catch (err: any) {
      const raw = String(err?.message || "");
      let friendly = "We couldn't save your profile. Please try again.";
      if (/current password/i.test(raw)) {
        friendly = "Current password is incorrect.";
        setError("currentPassword", "Current password is incorrect.");
      } else if (/email/i.test(raw)) {
        friendly = "That email cannot be used. Try a different one.";
        setError("email", friendly);
      } else if (raw) {
        friendly = raw;
      }
      notify.error(friendly);
    } finally {
      setBusy(false);
    }
  };

  const onCancel = () => {
    if (onClose) onClose();
    else navigate(-1);
  };

  const onPickPhoto = () => photoInputRef.current?.click();

  const onPhotoChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      notify.error("Please choose an image file (PNG, JPG, or WebP).");
      return;
    }
    const MAX_BYTES = 2 * 1024 * 1024;
    if (file.size > MAX_BYTES) {
      notify.error("Image is too large. Please choose a file under 2 MB.");
      return;
    }
    setPhotoBusy(true);
    try {
      const formData = new FormData();
      formData.append("image", file);
      const data = await apiFetch("/api/auth/profile/image", {
        method: "POST",
        body: formData,
      });
      const imageUrl = data?.profileImageUrl || "";
      setProfile((prev) => ({ ...prev, photo: imageUrl }));
      const userData = authStorage.getUser();
      if (userData) {
        const mergedProfile = { ...(userData.profile || {}), photo: imageUrl };
        const targetKey = String(userData.role || "").toLowerCase().includes("recruiter") ? "recruiter" : "applicant";
        authStorage.setUser({
          ...userData,
          profile: mergedProfile,
          [targetKey]: {
            ...(userData[targetKey] || {}),
            profile_image_url: imageUrl,
          },
        });
        window.dispatchEvent(new Event("mts:profile-updated"));
      }
      notify.success("Photo updated.");
    } catch (err: any) {
      notify.error(err?.message || "Could not upload that image. Please try another file.");
    } finally {
      setPhotoBusy(false);
    }
  };

  const onRemovePhoto = () => {
    setProfile((prev) => ({ ...prev, photo: "" }));
    const userData = authStorage.getUser();
    if (userData) {
      const mergedProfile = { ...(userData.profile || {}), photo: "" };
      authStorage.setUser({ ...userData, profile: mergedProfile });
      window.dispatchEvent(new Event("mts:profile-updated"));
    }
  };

  const togglePwd = (key: PwdKey) =>
    setPwdVisible((prev) => ({ ...prev, [key]: !prev[key] }));

  const onCvFile = async (file: File) => {
    setCvBusy(true);
    try {
      const formData = new FormData();
      formData.append("cv", file);
      const data = await apiFetch("/api/auth/profile/cv", {
        method: "POST",
        body: formData,
      });
      setProfileCvName(data?.resumeOriginalName || file.name);
      const userData = authStorage.getUser();
      if (userData) {
        authStorage.setUser({
          ...userData,
          applicant: {
            ...(userData.applicant || {}),
            resume_url: data?.resumeUrl,
            resume_storage_path: data?.resumeStoragePath,
            resume_original_name: data?.resumeOriginalName || file.name,
            resume_mime_type: data?.resumeMimeType,
            resume_size_bytes: data?.resumeSizeBytes,
          },
        });
        window.dispatchEvent(new Event("mts:profile-updated"));
      }
      notify.success("Profile CV updated.");
    } catch (err: any) {
      notify.error(err?.message || "Could not upload CV. Please try again.");
    } finally {
      setCvBusy(false);
    }
  };

  const fieldClass = (key: ErrorKey) => `field${errors[key] ? " field--error" : ""}`;
  const errorId = (key: ErrorKey) => `${key}-error`;

  return (
    <>
      <AnimatedNotification
        show={notification.show}
        type={notification.type}
        message={notification.message}
        onClose={hideNotification}
        duration={notification.duration}
      />

      <section className="page edit-profile-page profile-settings-page profile-page-v2">
        <input
          ref={photoInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={onPhotoChange}
          hidden
        />

        <header className="profile-hero glass" aria-label={`${profileLabel} profile header`}>
          <div className="profile-hero-cover" aria-hidden="true" />
          <div className="profile-hero-body">
            <div className="profile-hero-avatar-wrap">
              <div
                className={`profile-hero-avatar${profile.photo ? " has-photo" : ""}`}
                aria-hidden="true"
              >
                {profile.photo ? (
                  <img src={profile.photo} alt="" />
                ) : (
                  <span>{profile.fullName?.trim()?.slice(0, 2).toUpperCase() || "TS"}</span>
                )}
                <button
                  type="button"
                  className="profile-hero-avatar-edit"
                  onClick={onPickPhoto}
                  disabled={photoBusy || busy}
                  aria-label={profile.photo ? "Change photo" : "Add photo"}
                  title={profile.photo ? "Change photo" : "Add photo"}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                    <circle cx="12" cy="13" r="4" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="profile-hero-info">
              <h1 className="profile-hero-name">
                {profile.fullName || "Complete your profile"}
              </h1>
              {profile.title && <p className="profile-hero-title">{profile.title}</p>}
              <ul className="profile-hero-meta" aria-label="Contact details">
                {profile.email && (
                  <li>
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M3 7l9 6 9-6" /><rect x="3" y="5" width="18" height="14" rx="2" />
                    </svg>
                    <span>{profile.email}</span>
                  </li>
                )}
                {profile.phone && (
                  <li>
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M22 16.92V21a1 1 0 0 1-1.11 1A19 19 0 0 1 2 4.11 1 1 0 0 1 3 3h4.09a1 1 0 0 1 1 .75l1 4a1 1 0 0 1-.27 1L7 10.5a16 16 0 0 0 6.5 6.5l1.75-1.75a1 1 0 0 1 1-.27l4 1a1 1 0 0 1 .75 1z" />
                    </svg>
                    <span>{profile.phone}</span>
                  </li>
                )}
                {profile.location && (
                  <li>
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" />
                    </svg>
                    <span>{profile.location}</span>
                  </li>
                )}
              </ul>
            </div>

            <div className="profile-hero-side">
              <div
                className="profile-hero-meter"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={profileCompletion}
                aria-label={`Profile completeness ${profileCompletion}%`}
              >
                <div className="profile-hero-meter-top">
                  <span>Profile completeness</span>
                  <strong>{profileCompletion}%</strong>
                </div>
                <div className="profile-hero-meter-track">
                  <span style={{ width: `${profileCompletion}%` }} />
                </div>
              </div>
              <div className="profile-hero-photo-actions">
                <button
                  type="button"
                  className="profile-summary-photo-btn"
                  onClick={onPickPhoto}
                  disabled={photoBusy || busy}
                >
                  {photoBusy ? (
                    <>
                      <TalentScoutLoader label="Loading photo" size="sm" inline />
                      <span>Loading...</span>
                    </>
                  ) : profile.photo ? "Change photo" : "Upload photo"}
                </button>
                {profile.photo && (
                  <button
                    type="button"
                    className="profile-summary-photo-btn ghost"
                    onClick={onRemovePhoto}
                    disabled={photoBusy || busy}
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>
        </header>

        <nav className="profile-tabs" role="tablist" aria-label="Profile sections">
          <button
            type="button"
            role="tab"
            id="profile-tab-personal"
            aria-controls="profile-panel-personal"
            aria-selected={activeTab === "personal"}
            className={`profile-tab${activeTab === "personal" ? " is-active" : ""}`}
            onClick={() => setActiveTab("personal")}
          >
            Personal information
          </button>
          <button
            type="button"
            role="tab"
            id="profile-tab-security"
            aria-controls="profile-panel-security"
            aria-selected={activeTab === "security"}
            className={`profile-tab${activeTab === "security" ? " is-active" : ""}`}
            onClick={() => setActiveTab("security")}
          >
            {hasPassword ? "Password & security" : "Set password"}
          </button>
        </nav>

        <form
          className="glass edit-profile-glass profile-tab-form"
          onSubmit={onSave}
          noValidate
          aria-busy={busy}
        >
          <fieldset className="edit-profile-form-grid" disabled={busy}>
            <div
              role="tabpanel"
              id="profile-panel-personal"
              aria-labelledby="profile-tab-personal"
              hidden={activeTab !== "personal"}
            >
              <div className="profile-card-header">
                <div>
                  <h2 className="profile-card-title">Personal information</h2>
                  <p className="profile-card-subtitle">{profileDescription}</p>
                </div>
              </div>
               {profileMode === "candidate" && (
                <fieldset className="profile-fieldset">
                  <legend>Main CV</legend>
                  <p className="profile-fieldset-hint">
                    This CV is used by default when you apply. You can still upload a different CV for a specific application.
                  </p>
                  <CvUpload
                    fileName={profileCvName || undefined}
                    busy={cvBusy}
                    onFile={onCvFile}
                    disabled={busy}
                  />
                </fieldset>
              )}
              <fieldset className="profile-fieldset">
                <legend>Identity</legend>
                <div className="edit-profile-two-col">
                  <div className={fieldClass("fullName")}>
                    <label htmlFor="profile-full-name">
                      Full name <span className="field-required" aria-hidden="true">*</span>
                    </label>
                    <input
                      id="profile-full-name"
                      ref={fullNameRef}
                      value={profile.fullName}
                      onChange={onChange("fullName")}
                      placeholder="Your full name"
                      autoComplete="name"
                      required
                      aria-required="true"
                      aria-invalid={!!errors.fullName}
                      aria-describedby={errors.fullName ? errorId("fullName") : undefined}
                    />
                    {errors.fullName && (
                      <span id={errorId("fullName")} className="field-error" role="alert">
                        {errors.fullName}
                      </span>
                    )}
                  </div>
                  <div className={fieldClass("title")}>
                    <label htmlFor="profile-title">Title</label>
                    <input
                      id="profile-title"
                      value={profile.title}
                      onChange={onChange("title")}
                      placeholder={
                        profileMode === "candidate" ? "Product designer" : "Talent acquisition lead"
                      }
                      autoComplete="organization-title"
                    />
                  </div>
                </div>
              </fieldset>

              <fieldset className="profile-fieldset">
                <legend>Contact</legend>
                <div className="edit-profile-two-col">
                  <div className={fieldClass("email")}>
                    <label htmlFor="profile-email">
                      Email <span className="field-required" aria-hidden="true">*</span>
                    </label>
                    <input
                      id="profile-email"
                      ref={emailRef}
                      type="email"
                      value={profile.email}
                      onChange={onChange("email")}
                      onBlur={onEmailBlur}
                      placeholder="you@domain.com"
                      autoComplete="email"
                      inputMode="email"
                      required
                      aria-required="true"
                      aria-invalid={!!errors.email}
                      aria-describedby={errors.email ? errorId("email") : undefined}
                    />
                    {errors.email && (
                      <span id={errorId("email")} className="field-error" role="alert">
                        {errors.email}
                      </span>
                    )}
                  </div>
                  <div className={fieldClass("phone")}>
                    <label htmlFor="profile-phone">Phone</label>
                    <input
                      id="profile-phone"
                      type="tel"
                      value={profile.phone}
                      onChange={onChange("phone")}
                      placeholder="Enter phone number"
                      autoComplete="tel"
                    />
                  </div>
                </div>
                <div className={fieldClass("location")}>
                  <label htmlFor="profile-location">Location</label>
                  <input
                    id="profile-location"
                    value={profile.location}
                    onChange={onChange("location")}
                    placeholder="City, country"
                    autoComplete="address-level2"
                  />
                </div>
              </fieldset>
             
            </div>

            <div
              role="tabpanel"
              id="profile-panel-security"
              aria-labelledby="profile-tab-security"
              hidden={activeTab !== "security"}
            >
              <div className="profile-card-header">
                <div>
                  <h2 className="profile-card-title">
                    {hasPassword ? "Password & security" : "Set a password"}
                  </h2>
                  <p className="profile-card-subtitle">
                    {hasPassword
                      ? "Update the password you use to sign in to Talent Scout."
                      : "Create a password to enable email sign-in for your account."}
                  </p>
                </div>
              </div>

              <fieldset className="profile-fieldset">
                <legend>{hasPassword ? "Change password" : "Set password"}</legend>
                <p className="profile-fieldset-hint">
                  Use 8+ characters with uppercase, lowercase, number, and special character.
                </p>
                <div className="edit-profile-pwd-grid">
                  {hasPassword && (
                    <div className={fieldClass("currentPassword")}>
                      <label htmlFor="profile-current-password">Current password</label>
                      <div className="password-input-wrap">
                        <input
                          id="profile-current-password"
                          ref={currentPwdRef}
                          type={pwdVisible.currentPassword ? "text" : "password"}
                          value={passwords.currentPassword}
                          onChange={onPasswordChange("currentPassword")}
                          placeholder="Enter current password"
                          autoComplete="current-password"
                          aria-invalid={!!errors.currentPassword}
                          aria-describedby={
                            errors.currentPassword ? errorId("currentPassword") : undefined
                          }
                        />
                        <button
                          type="button"
                          className="password-toggle-btn"
                          onClick={() => togglePwd("currentPassword")}
                          aria-label={pwdVisible.currentPassword ? "Hide password" : "Show password"}
                          aria-pressed={pwdVisible.currentPassword}
                          
                        >
                          <EyeIcon off={pwdVisible.currentPassword} />
                        </button>
                      </div>
                      {errors.currentPassword && (
                        <span
                          id={errorId("currentPassword")}
                          className="field-error"
                          role="alert"
                        >
                          {errors.currentPassword}
                        </span>
                      )}
                    </div>
                  )}
                  <div className={fieldClass("password")}>
                    <label htmlFor="profile-new-password">New password</label>
                    <div className="password-input-wrap">
                      <input
                        id="profile-new-password"
                        ref={newPwdRef}
                        type={pwdVisible.password ? "text" : "password"}
                        value={passwords.password}
                        onChange={onPasswordChange("password")}
                        placeholder="Enter new password"
                        autoComplete="new-password"
                        aria-invalid={!!errors.password}
                        aria-describedby={errors.password ? errorId("password") : undefined}
                      />
                      <button
                        type="button"
                        className="password-toggle-btn"
                        onClick={() => togglePwd("password")}
                        aria-label={pwdVisible.password ? "Hide password" : "Show password"}
                        aria-pressed={pwdVisible.password}
                        
                      >
                        <EyeIcon off={pwdVisible.password} />
                      </button>
                    </div>
                    {errors.password && (
                      <span id={errorId("password")} className="field-error" role="alert">
                        {errors.password}
                      </span>
                    )}
                  </div>
                  <div className={fieldClass("confirmPassword")}>
                    <label htmlFor="profile-confirm-password">Confirm password</label>
                    <div className="password-input-wrap">
                      <input
                        id="profile-confirm-password"
                        ref={confirmPwdRef}
                        type={pwdVisible.confirmPassword ? "text" : "password"}
                        value={passwords.confirmPassword}
                        onChange={onPasswordChange("confirmPassword")}
                        placeholder="Confirm new password"
                        autoComplete="new-password"
                        aria-invalid={!!errors.confirmPassword}
                        aria-describedby={
                          errors.confirmPassword ? errorId("confirmPassword") : undefined
                        }
                      />
                      <button
                        type="button"
                        className="password-toggle-btn"
                        onClick={() => togglePwd("confirmPassword")}
                        aria-label={pwdVisible.confirmPassword ? "Hide password" : "Show password"}
                        aria-pressed={pwdVisible.confirmPassword}
                        
                      >
                        <EyeIcon off={pwdVisible.confirmPassword} />
                      </button>
                    </div>
                    {errors.confirmPassword && (
                      <span
                        id={errorId("confirmPassword")}
                        className="field-error"
                        role="alert"
                      >
                        {errors.confirmPassword}
                      </span>
                    )}
                  </div>
                </div>
              </fieldset>
            </div>

            <div className="edit-profile-actions">
              <motion.button
                type="submit"
                className="btn auth-primary edit-profile-save-btn"
                whileHover={busy ? undefined : { y: -2 }}
                whileTap={busy ? undefined : { scale: 0.98 }}
                disabled={busy}
              >
                {busy ? (
                  <>
                    <TalentScoutLoader label="Saving profile" size="sm" inline />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <SaveIcon />
                    <span>Save changes</span>
                  </>
                )}
              </motion.button>
              <button
                type="button"
                onClick={onCancel}
                className="edit-profile-cancel-btn"
                disabled={busy}
              >
                Cancel
              </button>
            </div>
          </fieldset>
        </form>
      </section>
    </>
  );
}
