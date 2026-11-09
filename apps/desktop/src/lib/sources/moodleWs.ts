// Parser response Moodle Web Service (D2). Logika murni, tanpa I/O.
import type { LmsItem } from "./lmsSync";
import { stripDue } from "./lmsIcal";

export const LMS_BASE = "https://lms.telkomuniversity.ac.id";

/** Link ke deadline di LMS: URL activity dari WS, atau calendar day view (iCal tidak punya URL). */
export function deadlineLink(url: string | null, dueAt: string): string {
  return url ?? `${LMS_BASE}/calendar/view.php?view=day&time=${Math.floor(Date.parse(dueAt) / 1000)}`;
}

/** Field action event yang dipakai (lihat docs/spikes/moodle-ws.md). */
export interface WsActionEvent {
  id: number;
  name: string;
  activityname?: string;
  modulename?: string;
  instance?: number;
  timesort: number;
  url?: string;
  description?: string;
  course?: { id: number; fullname?: string; shortname?: string };
}

export interface WsActionEventsResponse {
  events: WsActionEvent[];
  firstid?: number;
  lastid?: number;
}

/** Ubah HTML deskripsi Moodle jadi teks polos singkat. */
export function htmlToText(html: string | undefined): string | null {
  if (!html) return null;
  const text = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text || null;
}

/** cmid dari URL activity (`/mod/assign/view.php?id=<cmid>`). */
export function cmidFromUrl(url: string | null | undefined): number | null {
  const m = url?.match(/[?&]id=(\d+)/);
  return m ? Number(m[1]) : null;
}

export function parseActionEvents(res: WsActionEventsResponse): LmsItem[] {
  return (res.events ?? []).map((e) => ({
    sourceUid: `ws:${e.id}`,
    courseCode: e.course?.shortname?.trim() || null,
    courseName: e.course?.fullname?.trim() || null,
    moodleCourseId: e.course?.id ?? null,
    title: (e.activityname?.trim() || stripDue(e.name)).trim(),
    description: htmlToText(e.description),
    dueAt: new Date(e.timesort * 1000).toISOString(),
    url: e.url || null,
    lastModified: null,
    modulename: e.modulename ?? null,
  }));
}

/** Peta cmid → assignid dari response mod_assign_get_assignments. */
export function assignIdsByCmid(res: { courses?: { assignments?: { id: number; cmid: number }[] }[] }): Map<number, number> {
  const map = new Map<number, number>();
  for (const c of res.courses ?? []) for (const a of c.assignments ?? []) map.set(a.cmid, a.id);
  return map;
}

/** true kalau mod_assign_get_submission_status menyatakan sudah dikumpulkan. */
export function isSubmitted(res: { lastattempt?: { submission?: { status?: string } } }): boolean {
  return res.lastattempt?.submission?.status === "submitted";
}

export function isInvalidToken(error: unknown): boolean {
  return /invalidtoken/i.test(String(error));
}
