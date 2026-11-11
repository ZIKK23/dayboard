import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlarmClock,
  Check,
  CheckCircle2,
  ChevronDown,
  Flag,
  FolderKanban,
  GraduationCap,
  Inbox,
  ListChecks,
  ListTodo,
  Pencil,
  Play,
  Plus,
  Timer,
  Trash2,
  Undo2,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { urgencyLabel } from "@dayboard/shared";
import { Badge } from "@/components/Badge";
import { Card } from "@/components/Card";
import { EmptyState } from "@/components/EmptyState";
import { Page } from "@/components/Page";
import { ConfirmButton } from "@/components/ConfirmButton";
import { useNavigate, useNavTarget } from "@/components/Nav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { FocusSessionRow, ProjectRow, TaskRow, TaskStatus } from "@/lib/db";
import { formatDateTime, nowIso } from "@/lib/time";
import { TONE_CLASS, type Tone } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { useTimer } from "@/features/timer/TimerProvider";
import { EMPTY_TASK, groupByStatus, groupSubtasks, PRIORITY_LABEL, sessionsByTask, STATUS_LABEL, taskProgress, taskToInput, validateTask } from "./tasks";
import {
  createTask,
  deleteTask,
  listProjects,
  listSubtasks,
  listTasks,
  listTaskSessions,
  setTaskStatus,
  updateTask,
  type TaskListRow,
} from "./queries";
import { Subtasks } from "./Subtasks";
import { selectClass, TaskEditor } from "./TaskEditor";
import { ProjectsPanel } from "./ProjectsPanel";

const PRIORITY_STYLE = {
  1: "bg-rose-100 text-rose-700",
  2: "bg-slate-100 text-slate-700",
  3: "bg-slate-100 text-slate-500",
} as const;

