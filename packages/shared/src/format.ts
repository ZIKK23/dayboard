// Format pesan Telegram (parse_mode HTML). Murni: `now` selalu dari parameter. Waktu tampil dalam WIB.
// Format item deadline setara lms-reminder: judul tebal, 📚 matkul, ⏰ waktu WIB.
import { daysUntil, urgencyLabel, wibDayNumber } from "./deadlines";
import type { SnapshotDeadline, SnapshotEvent, SnapshotPush, SnapshotTask } from "./types";

const DAY_MS = 24 * 60 * 60_000;
const WIB_OFFSET_MS = 7 * 60 * 60_000;

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Escape + potong (pesan Telegram maks. 4096 karakter; daftar berisi sampai 15 baris). */
const short = (s: string, n = 80) => {
  const chars = Array.from(s); // per code point: emoji tidak terpotong jadi surrogate tunggal
  return escapeHtml(chars.length > n ? `${chars.slice(0, n - 1).join("")}…` : s);
};

const fmt = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function parts(iso: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of fmt.formatToParts(new Date(iso))) out[p.type] = p.value;
  return out;
}

/** "Kam, 12 Nov 2026 23:59 WIB" */
export function formatWib(iso: string): string {
  const p = parts(iso);
  return `${p.weekday}, ${p.day} ${p.month} ${p.year} ${p.hour}:${p.minute} WIB`;
}

/** "Kam, 12 Nov" */
export function formatDay(iso: string): string {
  const p = parts(iso);
  return `${p.weekday}, ${p.day} ${p.month}`;
}

/** "23:59" */
export function formatClock(iso: string): string {
  const p = parts(iso);
  return `${p.hour}:${p.minute}`;
}

/** Blok satu deadline, sama dengan `fmt()` di lms-reminder. */
export function formatDeadline(d: SnapshotDeadline): string {
  return `<b>${escapeHtml(d.title)}</b>\n📚 ${escapeHtml(d.course ?? "Tanpa matkul")}\n⏰ ${formatWib(d.dueAt)}`;
}

/** "update terakhir: Sel, 10 Nov 10:15 (5 menit lalu)". Wajib ada di tiap pesan berbasis snapshot (6.3). */
export function formatLastUpdate(pushedAt: string | null, now: string): string {
  if (!pushedAt) return "<i>update terakhir: belum pernah sinkron dari laptop</i>";
  const mins = Math.max(0, Math.round((Date.parse(now) - Date.parse(pushedAt)) / 60_000));
  const ago = mins < 60 ? `${mins} menit lalu` : mins < 48 * 60 ? `${Math.round(mins / 60)} jam lalu` : `${Math.round(mins / 1440)} hari lalu`;
  return `<i>update terakhir: ${formatDay(pushedAt)} ${formatClock(pushedAt)} (${ago})</i>`;
}

const upcoming = (deadlines: SnapshotDeadline[], now: string) =>
  deadlines.filter((d) => Date.parse(d.dueAt) >= Date.parse(now)).sort((a, b) => a.dueAt.localeCompare(b.dueAt));

function deadlineLine(d: SnapshotDeadline, now: string): string {
  const label = urgencyLabel(d.dueAt, now);
  const course = d.course ? ` · ${short(d.course, 40)}` : "";
  return `• <b>${short(d.title)}</b>${course}\n   ${formatWib(d.dueAt)}${label ? ` · ${label}` : ""}`;
}

function taskLine(t: SnapshotTask): string {
  const flag = t.priority === 1 ? "🔴 " : t.status === "doing" ? "▶️ " : "";
  const project = t.project ? ` · ${short(t.project, 40)}` : "";
  return `• ${flag}#${t.num} ${short(t.title)}${project}`;
}

