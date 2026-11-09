import { displayRemainingMs, formatCountdown } from "./runtime";
import { useTimer } from "./TimerProvider";

/** Sisa waktu kecil di menu Timer, supaya kelihatan dari halaman mana pun. */
export function TimerNavBadge() {
  const { state, now } = useTimer();
  if (state.kind === "idle") return null;
  return (
    <span className="ml-auto font-mono text-xs tabular-nums text-muted-foreground">
      {state.kind === "paused" ? "jeda" : formatCountdown(displayRemainingMs(state, now))}
    </span>
  );
}
