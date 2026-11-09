import { useEffect, useState } from "react";
import { Pause, Play, Square } from "lucide-react";
import { Page } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { FocusEndReason, FocusSessionRow } from "@/lib/db";
import { formatTime, nowIso } from "@/lib/time";
import { loadSettings } from "@/features/settings/queries";
import { DEFAULT_SETTINGS, type AppSettings } from "@/features/settings/settings";
import { focusDurationMs } from "./machine";
import { displayRemainingMs, formatCountdown, rowToSession, summarize } from "./runtime";
import { listTodaySessions } from "./queries";
import { useTimer } from "./TimerProvider";

const STATUS = { idle: "Siap", focusing: "Fokus", paused: "Dijeda", break: "Istirahat" } as const;

const REASON: Record<FocusEndReason, string> = {
  completed: "selesai",
  stopped: "dihentikan",
  interrupted_cut: "terputus, dipotong",
  interrupted_counted: "terputus, dihitung",
};

export function TimerPage() {
  const timer = useTimer();
  const { state, now } = timer;
  const [label, setLabel] = useState("");
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [today, setToday] = useState<FocusSessionRow[]>([]);

  useEffect(() => {
    loadSettings().then(setSettings).catch(() => {});
  }, []);

  useEffect(() => {
    listTodaySessions(nowIso())
      .then(setToday)
      .catch(() => {});
  }, [timer.recordsVersion]);

  const summary = summarize(today);
  const finished = today.filter((r) => r.ended_at && r.end_reason);
  const display =
    state.kind === "idle" ? formatCountdown(settings.focusMinutes * 60_000) : formatCountdown(displayRemainingMs(state, now));
  const sessionLabel = state.kind === "focusing" || state.kind === "paused" ? state.session.label : null;

  return (
    <Page title="Timer">
      <div className="mx-auto max-w-xl space-y-6">
        <section className="rounded-lg border p-8 text-center">
          <p className="text-sm font-medium text-muted-foreground">{STATUS[state.kind]}</p>
          <p className="mt-2 font-mono text-7xl font-semibold tabular-nums">{display}</p>
          {sessionLabel && <p className="mt-2 text-sm">{sessionLabel}</p>}

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            {(state.kind === "idle" || state.kind === "break") && (
              <form
                className="flex w-full max-w-sm gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void timer.start({ label }).then(() => setLabel(""));
                }}
              >
                <Input placeholder="Label (opsional), mis. TA bab 3" value={label} onChange={(e) => setLabel(e.target.value)} />
                <Button type="submit" disabled={!timer.ready}>
                  <Play /> Mulai fokus
                </Button>
              </form>
            )}
            {state.kind === "focusing" && (
              <Button variant="outline" onClick={timer.pause}>
                <Pause /> Jeda
              </Button>
            )}
            {state.kind === "paused" && (
              <Button onClick={timer.resume}>
                <Play /> Lanjut
              </Button>
            )}
            {state.kind !== "idle" && (
              <Button variant="ghost" onClick={timer.stop}>
                <Square /> {state.kind === "break" ? "Lewati istirahat" : "Stop"}
              </Button>
            )}
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            Fokus {settings.focusMinutes} menit, istirahat {settings.breakMinutes} menit. Ubah di Settings.
          </p>
          {timer.error && <p className="mt-2 text-xs text-destructive">{timer.error}</p>}
        </section>

        <section className="rounded-lg border p-4">
          <h2 className="text-sm font-semibold">
            Hari ini: {summary.sessions} sesi, {summary.minutes} menit fokus
          </h2>
          {finished.length > 0 && (
            <ul className="mt-2 divide-y text-sm">
              {finished.map((r) => (
                <li key={r.id} className="flex justify-between gap-3 py-1.5">
                  <span className="truncate">
                    {formatTime(r.started_at)}–{formatTime(r.ended_at!)} {r.label ?? "Tanpa label"}
                  </span>
                  <span className="shrink-0 text-muted-foreground">
                    {Math.round(focusDurationMs({ ...rowToSession(r), endedAt: r.ended_at!, endReason: r.end_reason! }) / 60_000)}{" "}
                    menit, {REASON[r.end_reason!]}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Page>
  );
}
