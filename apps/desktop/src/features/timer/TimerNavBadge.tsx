import { displayRemainingMs, formatCountdown } from "./runtime";
import { useTimer } from "./TimerProvider";

/** Sisa waktu kecil di pill Timer, supaya kelihatan dari halaman mana pun. */
export function TimerNavBadge() {
  const { state, now } = useTimer();
  if (state.kind === "idle") return null;
  const color = state.kind === "break" ? "bg-emerald-400" : state.kind === "paused" ? "bg-slate-400" : "bg-sun";
  return (
    <span className="inline-flex items-center gap-1 font-mono text-xs tabular-nums opacity-90">
      <span aria-hidden className={`size-1.5 rounded-full ${color} ${state.kind === "focusing" ? "animate-pulse motion-reduce:animate-none" : ""}`} />
      {state.kind === "paused" ? "paused" : formatCountdown(displayRemainingMs(state, now))}
    </span>
  );
}
