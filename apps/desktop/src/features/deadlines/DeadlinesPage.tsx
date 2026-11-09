import { useCallback, useEffect, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { Check, ExternalLink, ListChecks, ListPlus, Play, RefreshCw, Undo2 } from "lucide-react";
import { deadlineUrgency, urgencyLabel, type Urgency } from "@dayboard/shared";
import { Page } from "@/components/Page";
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

export const URGENCY_STYLE: Record<Urgency, string> = {
  overdue: "bg-destructive/15 text-destructive",
  today: "bg-red-500/15 text-red-600 dark:text-red-400",
  tomorrow: "bg-orange-500/15 text-orange-600 dark:text-orange-400",
  soon: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  week: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  later: "",
};

function Badge({ className, children }: { className?: string; children: string }) {
  return <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-medium", className)}>{children}</span>;
}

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
      actions={
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
            Tampilkan selesai & lewat{hiddenCount > 0 && ` (${hiddenCount})`}
          </label>
          <Button size="sm" variant="outline" onClick={refresh} disabled={running}>
            <RefreshCw className={cn(running && "animate-spin")} /> {running ? "Mengambil…" : "Refresh"}
          </Button>
        </div>
      }
    >
      <div className="mx-auto max-w-3xl space-y-4">
        {last?.tokenInvalid && (
          <div className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-4 text-sm">
            <p className="font-medium">Token LMS kedaluwarsa</p>
            <p className="mt-1 text-muted-foreground">
              Sementara deadline diambil dari iCal (tanpa link tugas, hanya ±60 hari ke depan). Ambil token baru: login LMS
              di browser, buka DevTools → Network (centang Preserve log), buka{" "}
              <code>/admin/tool/mobile/launch.php?service=moodle_mobile_app&amp;passport=1&amp;urlscheme=moodlemobile</code>,
              salin token dari header <code>Location</code>, lalu simpan di Settings → Token Moodle WS.
            </p>
          </div>
        )}
        {last && !last.ok && (
          <p className="text-sm text-destructive">Gagal mengambil deadline: {last.error}. Menampilkan data terakhir.</p>
        )}
        {last?.ok && last.source === "ical" && !last.tokenInvalid && (
          <p className="text-xs text-muted-foreground">Sumber: iCal (fallback). Isi token WS di Settings untuk link tugas.</p>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
        {notice && <p className="text-sm text-muted-foreground">{notice}</p>}

        {groups.length === 0 && (
          <p className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
            {running ? "Mengambil deadline…" : "Tidak ada deadline aktif."}
          </p>
        )}

        {groups.map((g) => (
          <section key={g.key}>
            <h2 className="mb-2 truncate text-sm font-semibold" title={g.key}>
              {g.label}
            </h2>
            <ul className="divide-y rounded-lg border">
              {g.items.map((d) => {
                const finished = isFinished(d);
                const urgency = deadlineUrgency(d.due_at, now);
                const label = urgencyLabel(d.due_at, now);
                return (
                  <li key={d.id} className={cn("flex items-center gap-3 p-3", finished && "opacity-60")}>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className={cn("truncate text-sm font-medium", finished && "line-through")}>{d.title}</p>
                        {!finished && label && <Badge className={URGENCY_STYLE[urgency]}>{label}</Badge>}
                        {isNew(d) && <Badge className="bg-primary text-primary-foreground">Baru</Badge>}
                        {isChanged(d) && <Badge className="bg-violet-500/15 text-violet-700 dark:text-violet-400">Berubah</Badge>}
                        {d.submitted === 1 && <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">Dikumpulkan</Badge>}
                        {d.task_num !== null && <Badge className="bg-muted text-muted-foreground">{`Task #${d.task_num}`}</Badge>}
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatDateTime(d.due_at)}
                        {d.previous_due_at && ` · sebelumnya ${formatDateTime(d.previous_due_at)}`}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center">
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        title="Buka di LMS"
                        onClick={() => void act(() => openUrl(deadlineLink(d.url, d.due_at)))}
                      >
                        <ExternalLink />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        title={timerBusy ? "Timer sedang berjalan" : "Mulai fokus"}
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
                          title={`Buka Task #${d.task_num}`}
                          onClick={() => navigate("tasks", { taskId: d.task_id! })}
                        >
                          <ListChecks />
                        </Button>
                      ) : (
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          title="Jadikan task"
                          onClick={() => void act(() => promoteToTask(d, nowIso()), `"${d.title}" jadi task.`)}
                        >
                          <ListPlus />
                        </Button>
                      )}
                      {d.done_at ? (
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          title="Batal selesai"
                          onClick={() => void act(() => setDeadlineDone(d.id, null), `"${d.title}" batal ditandai selesai.`)}
                        >
                          <Undo2 />
                        </Button>
                      ) : (
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          title="Tandai selesai"
                          onClick={() =>
                            void act(() => setDeadlineDone(d.id, nowIso()), `"${d.title}" ditandai selesai. Centang "Tampilkan selesai" untuk membatalkan.`)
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
          </section>
        ))}
      </div>
    </Page>
  );
}
