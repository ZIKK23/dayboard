// Parser iCal LMS Moodle (port reminder.py). Logika murni, tanpa I/O.
import ICAL from "ical.js";
import type { LmsItem } from "./lmsSync";

const WIB_OFFSET = "+07:00";

/** Hapus suffix " is due" dari SUMMARY Moodle. */
export function stripDue(summary: string): string {
  return summary.replace(/\s+is due\s*$/i, "").trim();
}

/**
 * Port to_utc dari reminder.py:
 * - event seharian (DATE) dianggap tengah malam WIB,
 * - datetime tanpa zona (floating) dianggap UTC,
 * - sisanya dikonversi apa adanya.
 */
export function icalTimeToIso(t: ICAL.Time): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  if (t.isDate) return new Date(`${t.year}-${pad(t.month)}-${pad(t.day)}T00:00:00${WIB_OFFSET}`).toISOString();
  if (t.zone === ICAL.Timezone.localTimezone || !t.zone) {
    return new Date(Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second)).toISOString();
  }
  return t.toJSDate().toISOString();
}

export function parseLmsIcal(text: string): LmsItem[] {
  const root = new ICAL.Component(ICAL.parse(text));
  const items: LmsItem[] = [];
  for (const v of root.getAllSubcomponents("vevent")) {
    const uid = v.getFirstPropertyValue("uid");
    const start = v.getFirstPropertyValue("dtstart");
    if (typeof uid !== "string" || !(start instanceof ICAL.Time)) continue;
    const category = v.getFirstProperty("categories")?.getValues()[0];
    const lastModified = v.getFirstPropertyValue("last-modified");
    const description = v.getFirstPropertyValue("description");
    items.push({
      sourceUid: uid,
      courseCode: typeof category === "string" && category.trim() ? category.trim() : null,
      courseName: null,
      moodleCourseId: null,
      title: stripDue(String(v.getFirstPropertyValue("summary") ?? "")),
      description: typeof description === "string" && description.trim() ? description.trim() : null,
      dueAt: icalTimeToIso(start),
      url: null,
      lastModified: lastModified instanceof ICAL.Time ? icalTimeToIso(lastModified) : null,
    });
  }
  return items;
}
