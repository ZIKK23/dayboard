import { useEffect, useState } from "react";
import { lastSuccessfulFetch, type FetchSource } from "@/lib/db";
import { formatRelative, nowIso } from "@/lib/time";

const SOURCES: { source: FetchSource; label: string }[] = [
  { source: "lms_ical", label: "LMS" },
  { source: "gcal_ical", label: "Kalender" },
];

// Label "update terakhir" per sumber, dibaca dari fetch_log. Refresh tiap menit.
export function LastUpdated() {
  const [rows, setRows] = useState<{ label: string; at?: string }[]>([]);
  const [now, setNow] = useState(nowIso());

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const result = await Promise.all(
          SOURCES.map(async ({ source, label }) => ({ label, at: await lastSuccessfulFetch(source) })),
        );
        if (alive) {
          setRows(result);
          setNow(nowIso());
        }
      } catch {
        // DB belum siap: biarkan kosong, dicoba lagi di interval berikutnya
      }
    }
    void load();
    const id = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  return (
    <dl className="space-y-0.5 text-xs text-muted-foreground">
      {rows.map(({ label, at }) => (
        <div key={label} className="flex justify-between gap-2">
          <dt>{label}</dt>
          <dd className="truncate">{at ? formatRelative(at, now) : "belum pernah"}</dd>
        </div>
      ))}
    </dl>
  );
}
