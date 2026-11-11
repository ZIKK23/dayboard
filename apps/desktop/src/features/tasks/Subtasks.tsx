import { useState } from "react";
import { Check, Play, Plus, Timer, Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { TaskRow } from "@/lib/db";
import { nowIso } from "@/lib/time";
import { cn } from "@/lib/utils";
import { EMPTY_TASK, validateTask, type SessionCount } from "./tasks";
import { createTask, deleteTask, setTaskStatus, type TaskListRow } from "./queries";

/** Daftar subtask di bawah task utama: centang selesai, mulai fokus, hapus, dan tambah cepat. Satu level saja. */
export function Subtasks({
  parent,
  items,
  counts,
  timerBusy,
  onStartFocus,
  act,
}: {
  parent: TaskListRow;
  items: TaskRow[];
  counts: Map<string, SessionCount>;
  timerBusy: boolean;
  onStartFocus: (t: TaskRow) => Promise<void>;
  act: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="mt-2 ml-12 space-y-1 border-l-2 border-white/80 pl-3">
      {items.length > 0 && (
        <ul className="space-y-1">
          {items.map((s) => {
            const done = s.status === "done";
            const c = counts.get(s.id);
            return (
              <li key={s.id} className="flex items-center gap-2 rounded-xl bg-white/50 px-2 py-1">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={done}
                  aria-label={`${done ? "Mark as not done" : "Mark as done"}: ${s.title}`}
                  onClick={() => void act(() => setTaskStatus(s, done ? "todo" : "done", nowIso()))}
                  className={cn(
                    "grid size-5 shrink-0 place-items-center rounded-md border transition-colors",
                    done ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300 bg-white hover:border-emerald-500",
                  )}
                >
                  {done && <Check className="size-3.5" />}
                </button>
                <span className={cn("min-w-0 flex-1 truncate text-sm", done && "text-muted-foreground line-through")}>{s.title}</span>
                {c && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground" title={`${c.sessions} focus sessions, ${c.minutes} min`}>
                    <Timer className="size-3" />
                    {c.sessions}
                  </span>
                )}
                <Button
                  size="icon-sm"
                  variant="ghost"
                  title={timerBusy ? "Timer is running" : "Start focus on this subtask"}
                  className={cn(done && "invisible")}
                  disabled={timerBusy || done}
                  onClick={() => void act(() => onStartFocus(s))}
                >
                  <Play />
                </Button>
                <ConfirmButton title="Delete subtask" onConfirm={() => void act(() => deleteTask(s.id))}>
                  <Trash2 />
                </ConfirmButton>
              </li>
            );
          })}
        </ul>
      )}
      <form
        className="flex gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          const err = validateTask({ title });
          if (err) return setError(err);
          setError(null);
          void act(async () => {
            await createTask({ ...EMPTY_TASK, title, projectId: parent.project_id, priority: parent.priority }, nowIso(), parent.id);
            setTitle("");
          });
        }}
      >
        <Input aria-label={`New subtask for ${parent.title}`} className="h-8 text-sm" placeholder="Add a subtask" value={title} onChange={(e) => setTitle(e.target.value)} />
        <Button type="submit" size="sm" variant="outline" aria-label="Add subtask">
          <Plus />
        </Button>
      </form>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
