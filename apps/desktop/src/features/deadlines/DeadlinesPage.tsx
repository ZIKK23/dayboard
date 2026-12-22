import { useCallback, useEffect, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  BadgeCheck,
  CalendarClock,
  Check,
  CloudAlert,
  ExternalLink,
  GraduationCap,
  History,
  KeyRound,
  ListChecks,
  ListPlus,
  PartyPopper,
  Play,
  RefreshCw,
  Sparkles,
  Undo2,
} from "lucide-react";
import { deadlineUrgency, urgencyLabel } from "@dayboard/shared";
import { Badge, URGENCY_ICON, URGENCY_STYLE } from "@/components/Badge";
import { Card } from "@/components/Card";
import { EmptyState } from "@/components/EmptyState";
import { IconBubble } from "@/components/IconBubble";
import { Page } from "@/components/Page";
import { TONE_CLASS, toneFor } from "@/lib/tones";
import { useNavigate } from "@/components/Nav";
import { Button } from "@/components/ui/button";
import { formatDateTime, nowIso } from "@/lib/time";
import { deadlineLink } from "@/lib/sources/moodleWs";
import { WS_LOOKBACK_MS } from "@/lib/sources/lmsSync";
import { cn } from "@/lib/utils";
import { useTimer } from "@/features/timer/TimerProvider";
import { filterDeadlines, groupByCourse, isChanged, isFinished, isNew } from "./deadlines";
import { listDeadlines, markAllSeen, promoteToTask, setDeadlineDone, type DeadlineListRow } from "./queries";
import { useSync } from "@/components/SyncProvider";

