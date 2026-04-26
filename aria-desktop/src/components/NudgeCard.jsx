import { motion } from "framer-motion";
import useAppStore from "../stores/app.store";
import useNudgeStore from "../stores/nudge.store";

function accentFor(urgency) {
  if (urgency === "urgent") {
    return "var(--red)";
  }
  if (urgency === "queued") {
    return "var(--amber)";
  }
  return "var(--blue)";
}

export default function NudgeCard({ nudge }) {
  const accept = useNudgeStore((state) => state.accept);
  const dismiss = useNudgeStore((state) => state.dismiss);
  const snooze = useNudgeStore((state) => state.snooze);
  const goToCompose = useAppStore((state) => state.goToCompose);

  async function handlePrimary() {
    await accept(nudge.id);
    const nextType = nudge.primary_action_type === "draft_reply" ? "reply" : nudge.primary_action_type;
    goToCompose(nextType || "free", {
      ...nudge.context,
      nudge_reason: nudge.body || nudge.reason,
      original_subject: nudge.title,
    });
  }

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0, marginBottom: 0 }}
      className="relative overflow-hidden rounded-[8px] border border-[var(--border)] bg-[var(--bg-raised)]"
    >
      <div className="absolute bottom-0 left-0 top-0 w-[2px]" style={{ background: accentFor(nudge.urgency) }} />
      <div className="p-4 pl-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[13px] font-medium text-[var(--text-1)]">{nudge.title}</div>
            <div className="mt-1 text-[12px] leading-[1.55] text-[var(--text-2)]">{nudge.body || nudge.reason}</div>
          </div>
          <button className="icon-button" onClick={() => dismiss(nudge.id)} aria-label="Dismiss nudge">
            x
          </button>
        </div>

        <div className="mt-4 flex items-center gap-2">
          <button className="primary-button" onClick={handlePrimary}>
            {nudge.primary_action_label}
          </button>
          <button className="secondary-button" onClick={() => snooze(nudge.id, 30)}>
            Snooze 30m
          </button>
        </div>
      </div>
    </motion.article>
  );
}
