import { useCallback, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

interface CvUploadProps {
  /**
   * Server-uploaded filename (profile page).
   * Shows a green "Uploaded" card.
   */
  fileName?: string;
  /**
   * Locally-picked File object (application page, pre-submit).
   * Shows a blue "Ready" card. Takes priority over profileFallback.
   */
  localFile?: File | null;
  /**
   * Profile CV name to show when no custom file is selected.
   * Shows a gray "Using profile CV" banner.
   */
  profileFallback?: string;
  /** Called when the user clicks "Upload different CV" from the profile fallback banner. */
  onUploadDifferent?: () => void;
  /** True while the parent is uploading or submitting. */
  busy?: boolean;
  /** Called with the picked File. */
  onFile: (file: File) => void;
  /** Called when the user removes the current file (custom or uploaded). */
  onRemove?: () => void;
  accept?: string;
  maxSizeMb?: number;
  disabled?: boolean;
  className?: string;
}

/* ── Icons ─────────────────────────────────────────────────────── */

function FileDocIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
      <polyline points="10 9 9 9 8 9" />
    </svg>
  );
}

function UploadCloudIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <polyline points="16 16 12 12 8 16" />
      <line x1="12" y1="12" x2="12" y2="21" />
      <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3" />
    </svg>
  );
}

function CheckCircleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  );
}

function ClockIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function UserFileIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

function RefreshIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <polyline points="23 4 23 10 17 10" />
      <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
    </svg>
  );
}

function XIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

/* ── Helpers ────────────────────────────────────────────────────── */

