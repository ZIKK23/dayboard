import { useCallback, useEffect, useRef, useState } from "react";
import { Check, FolderKanban, Pencil, Play, Trash2, Undo2 } from "lucide-react";
import { urgencyLabel } from "@dayboard/shared";
import { Page } from "@/components/Page";
import { ConfirmButton } from "@/components/ConfirmButton";
import { useNavigate, useNavTarget } from "@/components/Nav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ProjectRow } from "@/lib/db";
import { formatDateTime, nowIso } from "@/lib/time";
import { cn } from "@/lib/utils";
import { useTimer } from "@/features/timer/TimerProvider";
import { EMPTY_TASK, groupByStatus, PRIORITY_LABEL, STATUS_LABEL, taskToInput, validateTask } from "./tasks";
import { createTask, deleteTask, listProjects, listTasks, setTaskStatus, updateTask, type TaskListRow } from "./queries";
import { selectClass, TaskEditor } from "./TaskEditor";
import { ProjectsPanel } from "./ProjectsPanel";

const PRIORITY_STYLE = {
  1: "bg-red-500/15 text-red-600 dark:text-red-400",
  2: "bg-muted text-muted-foreground",
  3: "bg-muted text-muted-foreground/70",
} as const;

/** Filter project: semua, tanpa project, atau id project. */
type ProjectFilter = "all" | "none" | string;

