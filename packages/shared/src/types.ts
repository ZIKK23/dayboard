// Kontrak sync desktop ⇄ bot (D6, PROJECT_PLAN.md section 7.2). Desktop satu-satunya penulis data asli;
// bot cuma menyimpan snapshot ringkas + inbox command. Validator di sini dipakai di dua sisi supaya
// bentuk data yang lewat jaringan selalu dicek, bukan sekadar di-cast.
//
// Yang TIDAK PERNAH masuk snapshot: path lokal, secret/URL, deskripsi tugas LMS, catatan task,
// riwayat sesi fokus detail.

export const SNAPSHOT_KINDS = ["deadlines", "tasks", "agenda", "focus_today"] as const;
export type SnapshotKind = (typeof SNAPSHOT_KINDS)[number];

/** Deadline LMS yang belum selesai dan belum lewat. */
export interface SnapshotDeadline {
  uid: string; // source_uid (UID iCal / "ws:<id>"): kunci reminder & diff
  title: string;
  course: string | null; // nama alias matkul, fallback kode
  dueAt: string; // ISO UTC
}

/** Task yang belum selesai. */
export interface SnapshotTask {
  num: number;
  title: string;
  project: string | null;
  priority: 1 | 2 | 3;
  status: "inbox" | "todo" | "doing";
  dueAt: string | null;
}

/** Event kalender yang sudah di-expand, 7 hari ke depan. */
export interface SnapshotEvent {
  title: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  location: string | null;
}

export interface FocusToday {
  minutes: number;
}

/** Body `PUT /snapshot`. Tiap kind diganti utuh oleh Worker. */
export interface SnapshotPush {
  generatedAt: string;
  deadlines: SnapshotDeadline[];
  tasks: SnapshotTask[];
  agenda: SnapshotEvent[];
  focusToday: FocusToday;
}

export type InboxCommand =
  | { id: string; createdAt: string; type: "add"; payload: { title: string } }
  | { id: string; createdAt: string; type: "done"; payload: { num: number } };

/** Respons `GET /inbox`. */
export interface InboxResponse {
  commands: InboxCommand[];
}

/** Body `POST /inbox/ack`. */
export interface InboxAck {
  ids: string[];
}

// ---- validator (murni) ----

export const MAX_ITEMS = 1000;
export const MAX_TEXT = 500;
export const MAX_ACK_IDS = 200;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= MAX_TEXT;
const isTextOrNull = (v: unknown): v is string | null => v === null || isText(v);
// ISO UTC ketat (wajib "Z"): string tanpa zona akan dibaca beda di Worker (UTC) dan desktop (WIB).
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const isIso = (v: unknown): v is string => typeof v === "string" && ISO_UTC.test(v) && !Number.isNaN(Date.parse(v));

/** Normalisasi teks sebelum dikirim: kosong → null, dipotong ke MAX_TEXT. */
export function clipText(v: string | null | undefined): string | null {
  const t = v?.trim();
  return t ? Array.from(t).slice(0, MAX_TEXT).join("") : null;
}
const isList = (v: unknown): v is unknown[] => Array.isArray(v) && v.length <= MAX_ITEMS;

function parseDeadline(v: unknown): SnapshotDeadline | null {
  if (!isObj(v) || !isText(v.uid) || !isText(v.title) || !isTextOrNull(v.course) || !isIso(v.dueAt)) return null;
  return { uid: v.uid, title: v.title, course: v.course, dueAt: v.dueAt };
}

function parseTask(v: unknown): SnapshotTask | null {
  if (!isObj(v) || !Number.isInteger(v.num) || (v.num as number) < 1 || !isText(v.title)) return null;
  if (!isTextOrNull(v.project) || ![1, 2, 3].includes(v.priority as number)) return null;
  if (!["inbox", "todo", "doing"].includes(v.status as string)) return null;
  if (v.dueAt !== null && !isIso(v.dueAt)) return null;
  return {
    num: v.num as number,
    title: v.title,
    project: v.project,
    priority: v.priority as 1 | 2 | 3,
    status: v.status as SnapshotTask["status"],
    dueAt: v.dueAt as string | null,
  };
}

function parseEvent(v: unknown): SnapshotEvent | null {
  if (!isObj(v) || !isText(v.title) || !isIso(v.startAt) || !isIso(v.endAt)) return null;
  if (typeof v.allDay !== "boolean" || !isTextOrNull(v.location)) return null;
  return { title: v.title, startAt: v.startAt, endAt: v.endAt, allDay: v.allDay, location: v.location };
}

function parseAll<T>(v: unknown, parse: (x: unknown) => T | null): T[] | null {
  if (!isList(v)) return null;
  const out: T[] = [];
  for (const x of v) {
    const p = parse(x);
    if (!p) return null;
    out.push(p);
  }
  return out;
}

/** Validasi body snapshot. Field asing dibuang; satu item rusak → seluruh snapshot ditolak. */
export function parseSnapshotPush(v: unknown): SnapshotPush | null {
  if (!isObj(v) || !isIso(v.generatedAt) || !isObj(v.focusToday)) return null;
  const minutes = v.focusToday.minutes;
  if (!Number.isInteger(minutes) || (minutes as number) < 0 || (minutes as number) > 24 * 60) return null;
  const deadlines = parseAll(v.deadlines, parseDeadline);
  const tasks = parseAll(v.tasks, parseTask);
  const agenda = parseAll(v.agenda, parseEvent);
  if (!deadlines || !tasks || !agenda) return null;
  return { generatedAt: v.generatedAt, deadlines, tasks, agenda, focusToday: { minutes: minutes as number } };
}

/** Validasi satu command inbox; null kalau bentuknya tidak dikenal (diabaikan, tidak di-ack). */
export function parseInboxCommand(v: unknown): InboxCommand | null {
  if (!isObj(v) || !isText(v.id) || !isIso(v.createdAt) || !isObj(v.payload)) return null;
  if (v.type === "add" && isText(v.payload.title)) {
    return { id: v.id, createdAt: v.createdAt, type: "add", payload: { title: v.payload.title } };
  }
  if (v.type === "done" && Number.isInteger(v.payload.num) && (v.payload.num as number) >= 1) {
    return { id: v.id, createdAt: v.createdAt, type: "done", payload: { num: v.payload.num as number } };
  }
  return null;
}

/** Validasi body ack: daftar id unik, tidak kosong, maksimal MAX_ACK_IDS. */
export function parseInboxAck(v: unknown): InboxAck | null {
  if (!isObj(v) || !Array.isArray(v.ids) || v.ids.length === 0 || v.ids.length > MAX_ACK_IDS) return null;
  if (!v.ids.every(isText)) return null;
  return { ids: [...new Set(v.ids as string[])] };
}