function getFileTypeConfig(name: string) {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf")
    return { label: "PDF", color: "#dc2626", bg: "rgba(220,38,38,0.07)", border: "rgba(220,38,38,0.2)" };
  if (ext === "doc" || ext === "docx")
    return { label: ext.toUpperCase(), color: "#2563eb", bg: "rgba(37,99,235,0.07)", border: "rgba(37,99,235,0.2)" };
  return { label: ext.toUpperCase() || "FILE", color: "#64748b", bg: "rgba(100,116,139,0.07)", border: "rgba(100,116,139,0.2)" };
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/* ── Component ──────────────────────────────────────────────────── */

export function CvUpload({
  fileName,
  localFile,
  profileFallback,
  onUploadDifferent,
  busy = false,
  onFile,
  onRemove,
  accept = ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  maxSizeMb = 5,
  disabled = false,
  className,
}: CvUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const validate = (file: File): string | null => {
    if (!/\.(pdf|doc|docx)$/i.test(file.name))
      return "Only PDF, DOC, or DOCX files are accepted.";
    if (file.size > maxSizeMb * 1024 * 1024)
      return `File must be under ${maxSizeMb} MB.`;
    return null;
  };

  const handleFile = useCallback(
    (file: File) => {
      setLocalError(null);
      const err = validate(file);
      if (err) { setLocalError(err); return; }
      onFile(file);
    },
    [onFile, maxSizeMb],
  );

  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) handleFile(file);
  };

  const onDragOver = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); };
  const onDragEnter = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setIsDragging(true); };
  const onDragLeave = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setIsDragging(false); };
  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault(); e.stopPropagation(); setIsDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (file) handleFile(file);
    },
    [handleFile],
  );

  const trigger = () => { if (!disabled && !busy) inputRef.current?.click(); };
  const isInteractive = !disabled && !busy;

  /* Determine which display state to show */
  const hasLocalFile = Boolean(localFile);
  const hasUploadedFile = Boolean(fileName);
  const hasProfileFallback = Boolean(profileFallback) && !hasLocalFile && !hasUploadedFile;
  const showDropZone = !hasLocalFile && !hasUploadedFile && !hasProfileFallback;

  /* File card config — works for both local & uploaded */
  const activeFileName = localFile?.name ?? fileName ?? "";
  const typeConfig = activeFileName ? getFileTypeConfig(activeFileName) : null;

  return (
    <div className={cn("cv-upload", className)}>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        onChange={onChange}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled || busy}
      />

      <AnimatePresence mode="wait" initial={false}>

        {/* ── Uploading spinner ── */}
        {busy && (
          <motion.div key="busy"
            initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}
            className="cv-upload__zone cv-upload__zone--busy"
            aria-busy="true" aria-label="Uploading…"
          >
            <div className="cv-upload__zone-busy">
              <span className="cv-upload__spinner cv-upload__spinner--lg" aria-hidden="true" />
              <span className="cv-upload__zone-busy-text">Uploading…</span>
            </div>
          </motion.div>
        )}

        {/* ── Locally-picked file (pre-submit) ── */}
        {!busy && hasLocalFile && (
          <motion.div key="local"
            initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}
            className="cv-upload__file"
          >
            <div className="cv-upload__badge"
              style={{ background: typeConfig?.bg, border: `1px solid ${typeConfig?.border}`, color: typeConfig?.color }}
              aria-hidden="true"
            >
              <FileDocIcon className="cv-upload__badge-icon" />
              <span className="cv-upload__badge-label">{typeConfig?.label}</span>
            </div>

            <div className="cv-upload__file-info">
              <span className="cv-upload__file-name" title={activeFileName}>{activeFileName}</span>
              <span className="cv-upload__file-status cv-upload__file-status--pending">
                <ClockIcon className="cv-upload__check-icon" />
                {localFile ? formatFileSize(localFile.size) + " · Ready to submit" : "Ready to submit"}
              </span>
            </div>

            <div className="cv-upload__file-actions">
              <button type="button" onClick={trigger} disabled={!isInteractive}
                className="cv-upload__replace-btn" aria-label="Choose a different file" title="Replace">
                <RefreshIcon className="cv-upload__replace-icon" />
                <span>Replace</span>
              </button>
              {onRemove && (
                <button type="button" onClick={onRemove} disabled={!isInteractive}
                  className="cv-upload__remove-btn" aria-label="Remove file">
                  <XIcon className="cv-upload__remove-icon" />
                </button>
              )}
            </div>
          </motion.div>
        )}

        {/* ── Server-uploaded file (profile page) ── */}
        {!busy && hasUploadedFile && !hasLocalFile && (
          <motion.div key="uploaded"
            initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}
            className="cv-upload__file"
          >
            <div className="cv-upload__badge"
              style={{ background: typeConfig?.bg, border: `1px solid ${typeConfig?.border}`, color: typeConfig?.color }}
              aria-hidden="true"
            >
              <FileDocIcon className="cv-upload__badge-icon" />
              <span className="cv-upload__badge-label">{typeConfig?.label}</span>
            </div>

            <div className="cv-upload__file-info">
              <span className="cv-upload__file-name" title={activeFileName}>{activeFileName}</span>
              <span className="cv-upload__file-status">
                <CheckCircleIcon className="cv-upload__check-icon" />
                Uploaded
              </span>
            </div>

            <div className="cv-upload__file-actions">
              <button type="button" onClick={trigger} disabled={!isInteractive}
                className="cv-upload__replace-btn" aria-label="Replace CV">
                <RefreshIcon className="cv-upload__replace-icon" />
                <span>Replace</span>
              </button>
            </div>
          </motion.div>
        )}

        {/* ── Profile CV fallback banner ── */}
        {!busy && hasProfileFallback && (
          <motion.div key="fallback"
            initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}
            className="cv-upload__fallback"
          >
            <div className="cv-upload__fallback-icon" aria-hidden="true">
              <UserFileIcon className="cv-upload__fallback-icon-svg" />
            </div>
            <div className="cv-upload__fallback-info">
              <span className="cv-upload__fallback-label">Using your profile CV</span>
              <span className="cv-upload__fallback-name" title={profileFallback}>{profileFallback}</span>
            </div>
            <button
              type="button"
              onClick={() => { onUploadDifferent?.(); trigger(); }}
              disabled={!isInteractive}
              className="cv-upload__replace-btn"
              aria-label="Upload a different CV for this application"
            >
              <RefreshIcon className="cv-upload__replace-icon" />
              <span>Upload different</span>
            </button>
          </motion.div>
        )}

        {/* ── Drop zone (empty state) ── */}
        {!busy && showDropZone && (
          <motion.div key="dropzone"
            initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}
            role="button"
            tabIndex={isInteractive ? 0 : -1}
            aria-label="Upload CV — click or drag and drop a file"
            aria-disabled={!isInteractive}
            onClick={trigger}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); trigger(); } }}
            onDragOver={onDragOver}
            onDragEnter={onDragEnter}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            className={cn(
              "cv-upload__zone",
              isDragging && "cv-upload__zone--dragging",
              !isInteractive && "cv-upload__zone--disabled",
            )}
          >
            <div className="cv-upload__zone-icon-wrap" aria-hidden="true">
              <UploadCloudIcon className="cv-upload__zone-icon" />
            </div>
            <div className="cv-upload__zone-text">
              <span className="cv-upload__zone-title">
                {isDragging ? "Drop to upload" : "Drop your CV here"}
              </span>
              <span className="cv-upload__zone-sub">
                or <span className="cv-upload__zone-link">click to browse</span>
              </span>
            </div>
            <span className="cv-upload__zone-hint">PDF, DOC, DOCX · max {maxSizeMb} MB</span>
          </motion.div>
        )}

      </AnimatePresence>

      {/* Inline validation error */}
      <AnimatePresence>
        {localError && (
          <motion.p key="error"
            initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.15 }}
            role="alert" className="cv-upload__error"
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor"
              strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            {localError}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
