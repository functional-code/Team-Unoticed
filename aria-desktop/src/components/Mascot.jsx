import { motion } from "framer-motion";

const animations = {
  idle: {},
  has_nudge: {
    scale: [1, 1.04, 1],
    transition: { duration: 4, repeat: Infinity, ease: "easeInOut" },
  },
  urgent: {
    scale: [1, 1.06, 1],
    transition: { duration: 2.5, repeat: Infinity, ease: "easeInOut" },
  },
  listening: {
    opacity: [0.6, 1, 0.6],
    transition: { duration: 1.2, repeat: Infinity, ease: "easeInOut" },
  },
  thinking: {
    rotate: 360,
    transition: { duration: 3, repeat: Infinity, ease: "linear" },
  },
  error: {},
};

function paletteFor(state) {
  switch (state) {
    case "has_nudge":
      return { surface: "var(--blue-bg)", stroke: "var(--blue)" };
    case "urgent":
      return { surface: "var(--red-bg)", stroke: "var(--red)" };
    case "listening":
      return { surface: "var(--green-bg)", stroke: "var(--green)" };
    case "thinking":
      return { surface: "var(--blue-bg)", stroke: "var(--blue)" };
    case "error":
      return { surface: "var(--red-bg)", stroke: "var(--red)" };
    default:
      return { surface: "var(--bg-raised)", stroke: "var(--text-3)" };
  }
}

export default function Mascot({ state = "idle", count = 0 }) {
  const palette = paletteFor(state);

  return (
    <div className="relative flex items-center justify-center">
      <motion.div
        animate={state}
        variants={animations}
        className="flex h-[30px] w-[30px] items-center justify-center rounded-full border border-[var(--border)]"
        style={{ background: palette.surface }}
      >
        {state === "error" ? (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={palette.stroke} strokeWidth="2.5">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        ) : (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={palette.stroke} strokeWidth="2.2">
            <path d="M12 4 5 20h3l1.75-4h4.5L16 20h3L12 4Z" strokeLinejoin="round" />
            <path d="M10.6 13h2.8" />
          </svg>
        )}
      </motion.div>

      {count > 0 && (state === "has_nudge" || state === "urgent") ? (
        <div className="absolute -bottom-1 -right-1 flex h-[14px] w-[14px] items-center justify-center rounded-full bg-[var(--amber-bg)] text-[9px] font-semibold text-[var(--amber)]">
          {count > 9 ? "9+" : count}
        </div>
      ) : null}
    </div>
  );
}
