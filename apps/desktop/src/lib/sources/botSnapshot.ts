// Susun snapshot ringkas untuk bot (D6, section 7.2). Murni: semua data + `now` dari parameter.
// Hanya field di kontrak @dayboard/shared yang ikut; deskripsi LMS, catatan task, path, dan URL tidak.
import { clipText, type SnapshotPush } from "@dayboard/shared";
import type { CalendarEventRow, FocusSessionRow } from "@/lib/db";
import type { DeadlineListRow } from "@/features/deadlines/queries";
import type { TaskListRow } from "@/features/tasks/queries";
import { isFinished } from "@/features/deadlines/deadlines";
import { summarize } from "@/features/timer/runtime";

export const AGENDA_DAYS = 7;

const title = (t: string) => clipText(t) ?? "(tanpa judul)";

export function buildSnapshot(input: {
  deadlines: DeadlineListRow[];
  tasks: TaskListRow[];
  events: CalendarEventRow[];
  todaySessions: FocusSessionRow[];
  now: string;
}): SnapshotPush {
  const { now } = input;
  const nowMs = Date.parse(now);
  const agendaEnd = nowMs + AGENDA_DAYS * 24 * 60 * 60_000;
  return {
    generatedAt: now,
    deadlines: input.deadlines
      .filter((d) => !isFinished(d) && Date.parse(d.due_at) >= nowMs)
      .map((d) => ({
        uid: d.source_uid,
        title: title(d.title),
        course: clipText(d.course_name ?? d.course_code),
        dueAt: d.due_at,
      })),
    tasks: input.tasks.flatMap((t) =>
      t.status === "done"
        ? []
        : [{ num: t.num, title: title(t.title), project: clipText(t.project_name), priority: t.priority, status: t.status, dueAt: t.due_at }],
    ),
    agenda: input.events
      .filter((e) => Date.parse(e.end_at) >= nowMs && Date.parse(e.start_at) < agendaEnd)
      .map((e) => ({
        title: title(e.title),
        startAt: e.start_at,
        endAt: e.end_at,
        allDay: e.all_day === 1,
        location: clipText(e.location),
      })),
    focusToday: { minutes: Math.min(summarize(input.todaySessions).minutes, 24 * 60) },
  };
}
