import { useEffect, useRef, useState } from "react";
import { CloudAlert, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSync } from "./SyncProvider";
import { LastUpdated } from "./LastUpdated";

/** Tombol sync bulat di top bar + popover kecil "update terakhir" per sumber. */
export function SyncStatus() {
  const { running, lms, calendar, bot, refresh } = useSync();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const botFailed = bot && !bot.ok && !bot.skipped;
  const failed = (lms && !lms.ok) || (calendar && !calendar.ok) || botFailed;

  // Tutup popover saat klik di luar.
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Status sinkronisasi"
        aria-expanded={open}
        title="Status sinkronisasi"
        className="glass-strong relative inline-flex size-11 items-center justify-center rounded-full transition hover:-translate-y-0.5 motion-reduce:transition-none"
      >
        {failed ? <CloudAlert className="size-5 text-amber-600" /> : <RefreshCw className={cn("size-5 text-sky-700", running && "animate-spin")} />}
        {failed && <span aria-hidden className="absolute right-2.5 top-2.5 size-2 rounded-full bg-amber-500" />}
      </button>
      {open && (
        <div className="glass-strong rise absolute right-0 top-13 z-30 w-64 rounded-2xl p-4">
          <p className="mb-2 text-sm font-medium">Update terakhir</p>
          <LastUpdated />
          {failed && (
            <div className="mt-2 space-y-0.5 text-xs text-amber-700">
              {lms && !lms.ok && <p>LMS gagal: {lms.error}</p>}
              {calendar && !calendar.ok && <p>Kalender gagal: {calendar.error}</p>}
              {botFailed && <p>Sync bot gagal: {bot.error}</p>}
              <p className="text-muted-foreground">Menampilkan data terakhir.</p>
            </div>
          )}
          <button
            type="button"
            onClick={refresh}
            disabled={running}
            className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-sky-700 disabled:opacity-60"
          >
            <RefreshCw className={cn("size-4", running && "animate-spin")} /> {running ? "Mengambil…" : "Refresh sekarang"}
          </button>
        </div>
      )}
    </div>
  );
}