export function DeadlinesPage() {
  const { running, lms: last, version, refresh } = useSync();
  const timer = useTimer();
  const navigate = useNavigate();
  const [rows, setRows] = useState<DeadlineListRow[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reload = useCallback(() => {
    const since = new Date(Date.parse(nowIso()) - WS_LOOKBACK_MS).toISOString();
    listDeadlines(since)
      .then(setRows)
      .catch((e) => setError(String(e)));
  }, []);

  useEffect(reload, [reload, version]);

  // Badge baru/berubah hilang setelah halaman ini ditinggalkan (sudah dilihat).
  useEffect(() => () => void markAllSeen(nowIso()).catch(() => {}), []);

  async function act(fn: () => Promise<void>, message?: string) {
    try {
      setError(null);
      await fn();
      if (message) setNotice(message);
      reload();
    } catch (e) {
      setError(String(e));
    }
  }

  const timerBusy = timer.state.kind === "focusing" || timer.state.kind === "paused";
  async function startFocus(d: DeadlineListRow) {
    await timer.start({ lmsDeadlineId: d.id, taskId: d.task_id, label: d.title });
    navigate("timer");
  }

  const now = nowIso();
  const groups = groupByCourse(filterDeadlines(rows, now, showAll));
  const hiddenCount = rows.length - filterDeadlines(rows, now, false).length;

  return (
    <Page
      title="Deadlines"
      icon={CalendarClock}
      tone="rose"
      subtitle="LMS assignments by course"
      actions={
        <>
          <label className="glass flex h-10 cursor-pointer items-center gap-2 rounded-xl px-3 text-sm">
            <input type="checkbox" className="size-4 accent-sky-600" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
            <History className="size-4 text-muted-foreground" />
            Done & overdue{hiddenCount > 0 && ` (${hiddenCount})`}
          </label>
          <Button variant="outline" onClick={refresh} disabled={running}>
            <RefreshCw className={cn(running && "animate-spin")} /> {running ? "Fetching…" : "Refresh"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {last?.tokenInvalid && (
          <div className="glass flex gap-3 rounded-2xl border-amber-300 bg-amber-50/80 p-4 text-sm">
            <IconBubble icon={KeyRound} tone="amber" />
            <div className="min-w-0">
            <p className="font-medium">LMS token expired</p>
            <p className="mt-1 text-muted-foreground">
              Deadlines are coming from iCal for now (no assignment links, only ±60 days ahead). To get a new token: log in to
              the LMS in your browser, open DevTools → Network (tick Preserve log), open{" "}
              <code>/admin/tool/mobile/launch.php?service=moodle_mobile_app&amp;passport=1&amp;urlscheme=moodlemobile</code>,
              copy the URL of the red <code>token=…</code> request (or the <code>Location</code> header) and paste it as-is into Settings → Moodle WS token.
            </p>
            </div>
          </div>
        )}
        {last && !last.ok && (
          <p className="glass flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm text-destructive">
            <CloudAlert className="size-4 shrink-0" /> Failed to fetch deadlines: {last.error}. Showing last known data.
          </p>
        )}
        {last?.ok && last.source === "ical" && !last.tokenInvalid && (
          <p className="text-xs text-muted-foreground">Source: iCal (fallback). Add a WS token in Settings to get assignment links.</p>
        )}
        {error && <p className="glass rounded-2xl px-4 py-2.5 text-sm text-destructive">{error}</p>}
        {notice && <p className="glass rounded-2xl px-4 py-2.5 text-sm text-muted-foreground">{notice}</p>}

        {groups.length === 0 && (
          <Card>
            <EmptyState icon={running ? RefreshCw : PartyPopper} tone="emerald" title={running ? "Fetching deadlines…" : "No active deadlines"}>
              {!running && "Enjoy the free time."}
            </EmptyState>
          </Card>
        )}

        <div className="grid items-start gap-4 xl:grid-cols-2">
        {groups.map((g, gi) => (
          <Card
            key={g.key}
            index={gi}
            icon={GraduationCap}
            tone={toneFor(g.key)}
            title={<span title={g.key}>{g.label}</span>}
            action={<span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", TONE_CLASS[toneFor(g.key)].bubble)}>{g.items.length}</span>}
          >
            <ul className="-mx-1 space-y-1">
              {g.items.map((d) => {
                const finished = isFinished(d);
                const urgency = deadlineUrgency(d.due_at, now);
                const label = urgencyLabel(d.due_at, now);
                return (
                  <li key={d.id} className={cn("flex items-center gap-3 rounded-2xl bg-white/50 p-2.5 transition hover:bg-white/80", finished && "opacity-60")}>
                    <IconBubble icon={finished ? BadgeCheck : URGENCY_ICON[urgency]} tone={finished ? "emerald" : toneFor(g.key)} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className={cn("truncate text-sm font-medium", finished && "line-through")}>{d.title}</p>
                        {!finished && label && <Badge icon={URGENCY_ICON[urgency]} className={URGENCY_STYLE[urgency]}>{label}</Badge>}
                        {isNew(d) && <Badge icon={Sparkles} className="bg-sky-600 text-white">New</Badge>}
                        {isChanged(d) && <Badge icon={History} className="bg-violet-100 text-violet-800">Changed</Badge>}
                        {d.submitted === 1 && <Badge icon={BadgeCheck} className="bg-emerald-100 text-emerald-800">Submitted</Badge>}
                        {d.task_num !== null && <Badge icon={ListChecks} className="bg-slate-100 text-slate-700">{`Task #${d.task_num}`}</Badge>}
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatDateTime(d.due_at)}
                        {d.previous_due_at && ` · was ${formatDateTime(d.previous_due_at)}`}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center">
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        title="Open in LMS"
                        onClick={() => void act(() => openUrl(deadlineLink(d.url, d.due_at)))}
                      >
                        <ExternalLink />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        title={timerBusy ? "Timer is running" : "Start focus"}
                        className={cn(finished && "invisible")}
                        disabled={timerBusy || finished}
                        onClick={() => void act(() => startFocus(d))}
                      >
                        <Play />
                      </Button>
                      {d.task_id ? (
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          title={`Open Task #${d.task_num}`}
                          onClick={() => navigate("tasks", { taskId: d.task_id! })}
                        >
                          <ListChecks />
                        </Button>
                      ) : (
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          title="Turn into task"
                          onClick={() => void act(() => promoteToTask(d, nowIso()), `"${d.title}" is now a task.`)}
                        >
                          <ListPlus />
                        </Button>
                      )}
                      {d.done_at ? (
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          title="Mark as not done"
                          onClick={() => void act(() => setDeadlineDone(d.id, null), `"${d.title}" marked as not done.`)}
                        >
                          <Undo2 />
                        </Button>
                      ) : (
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          title="Mark as done"
                          onClick={() =>
                            void act(() => setDeadlineDone(d.id, nowIso()), `"${d.title}" marked as done. Tick "Done & overdue" to undo.`)
                          }
                        >
                          <Check />
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        ))}
        </div>
      </div>
    </Page>
  );
}
