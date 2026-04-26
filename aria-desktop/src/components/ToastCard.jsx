import { motion } from "framer-motion";
import { useEffect, useState } from "react";

function accentFor(nudge) {
  if (nudge?.urgency === "urgent" || nudge?.score >= 0.8) {
    return "var(--red)";
  }
  if (nudge?.urgency === "queued" || nudge?.score >= 0.45) {
    return "var(--amber)";
  }
  return "var(--blue)";
}

export default function ToastCard({ nudge, onExpire, onClose }) {
  const [timeLeft, setTimeLeft] = useState(12);
  const accent = accentFor(nudge);

  useEffect(() => {
    setTimeLeft(12);
  }, [nudge?.id]);

  useEffect(() => {
    if (!nudge) {
      return undefined;
    }
    if (timeLeft <= 0) {
      onExpire();
      return undefined;
    }
    const timer = window.setTimeout(() => setTimeLeft((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [nudge, onExpire, timeLeft]);

  if (!nudge) {
    return null;
  }

  return (
    <motion.article
      initial={{ x: 280, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 280, opacity: 0 }}
      className="toast-card"
      style={{ borderLeftColor: accent }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="meta-label">ARIA</div>
          <div className="mt-1 text-[13px] font-medium text-[var(--text-1)]">{nudge.title}</div>
          <div className="mt-1 text-[12px] leading-[1.55] text-[var(--text-2)]">{nudge.body || nudge.reason}</div>
        </div>
        <div className="font-mono text-[10px] text-[var(--text-2)]">{timeLeft}s</div>
      </div>

      <div className="mt-4 flex items-center gap-2 border-t border-[var(--border-sub)] pt-3">
        <button
          className="primary-button"
          onClick={() => {
            window.aria.panel.expand();
            onClose();
          }}
        >
          Review
        </button>
        <button className="secondary-button" onClick={onClose}>
          Dismiss
        </button>
      </div>

      <div className="mt-3 h-[2px] w-full overflow-hidden rounded-full bg-[var(--bg-overlay)]">
        <motion.div
          initial={{ width: "100%" }}
          animate={{ width: "0%" }}
          transition={{ duration: 12, ease: "linear" }}
          className="h-full"
          style={{ background: accent }}
        />
      </div>
    </motion.article>
  );
}