const STATUS_UI: Record<TaskStatus, { icon: LucideIcon; tone: Tone }> = {
  doing: { icon: Zap, tone: "amber" },
  todo: { icon: ListTodo, tone: "sky" },
  inbox: { icon: Inbox, tone: "violet" },
  done: { icon: CheckCircle2, tone: "emerald" },
};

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
  const [subtasks, setSubtasks] = useState<TaskRow[]>([]);
  const [sessions, setSessions] = useState<FocusSessionRow[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const highlightRef = useRef<HTMLLIElement | null>(null);

  const reload = useCallback(() => {
    Promise.all([listTasks(), listProjects(), listSubtasks(), listTaskSessions()])
      .then(([t, p, st, ss]) => {
        setTasks(t);
        setProjects(p);
        setSubtasks(st);
        setSessions(ss);
      })
      .catch((e) => setError(String(e)));
  }, []);

  // Muat ulang juga saat sesi fokus berganti (status "doing" diubah timer) atau ada sesi baru tercatat.
  useEffect(reload, [reload, timer.state.kind, timer.recordsVersion]);
  const toggleExpanded = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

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

  const subsByParent = groupSubtasks(subtasks);
  const counts = sessionsByTask(sessions);

  async function startFocus(t: TaskRow) {
    await timer.start({ taskId: t.id, projectId: t.project_id, lmsDeadlineId: t.lms_deadline_id, label: t.title });
    navigate("timer");
  }

  return (
    <Page
      title="Tasks"
      icon={ListTodo}
      tone="emerald"
      subtitle="TA work, assignments, and everything else"
      actions={
        <>
          <select aria-label="Filter project" className={selectClass} value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">All projects</option>
            <option value="none">No project</option>
            {activeProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <label className="glass flex h-10 cursor-pointer items-center gap-2 rounded-xl px-3 text-sm">
            <input type="checkbox" className="size-4 accent-sky-600" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />
            Done{doneCount > 0 && ` (${doneCount})`}
          </label>
          <Button variant={showProjects ? "night" : "outline"} onClick={() => setShowProjects((v) => !v)}>
            <FolderKanban /> Projects
          </Button>
        </>
      }
    >
      <div className="mx-auto max-w-4xl space-y-4">
        {showProjects && <ProjectsPanel projects={projects} onChanged={reload} />}

        <form
          className="glass rise flex gap-2 rounded-[28px] p-2"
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
          <Input aria-label="New task title" className="border-transparent bg-transparent shadow-none" placeholder="Add a task, then hit Enter" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Button type="submit" variant="sun" className="rounded-full">
            <Plus /> Add
          </Button>
        </form>
        {error && <p className="glass rounded-2xl px-4 py-2.5 text-sm text-destructive">{error}</p>}

        {groups.length === 0 && (
          <Card>
            <EmptyState icon={ListTodo} tone="emerald" title="No tasks yet">
              Type above to add your first task.
            </EmptyState>
          </Card>
        )}

        {groups.map((g, gi) => (
          <Card
            key={g.status}
            index={gi + 1}
            icon={STATUS_UI[g.status].icon}
            tone={STATUS_UI[g.status].tone}
            title={STATUS_LABEL[g.status]}
            action={<span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", TONE_CLASS[STATUS_UI[g.status].tone].bubble)}>{g.items.length}</span>}
          >
            <ul className="-mx-1 space-y-1">
              {g.items.map((t) => {
                const done = t.status === "done";
                const label = !done && t.due_at ? urgencyLabel(t.due_at, now) : null;
                const highlighted = t.id === target?.taskId;
                const subs = subsByParent.get(t.id) ?? [];
                const progress = taskProgress(t, subs, counts);
                const open = expanded.has(t.id);
                const over = progress.est !== null && progress.actual > progress.est;
                return (
                  <li
                    key={t.id}
                    ref={highlighted ? highlightRef : undefined}
                    className={cn("rounded-2xl bg-white/50 p-2.5 transition hover:bg-white/80", highlighted && "bg-sun/30 ring-2 ring-amber-400 ring-inset")}
                  >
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
                        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/80 text-xs font-medium text-muted-foreground tabular-nums">
                          #{t.num}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className={cn("truncate text-sm font-medium", done && "line-through")}>{t.title}</p>
                            {t.priority !== 2 && (
                              <Badge icon={Flag} className={PRIORITY_STYLE[t.priority]}>
                                {PRIORITY_LABEL[t.priority]}
                              </Badge>
                            )}
                            {t.project_name && (
                              <Badge className="bg-white/80 text-slate-700">
                                <span className="size-2 rounded-full" style={{ background: t.project_color ?? "#94a3b8" }} />
                                {t.project_name}
                              </Badge>
                            )}
                            {t.source === "lms" && <Badge icon={GraduationCap} className="bg-sky-100 text-sky-800">LMS</Badge>}
                            {label && <Badge icon={AlarmClock} className="bg-amber-100 text-amber-800">{label}</Badge>}
                            {(progress.est !== null || progress.actual > 0) && (
                              <Badge
                                icon={Timer}
                                className={over ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-800"}
                                title={`${progress.actual} focus session${progress.actual === 1 ? "" : "s"} (${progress.minutes} min)${progress.est !== null ? ` of ${progress.est} estimated` : ""}`}
                              >
                                {progress.est !== null ? `${progress.actual}/${progress.est}` : progress.actual}
                              </Badge>
                            )}
                            {progress.subTotal > 0 && (
                              <Badge icon={ListChecks} className="bg-white/80 text-slate-700">
                                {progress.subDone}/{progress.subTotal}
                              </Badge>
                            )}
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
                            title={open ? "Hide subtasks" : "Subtasks"}
                            aria-expanded={open}
                            onClick={() => toggleExpanded(t.id)}
                          >
                            <ChevronDown className={cn("transition-transform motion-reduce:transition-none", !open && "-rotate-90")} />
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            title={timerBusy ? "Timer is running" : "Start focus"}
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
                            <Button size="icon-sm" variant="ghost" title="Mark as not done" onClick={() => void act(() => setTaskStatus(t, "todo", nowIso()))}>
                              <Undo2 />
                            </Button>
                          ) : (
                            <Button size="icon-sm" variant="ghost" title="Mark as done" onClick={() => void act(() => setTaskStatus(t, "done", nowIso()))}>
                              <Check />
                            </Button>
                          )}
                          <ConfirmButton title="Delete task" onConfirm={() => void act(() => deleteTask(t.id))}>
                            <Trash2 />
                          </ConfirmButton>
                        </div>
                      </div>
                    )}
                    {open && editing !== t.id && (
                      <Subtasks parent={t} items={subs} counts={counts} timerBusy={timerBusy} onStartFocus={startFocus} act={act} />
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        ))}
      </div>
    </Page>
  );
}
