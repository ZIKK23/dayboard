import { useEffect, useState, type ReactNode } from "react";
import { BookOpen, File, Folder, Globe, Play } from "lucide-react";
import { deadlineUrgency, urgencyLabel } from "@dayboard/shared";
import { Page } from "@/components/Page";
import { useNavigate } from "@/components/Nav";
import { useSync } from "@/components/SyncProvider";
import { Button } from "@/components/ui/button";
import type { FocusSessionRow, PinnedPathRow } from "@/lib/db";
import { formatDate, formatDateTime, nowIso } from "@/lib/time";
import { cn } from "@/lib/utils";
import { WS_LOOKBACK_MS } from "@/lib/sources/lmsSync";
import { AgendaList } from "@/features/agenda/AgendaList";
import { upcomingDeadlines } from "@/features/deadlines/deadlines";
import { URGENCY_STYLE } from "@/features/deadlines/DeadlinesPage";
import { listDeadlines, type DeadlineListRow } from "@/features/deadlines/queries";
import { listPinned, loadSettings } from "@/features/settings/queries";
import { openPinned } from "@/features/settings/PinnedSection";
import { listTasks, type TaskListRow } from "@/features/tasks/queries";
import { PRIORITY_LABEL, priorityTasks } from "@/features/tasks/tasks";
import { listTodaySessions } from "@/features/timer/queries";
import { summarize } from "@/features/timer/runtime";
import { useTimer } from "@/features/timer/TimerProvider";

const KIND_ICON = { file: File, folder: Folder, url: Globe } as const;

