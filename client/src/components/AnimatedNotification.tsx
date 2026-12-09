import React, { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";

type NotificationType = "success" | "error" | "warning" | "info";
type NotificationPosition = "top" | "bottom";

type AnimatedNotificationProps = {
  show: boolean;
  type?: NotificationType;
  message: string | React.ReactNode;
  onClose?: () => void;
  duration?: number;
  position?: NotificationPosition;
};

function NotificationIcon({ type }: { type: NotificationType }) {
  if (type === "success") {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M5.5 12.5 10 17l8.5-9" />
      </svg>
    );
  }

  if (type === "error") {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M15.5 8.5 8.5 15.5M8.5 8.5l7 7" />
      </svg>
    );
  }

  if (type === "warning") {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 8v4.5" />
        <circle cx="12" cy="16.5" r="0.8" fill="currentColor" stroke="none" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 10.5v5" />
      <circle cx="12" cy="7" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

const TITLES: Record<NotificationType, string> = {
  success: "Success",
  error: "Error",
  warning: "Warning",
  info: "Notice",
};

const AnimatedNotification = ({
  show,
  type = "info",
  message,
  onClose,
  duration = 0,
  position = "top",
}: AnimatedNotificationProps) => {
  useEffect(() => {
    if (!show || duration <= 0) return undefined;

    const timer = window.setTimeout(() => {
      onClose?.();
    }, duration);

    return () => window.clearTimeout(timer);
  }, [duration, onClose, show]);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="animated-notification-overlay"
          data-position={position}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <motion.div
            className={`animated-notification animated-notification--${type}`}
            initial={{ opacity: 0, x: 32, y: 0, scale: 0.98 }}
            animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: 24, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            role={type === "error" || type === "warning" ? "alert" : "status"}
            aria-live={type === "error" || type === "warning" ? "assertive" : "polite"}
          >
            <div className="notification-content">
              <motion.div
                className="notification-icon-circle"
                initial={{ scale: 0.7, rotate: -20, opacity: 0 }}
                animate={{ scale: 1, rotate: 0, opacity: 1 }}
                transition={{ delay: 0.08, type: "spring", stiffness: 280, damping: 18 }}
              >
                <NotificationIcon type={type} />
              </motion.div>

              <div className="notification-text">
                <span className="notification-title">{TITLES[type]}</span>
                <span className="notification-message">{message}</span>
              </div>
            </div>

            <button
              type="button"
              className="notification-close"
              onClick={onClose}
              aria-label="Close notification"
            >
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M16 8 8 16M8 8l8 8" />
              </svg>
            </button>

            {duration > 0 && (
              <motion.div
                className="notification-progress"
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{ duration: duration / 1000, ease: "linear" }}
              />
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export const useNotification = () => {
  const [notification, setNotification] = React.useState({
    show: false,
    type: "info" as NotificationType,
    message: "",
    duration: 0,
  });

  const showNotification = React.useCallback(
    (type: NotificationType, message: string, duration = 0) => {
      setNotification({ show: true, type, message, duration });
    },
    []
  );

  const hideNotification = React.useCallback(() => {
    setNotification((prev) => ({ ...prev, show: false }));
  }, []);

  const notify = {
    success: (message: string, duration?: number) =>
      showNotification("success", message, duration),
    error: (message: string, duration?: number) =>
      showNotification("error", message, duration),
    warning: (message: string, duration?: number) =>
      showNotification("warning", message, duration),
    info: (message: string, duration?: number) =>
      showNotification("info", message, duration),
  };

  return { notification, notify, hideNotification };
};

export default AnimatedNotification;