function eventLine(e: SnapshotEvent): string {
  const time = e.allDay ? "Seharian" : `${formatClock(e.startAt)}–${formatClock(e.endAt)}`;
  const where = e.location ? ` · ${short(e.location, 40)}` : "";
  return `• ${time} ${short(e.title)}${where}`;
}

/** Task yang ditonjolkan: sedang dikerjakan, prioritas tinggi, atau due ≤ hari ini (WIB). */
export function priorityOf(tasks: SnapshotTask[], now: string): SnapshotTask[] {
  const score = (t: SnapshotTask) =>
    (t.status === "doing" ? 0 : 3) + (t.priority - 1) + (t.dueAt && daysUntil(t.dueAt, now) <= 0 ? -2 : 0);
  return tasks
    .filter((t) => t.status === "doing" || t.priority === 1 || (t.dueAt !== null && daysUntil(t.dueAt, now) <= 0))
    .sort((a, b) => score(a) - score(b) || a.num - b.num);
}

/** Event yang beririsan dengan hari WIB `now`. */
export function eventsToday(agenda: SnapshotEvent[], now: string): SnapshotEvent[] {
  const start = wibDayNumber(now) * DAY_MS - WIB_OFFSET_MS;
  const end = start + DAY_MS;
  return agenda
    .filter((e) => Date.parse(e.startAt) < end && Date.parse(e.endAt) > start)
    .sort((a, b) => a.startAt.localeCompare(b.startAt));
}

export interface TodayInput {
  data: SnapshotPush;
  pushedAt: string | null;
  /** Judul /add yang belum diterapkan desktop. */
  pendingAdds: string[];
  now: string;
}

/** Balasan /today (dan dasar morning brief). */
export function formatToday({ data, pushedAt, pendingAdds, now }: TodayInput): string {
  const lines = [`☀️ <b>${formatDay(now)}</b>`];

  const events = eventsToday(data.agenda, now);
  lines.push("", "📅 <b>Agenda</b>", ...(events.length ? events.slice(0, 8).map(eventLine) : ["Kosong"]));
  if (events.length > 8) lines.push(`…dan ${events.length - 8} lagi`);
  if (events.length > 8) lines.push(`…dan ${events.length - 8} lagi`);

  const week = upcoming(data.deadlines, now).filter((d) => daysUntil(d.dueAt, now) <= 7);
  lines.push("", "⏰ <b>Deadline 7 hari</b>", ...(week.length ? week.slice(0, 5).map((d) => deadlineLine(d, now)) : ["Aman, tidak ada"]));
  if (week.length > 5) lines.push(`…dan ${week.length - 5} lagi (/deadline)`);

  const prio = priorityOf(data.tasks, now);
  if (prio.length) lines.push("", "✅ <b>Task prioritas</b>", ...prio.slice(0, 5).map(taskLine));
  if (pendingAdds.length) {
    lines.push("", "📥 <b>Inbox (belum sinkron)</b>", ...pendingAdds.slice(0, 5).map((t) => `• ${short(t)}`));
    if (pendingAdds.length > 5) lines.push(`…dan ${pendingAdds.length - 5} lagi`);
  }

  if (data.focusToday.minutes > 0) lines.push("", `🎯 Fokus hari ini: ${data.focusToday.minutes} menit`);
  lines.push("", formatLastUpdate(pushedAt, now));
  return lines.join("\n");
}

/** Balasan /deadline: semua deadline yang belum lewat (maks. 15). */
export function formatDeadlineList(deadlines: SnapshotDeadline[], pushedAt: string | null, now: string): string {
  const list = upcoming(deadlines, now);
  const lines = ["📌 <b>Deadline</b>", ""];
  if (!list.length) lines.push("Tidak ada deadline aktif. 🎉");
  else lines.push(...list.slice(0, 15).map((d) => deadlineLine(d, now)));
  if (list.length > 15) lines.push(`…dan ${list.length - 15} lagi`);
  lines.push("", formatLastUpdate(pushedAt, now));
  return lines.join("\n");
}
