import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { runLmsFetch, type LmsFetchResult } from "@/lib/sources/lmsFetch";
import { runCalendarFetch, type CalendarFetchResult } from "@/lib/sources/gcalFetch";
import { runBotSync, type BotSyncResult } from "@/lib/sources/botSync";
import { loadSettings } from "@/features/settings/queries";

interface SyncApi {
  running: boolean;
  lms: LmsFetchResult | null;
  calendar: CalendarFetchResult | null;
  bot: BotSyncResult | null;
  /** Naik setiap putaran fetch selesai; dipakai komponen lain untuk memuat ulang data. */
  version: number;
  refresh: () => void;
}

const SyncContext = createContext<SyncApi | null>(null);

export function useSync(): SyncApi {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error("useSync harus dipakai di dalam SyncProvider");
  return ctx;
}

const CHECK_MS = 30_000;
/** Jeda antar pengecekan yang jauh lebih besar dari CHECK_MS = laptop baru bangun dari sleep. */
const WAKE_GAP_MS = 2 * 60_000;
/** Sync bot minimal tiap 15 menit (section 7.2), terpisah dari interval fetch LMS. */
const BOT_SYNC_MS = 15 * 60_000;

// Jadwal fetch LMS + kalender (lalu sync bot supaya snapshot memakai data terbaru): saat startup, saat bangun dari sleep, tiap N menit (Settings), dan tombol refresh.
export function SyncProvider({ children }: { children: ReactNode }) {
  const [running, setRunning] = useState(false);
  const [lms, setLms] = useState<LmsFetchResult | null>(null);
  const [calendar, setCalendar] = useState<CalendarFetchResult | null>(null);
  const [bot, setBot] = useState<BotSyncResult | null>(null);
  const [version, setVersion] = useState(0);
  const lastRunAt = useRef(0);
  const lastBotAt = useRef(0);

  const syncBot = useCallback(async () => {
    lastBotAt.current = Date.now();
    const b = await runBotSync();
    setBot(b);
    // Command dari Telegram masuk ke tasks → muat ulang tampilan.
    if (b.applied > 0) setVersion((v) => v + 1);
  }, []);
  const started = useRef(false);

  const refresh = useCallback(() => {
    lastRunAt.current = Date.now();
    setRunning(true);
    void Promise.all([runLmsFetch(), runCalendarFetch()]).then(async ([l, c]) => {
      setLms(l);
      setCalendar(c);
      await syncBot();
      setRunning(false);
      setVersion((v) => v + 1);
    });
  }, [syncBot]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    refresh();
  }, [refresh]);

  useEffect(() => {
    let lastCheck = Date.now();
    const id = setInterval(async () => {
      const now = Date.now();
      const woke = now - lastCheck > WAKE_GAP_MS;
      lastCheck = now;
      const { fetchIntervalMinutes } = await loadSettings().catch(() => ({ fetchIntervalMinutes: 60 }));
      if (woke || now - lastRunAt.current >= fetchIntervalMinutes * 60_000) refresh();
      else if (now - lastBotAt.current >= BOT_SYNC_MS) void syncBot();
    }, CHECK_MS);
    return () => clearInterval(id);
  }, [refresh, syncBot]);

  return <SyncContext.Provider value={{ running, lms, calendar, bot, version, refresh }}>{children}</SyncContext.Provider>;
}