export function TasksPage() {
  const timer = useTimer();
  const navigate = useNavigate();
  const target = useNavTarget();
  const [tasks, setTasks] = useState<TaskListRow[]>([]);
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [filter, setFilter] = useState<ProjectFilter>("all");
  const [showDone, setShowDone] = useState(false);
  const [showProjects, setShowProjects] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const highlightRef = useRef<HTMLLIElement | null>(null);

  const reload = useCallback(() => {
    Promise.all([listTasks(), listProjects()])
      .then(([t, p]) => {
        setTasks(t);
        setProjects(p);
      })
      .catch((e) => setError(String(e)));
  }, []);

  // Muat ulang juga saat sesi fokus berganti (status "doing" diubah timer).
  useEffect(reload, [reload, timer.state.kind]);

  // Datang dari halaman lain dengan target task: tampilkan meski selesai, lalu scroll ke sana.
  const targetTask = target?.taskId ? tasks.find((t) => t.id === target.taskId) : undefined;
  useEffect(() => {
    if (!targetTask) return;
    if (targetTask.status === "done") setShowDone(true);
    setFilter("all");
    requestAnimationFrame(() => highlightRef.current?.scrollIntoView({ block: "center" }));
  }, [targetTask]);

  async function act(fn: () => Promise<unknown>) {
    try {
      setError(null);
      await fn();
      reload();
    } catch (e) {
      setError(String(e));
    }
  }

  const visible = tasks.filter(
    (t) => (filter === "all" || (filter === "none" ? t.project_id === null : t.project_id === filter)) && (showDone || t.status !== "done"),
  );
  const doneCount = tasks.filter((t) => t.status === "done").length;
  const groups = groupByStatus(visible);
  const now = nowIso();
  const timerBusy = timer.state.kind === "focusing" || timer.state.kind === "paused";
  const activeProjects = projects.filter((p) => !p.archived);

  async function startFocus(t: TaskListRow) {
    await timer.start({ taskId: t.id, projectId: t.project_id, lmsDeadlineId: t.lms_deadline_id, label: t.title });
    navigate("timer");
  }

  return (
    <Page
      title="Tasks"
      actions={
        <div className="flex items-center gap-3">
          <select aria-label="Filter project" className={cn(selectClass, "h-8")} value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">Semua project</option>
            <option value="none">Tanpa project</option>
            {activeProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />
            Tampilkan selesai{doneCount > 0 && ` (${doneCount})`}
          </label>
          <Button size="sm" variant={showProjects ? "secondary" : "outline"} onClick={() => setShowProjects((v) => !v)}>
            <FolderKanban /> Project
          </Button>
        </div>
      }
    >
      <div className="mx-auto max-w-3xl space-y-4">
        {showProjects && <ProjectsPanel projects={projects} onChanged={reload} />}

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const err = validateTask({ title });
            if (err) return setError(err);
            const projectId = filter !== "all" && filter !== "none" ? filter : null;
            void act(async () => {
              await createTask({ ...EMPTY_TASK, title, projectId }, nowIso());
              setTitle("");
            });
          }}
        >
          <Input placeholder="Tambah task, lalu Enter" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Button type="submit" className="h-9">
            Tambah
          </Button>
        </form>
        {error && <p className="text-sm text-destructive">{error}</p>}

        {groups.length === 0 && (
          <p className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">Belum ada task.</p>
        )}

        {groups.map((g) => (
          <section key={g.status}>
            <h2 className="mb-2 text-sm font-semibold">
              {STATUS_LABEL[g.status]} <span className="font-normal text-muted-foreground">({g.items.length})</span>
            </h2>
            <ul className="divide-y rounded-lg border">
              {g.items.map((t) => {
                const done = t.status === "done";
                const label = !done && t.due_at ? urgencyLabel(t.due_at, now) : null;
                const highlighted = t.id === target?.taskId;
                return (
                  <li key={t.id} ref={highlighted ? highlightRef : undefined} className={cn("p-3", highlighted && "bg-primary/5 ring-2 ring-primary/40 ring-inset")}>
                    {editing === t.id ? (
                      <TaskEditor
                        initial={taskToInput(t)}
                        projects={projects}
                        onCancel={() => setEditing(null)}
                        onSave={async (input) => {
                          await updateTask(t, input, nowIso());
                          setEditing(null);
                          reload();
                        }}
                      />
                    ) : (
                      <div className={cn("flex items-center gap-3", done && "opacity-60")}>
                        <span className="w-8 shrink-0 text-xs text-muted-foreground tabular-nums">#{t.num}</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className={cn("truncate text-sm font-medium", done && "line-through")}>{t.title}</p>
                            {t.priority !== 2 && (
                              <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-medium", PRIORITY_STYLE[t.priority])}>
                                {PRIORITY_LABEL[t.priority]}
                              </span>
                            )}
                            {t.project_name && (
                              <span className="flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[11px]">
                                <span className="size-2 rounded-full" style={{ background: t.project_color ?? undefined }} />
                                {t.project_name}
                              </span>
                            )}
                            {t.source === "lms" && <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[11px] text-sky-700 dark:text-sky-400">LMS</span>}
                            {label && <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] text-amber-700 dark:text-amber-400">{label}</span>}
                          </div>
                          {(t.due_at || t.notes) && (
                            <p className="mt-0.5 truncate text-xs text-muted-foreground">
                              {t.due_at && `Due ${formatDateTime(t.due_at)}`}
                              {t.due_at && t.notes && " · "}
                              {t.notes}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center">
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            title={timerBusy ? "Timer sedang berjalan" : "Mulai fokus"}
                            className={cn(done && "invisible")}
                            disabled={timerBusy || done}
                            onClick={() => void act(() => startFocus(t))}
                          >
                            <Play />
                          </Button>
                          <Button size="icon-sm" variant="ghost" title="Edit" onClick={() => setEditing(t.id)}>
                            <Pencil />
                          </Button>
                          {done ? (
                            <Button size="icon-sm" variant="ghost" title="Batal selesai" onClick={() => void act(() => setTaskStatus(t, "todo", nowIso()))}>
                              <Undo2 />
                            </Button>
                          ) : (
                            <Button size="icon-sm" variant="ghost" title="Tandai selesai" onClick={() => void act(() => setTaskStatus(t, "done", nowIso()))}>
                              <Check />
                            </Button>
                          )}
                          <ConfirmButton title="Hapus task" onConfirm={() => void act(() => deleteTask(t.id))}>
                            <Trash2 />
                          </ConfirmButton>
                        </div>
                      </div>
                    )}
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
