import useContextStore from "../stores/context.store";

function contextCopy(workloadState, focusRemaining, meetingInMinutes) {
  if (workloadState === "in_meeting") {
    return {
      label: "In meeting",
      detail: "ARIA is suppressing non-urgent nudges.",
      tone: "var(--amber)",
    };
  }
  if (workloadState === "deep_focus") {
    return {
      label: "Deep focus",
      detail: focusRemaining ? `${focusRemaining} min left in this block.` : "Only urgent nudges will surface.",
      tone: "var(--green)",
    };
  }
  if (workloadState === "overloaded") {
    return {
      label: "High load",
      detail: meetingInMinutes !== null ? `Next meeting in ${meetingInMinutes} min.` : "Calendar pressure is elevated.",
      tone: "var(--red)",
    };
  }
  return {
    label: "Normal",
    detail: meetingInMinutes !== null ? `Next meeting in ${meetingInMinutes} min.` : "No immediate pressure signals.",
    tone: "var(--blue)",
  };
}

export default function ContextBar() {
  const workloadState = useContextStore((state) => state.workload_state);
  const focusRemaining = useContextStore((state) => state.focus_remaining_minutes);
  const meetingInMinutes = useContextStore((state) => state.meeting_in_minutes);
  const openTasks = useContextStore((state) => state.open_tasks_count);
  const predicted = useContextStore((state) => state.predicted_next_activity);
  const copy = contextCopy(workloadState, focusRemaining, meetingInMinutes);

  return (
    <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-raised)] p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-[8px] w-[8px] rounded-full" style={{ background: copy.tone }} />
          <div>
            <div className="text-[13px] font-medium text-[var(--text-1)]">{copy.label}</div>
            <div className="text-[11px] text-[var(--text-2)]">{copy.detail}</div>
          </div>
        </div>
        <div className="text-right">
          <div className="meta-label">Open tasks</div>
          <div className="font-mono text-[12px] text-[var(--text-1)]">{openTasks}</div>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-[var(--border-sub)] pt-3">
        <span className="meta-label">Next likely mode</span>
        <span className="font-mono text-[11px] text-[var(--text-2)]">{predicted}</span>
      </div>
    </div>
  );
}
