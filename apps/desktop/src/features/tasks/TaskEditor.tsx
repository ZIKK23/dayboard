import { useState } from "react";
import type { ProjectRow, TaskStatus } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fromJakartaInput, toJakartaInput } from "@/lib/time";
import { MAX_EST_SESSIONS, PRIORITY_LABEL, STATUS_LABEL, STATUS_ORDER, validateTask, type Priority, type TaskInput } from "./tasks";

export const selectClass =
  "h-10 rounded-xl border border-white/80 bg-white/70 px-3 text-sm shadow-xs outline-none backdrop-blur-md transition focus-visible:border-sky-400 focus-visible:ring-[3px] focus-visible:ring-sky-400/30";

/** Form edit task (judul, notes, project, prioritas, status, due). */
export function TaskEditor({
  initial,
  projects,
  onSave,
  onCancel,
}: {
  initial: TaskInput;
  projects: ProjectRow[];
  onSave: (t: TaskInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [t, setT] = useState<TaskInput>(initial);
  const [due, setDue] = useState(initial.dueAt ? toJakartaInput(initial.dueAt) : "");
  const [est, setEst] = useState(initial.estSessions ? String(initial.estSessions) : "");
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof TaskInput>(k: K, v: TaskInput[K]) => setT((prev) => ({ ...prev, [k]: v }));

  async function save() {
    const estSessions = est.trim() ? Number(est) : null;
    const err = validateTask({ ...t, estSessions });
    if (err) return setError(err);
    const dueAt = due ? fromJakartaInput(due) : null;
    if (due && !dueAt) return setError("Invalid due format.");
    try {
      await onSave({ ...t, dueAt, estSessions });
    } catch (e) {
      setError(String(e));
    }
  }

  // Project yang diarsipkan tetap muncul kalau sedang dipakai task ini.
  const options = projects.filter((p) => !p.archived || p.id === t.projectId);

  return (
    <form
      className="space-y-2 rounded-2xl bg-white/70 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      onKeyDown={(e) => e.key === "Escape" && onCancel()}
    >
      <Input aria-label="Title" value={t.title} onChange={(e) => set("title", e.target.value)} autoFocus />
      <textarea
        aria-label="Notes"
        placeholder="Notes (optional)"
        className="min-h-16 w-full rounded-xl border border-white/80 bg-white/70 px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-sky-400 focus-visible:ring-[3px] focus-visible:ring-sky-400/30"
        value={t.notes}
        onChange={(e) => set("notes", e.target.value)}
      />
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Project" className={selectClass} value={t.projectId ?? ""} onChange={(e) => set("projectId", e.target.value || null)}>
          <option value="">No project</option>
          {options.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.archived ? " (archived)" : ""}
            </option>
          ))}
        </select>
        <select
          aria-label="Priority"
          className={selectClass}
          value={t.priority}
          onChange={(e) => set("priority", Number(e.target.value) as Priority)}
        >
          {([1, 2, 3] as Priority[]).map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABEL[p]}
            </option>
          ))}
        </select>
        <select aria-label="Status" className={selectClass} value={t.status} onChange={(e) => set("status", e.target.value as TaskStatus)}>
          {STATUS_ORDER.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          Due (WIB)
          <Input type="datetime-local" aria-label="Due" className="w-auto" value={due} onChange={(e) => setDue(e.target.value)} />
        </label>
        {due && (
          <Button type="button" size="xs" variant="ghost" onClick={() => setDue("")}>
            Clear due
          </Button>
        )}
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          Est. sessions
          <Input
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_EST_SESSIONS}
            step={1}
            aria-label="Estimated focus sessions"
            placeholder="–"
            className="w-20"
            value={est}
            onChange={(e) => setEst(e.target.value)}
          />
        </label>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="sm">
          Save
        </Button>
      </div>
    </form>
  );
}