function Card({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-lg border p-4", className)}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>;

export function TodayPage() {
  const timer = useTimer();
  const navigate = useNavigate();
  const { version } = useSync();
  const [week, setWeek] = useState(false);
  const [deadlines, setDeadlines] = useState<DeadlineListRow[]>([]);
  const [tasks, setTasks] = useState<TaskListRow[]>([]);
  const [pinned, setPinned] = useState<PinnedPathRow[]>([]);
  const [sessions, setSessions] = useState<FocusSessionRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const since = new Date(Date.parse(nowIso()) - WS_LOOKBACK_MS).toISOString();
    Promise.all([listDeadlines(since), listTasks(), listPinned()])
      .then(([d, t, p]) => {
        setDeadlines(d);
        setTasks(t);
        setPinned(p);
      })
      .catch((e) => setError(String(e)));
  }, [version, timer.state.kind]);

  useEffect(() => {
    listTodaySessions(nowIso())
      .then(setSessions)
      .catch(() => {});
  }, [timer.recordsVersion]);

  async function act(fn: () => Promise<unknown>) {
    try {
      setError(null);
      setNotice(null);
      await fn();
    } catch (e) {
      setError(String(e));
    }
  }

  const now = nowIso();
  const timerBusy = timer.state.kind === "focusing" || timer.state.kind === "paused";
  const focus = summarize(sessions);
  const upcoming = upcomingDeadlines(deadlines, now);
  const top = priorityTasks(tasks, now);

  async function startFocus(link: Parameters<typeof timer.start>[0]) {
    await timer.start(link);
    navigate("timer");
  }

  /** Buka file TA utama di app default (Word), lalu mulai timer berlabel TA. */
  async function startTa() {
    const s = await loadSettings();
    const file = pinned.find((p) => p.id === s.taPinnedId);
    if (!file) {
      setError("File TA utama belum dipilih. Atur di Settings → Sesi TA.");
      return;
    }
    await openPinned(file);
    if (timerBusy) {
      setNotice("File TA dibuka. Timer sudah berjalan, jadi sesi baru tidak dimulai.");
      return;
    }
    await timer.start({ label: "TA", projectId: s.taProjectId });
    setNotice("File TA dibuka dan sesi fokus TA dimulai.");
  }

  return (
    <Page
      title="Today"
      actions={
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted-foreground">{formatDate(now)}</span>
          <Button size="sm" onClick={() => void act(startTa)}>
            <BookOpen /> Mulai sesi TA
          </Button>
        </div>
      }
    >
      <div className="mx-auto max-w-5xl space-y-4">
        {error && <p className="text-sm text-destructive">{error}</p>}
        {notice && <p className="text-sm text-muted-foreground">{notice}</p>}

        <div className="grid grid-cols-[1fr_auto] gap-4">
          <Card title="Quick links">
            {pinned.length === 0 ? (
              <Empty>Belum ada. Tambah di Settings → Quick access.</Empty>
            ) : (
              <div className="flex flex-wrap gap-2">
                {pinned.map((p) => {
                  const Icon = KIND_ICON[p.kind];
                  return (
                    <Button key={p.id} size="sm" variant="outline" title={p.value} onClick={() => void act(() => openPinned(p))}>
                      <Icon /> {p.label}
                    </Button>
                  );
                })}
              </div>
            )}
          </Card>
          <Card title="Fokus hari ini" className="min-w-48">
            <p className="text-2xl font-semibold tabular-nums">
              {Math.floor(focus.minutes / 60)}j {focus.minutes % 60}m
            </p>
            <p className="text-xs text-muted-foreground">{focus.sessions} sesi selesai</p>
          </Card>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Card
            title="Deadline 7 hari"
            action={
              <button type="button" className="text-xs text-muted-foreground hover:underline" onClick={() => navigate("deadlines")}>
                Semua deadline
              </button>
            }
          >
            {upcoming.length === 0 ? (
              <Empty>Tidak ada deadline dalam 7 hari.</Empty>
            ) : (
              <ul className="space-y-1">
                {upcoming.map((d) => {
                  const label = urgencyLabel(d.due_at, now);
                  return (
                    <li key={d.id} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted/60">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-sm">{d.title}</p>
                          {label && (
                            <span className={cn("shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium", URGENCY_STYLE[deadlineUrgency(d.due_at, now)])}>
                              {label}
                            </span>
                          )}
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                          {d.course_name ?? d.course_code ?? "Tanpa matkul"} · {formatDateTime(d.due_at)}
                        </p>
                      </div>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        title={timerBusy ? "Timer sedang berjalan" : "Mulai fokus"}
                        disabled={timerBusy}
                        onClick={() => void act(() => startFocus({ lmsDeadlineId: d.id, taskId: d.task_id, label: d.title }))}
                      >
                        <Play />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card
            title="Task prioritas"
            action={
              <button type="button" className="text-xs text-muted-foreground hover:underline" onClick={() => navigate("tasks")}>
                Semua task
              </button>
            }
          >
            {top.length === 0 ? (
              <Empty>Tidak ada task yang sedang dikerjakan, prioritas tinggi, atau due hari ini.</Empty>
            ) : (
              <ul className="space-y-1">
                {top.map((t) => (
                  <li key={t.id} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted/60">
                    <span className="w-8 shrink-0 text-xs text-muted-foreground tabular-nums">#{t.num}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{t.title}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {[t.status === "doing" ? "Dikerjakan" : null, t.priority === 1 ? PRIORITY_LABEL[1] : null, t.project_name, t.due_at ? `Due ${formatDateTime(t.due_at)}` : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      title={timerBusy ? "Timer sedang berjalan" : "Mulai fokus"}
                      disabled={timerBusy}
                      onClick={() =>
                        void act(() => startFocus({ taskId: t.id, projectId: t.project_id, lmsDeadlineId: t.lms_deadline_id, label: t.title }))
                      }
                    >
                      <Play />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <Card
          title="Agenda"
          action={
            <button type="button" className="text-xs text-muted-foreground hover:underline" onClick={() => setWeek((w) => !w)}>
              {week ? "Hari ini & besok" : "7 hari ke depan"}
            </button>
          }
        >
          <AgendaList days={week ? 7 : 2} />
        </Card>
      </div>
    </Page>
  );
}
