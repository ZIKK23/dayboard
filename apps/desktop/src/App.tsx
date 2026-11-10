import { useEffect, useRef, useState, type ComponentType } from "react";
import { CalendarClock, CloudSun, LayoutDashboard, ListTodo, Settings, Timer, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { getDb } from "@/lib/db";
import { runDailyBackup } from "@/lib/backup";
import { NavProvider, type NavTarget, type PageId } from "@/components/Nav";
import { SkyBackground, useSkyPeriod } from "@/components/SkyBackground";
import { SyncStatus } from "@/components/SyncStatus";
import { TodayPage } from "@/features/today/TodayPage";
import { TimerPage } from "@/features/timer/TimerPage";
import { TimerNavBadge } from "@/features/timer/TimerNavBadge";
import { TimerProvider } from "@/features/timer/TimerProvider";
import { SyncProvider } from "@/components/SyncProvider";
import { DeadlinesPage } from "@/features/deadlines/DeadlinesPage";
import { TasksPage } from "@/features/tasks/TasksPage";
import { SettingsPage } from "@/features/settings/SettingsPage";

// Navigasi berbasis state, tanpa router (D10).
const PAGES = {
  today: { label: "Today", icon: LayoutDashboard, component: TodayPage },
  timer: { label: "Timer", icon: Timer, component: TimerPage },
  deadlines: { label: "Deadlines", icon: CalendarClock, component: DeadlinesPage },
  tasks: { label: "Tasks", icon: ListTodo, component: TasksPage },
  settings: { label: "Settings", icon: Settings, component: SettingsPage },
} satisfies Record<PageId, { label: string; icon: LucideIcon; component: ComponentType }>;

const PILL_PAGES: PageId[] = ["today", "timer", "deadlines", "tasks"];

export default function App() {
  const [page, setPage] = useState<PageId>("today");
  const [target, setTarget] = useState<NavTarget>(null);
  const [dbError, setDbError] = useState<string | null>(null);
  const period = useSkyPeriod();

  // Buka DB sekali saat start supaya migration jalan sebelum halaman mana pun query.
  useEffect(() => {
    getDb().catch((e) => setDbError(String(e)));
  }, []);

  // Backup harian: dicek saat start lalu tiap 30 menit (untuk pergantian hari saat app terus terbuka).
  useEffect(() => {
    const tryBackup = () => void runDailyBackup().catch(() => {});
    tryBackup();
    const id = setInterval(tryBackup, 30 * 60_000);
    return () => clearInterval(id);
  }, []);

  // Ganti halaman → scroll konten balik ke atas (wadah scroll ada di <main>, bukan window).
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [page]);

  const go = (p: PageId, t: NavTarget = null) => {
    setPage(p);
    setTarget(t);
  };
  const Current = PAGES[page].component;

  return (
    <TimerProvider>
      <SyncProvider>
        <SkyBackground period={period} />
        <div className="flex h-screen flex-col overflow-hidden">
          <header className="relative z-20 flex shrink-0 items-center gap-3 px-4 py-4 sm:px-6">
            <button type="button" onClick={() => go("today")} className="flex items-center gap-2 rounded-full pr-2" aria-label="Dayboard, ke Today">
              <span className="grid size-11 place-items-center rounded-full bg-gradient-to-br from-sun to-amber-400 text-amber-950 shadow-md shadow-amber-300/40">
                <CloudSun className="size-6" />
              </span>
              <span className="hidden text-xl font-medium tracking-tight md:inline">Dayboard</span>
            </button>

            <nav aria-label="Navigasi utama" className="glass-strong mx-auto flex items-center gap-1 rounded-full p-1.5">
              {PILL_PAGES.map((id) => {
                const { label, icon: Icon } = PAGES[id];
                const active = page === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => go(id)}
                    aria-current={active ? "page" : undefined}
                    aria-label={label}
                    title={label}
                    className={cn(
                      "inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-sm font-medium transition-all duration-200 motion-reduce:transition-none lg:px-5",
                      active ? "bg-night text-night-foreground shadow-md" : "text-slate-700 hover:bg-white/80 hover:text-slate-900",
                    )}
                  >
                    <Icon className="size-[18px] shrink-0" />
                    <span className="hidden lg:inline">{label}</span>
                    {id === "timer" && <TimerNavBadge />}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-2">
              <SyncStatus />
              <button
                type="button"
                onClick={() => go("settings")}
                aria-label="Settings"
                aria-current={page === "settings" ? "page" : undefined}
                title="Settings"
                className={cn(
                  "inline-flex size-11 items-center justify-center rounded-full transition hover:-translate-y-0.5 motion-reduce:transition-none",
                  page === "settings" ? "bg-night text-night-foreground shadow-md" : "glass-strong text-slate-700",
                )}
              >
                <Settings className="size-5" />
              </button>
            </div>
          </header>

          <main ref={mainRef} className="min-h-0 flex-1 overflow-y-auto">
            {dbError ? (
              <div className="glass m-6 rounded-2xl p-6 text-sm text-destructive">Database gagal dibuka: {dbError}</div>
            ) : (
              <NavProvider value={{ navigate: go, target }}>
                <div key={page} className="animate-in fade-in duration-300 motion-reduce:animate-none">
                  <Current />
                </div>
              </NavProvider>
            )}
          </main>
        </div>
      </SyncProvider>
    </TimerProvider>
  );
}
