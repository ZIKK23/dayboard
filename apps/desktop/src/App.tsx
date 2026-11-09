import { useEffect, useState, type ComponentType } from "react";
import { CalendarClock, ListTodo, Settings, Sun, Timer, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { getDb } from "@/lib/db";
import { runDailyBackup } from "@/lib/backup";
import { LastUpdated } from "@/components/LastUpdated";
import { NavProvider, type NavTarget, type PageId } from "@/components/Nav";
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
  today: { label: "Today", icon: Sun, component: TodayPage },
  timer: { label: "Timer", icon: Timer, component: TimerPage },
  deadlines: { label: "Deadlines", icon: CalendarClock, component: DeadlinesPage },
  tasks: { label: "Tasks", icon: ListTodo, component: TasksPage },
  settings: { label: "Settings", icon: Settings, component: SettingsPage },
} satisfies Record<PageId, { label: string; icon: LucideIcon; component: ComponentType }>;

// Tema ikut setting Windows (terang/gelap).
function useSystemTheme() {
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => document.documentElement.classList.toggle("dark", mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);
}

export default function App() {
  const [page, setPage] = useState<PageId>("today");
  const [target, setTarget] = useState<NavTarget>(null);
  const [dbError, setDbError] = useState<string | null>(null);
  useSystemTheme();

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

  const Current = PAGES[page].component;

  return (
    <TimerProvider>
      <SyncProvider>
        <div className="flex h-screen overflow-hidden">
          <aside className="flex w-52 shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground">
            <div className="flex h-14 items-center px-4 text-base font-semibold">Dayboard</div>
            <nav className="flex-1 space-y-1 px-2">
              {(Object.keys(PAGES) as PageId[]).map((id) => {
                const { label, icon: Icon } = PAGES[id];
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setPage(id);
                      setTarget(null);
                    }}
                    aria-current={page === id ? "page" : undefined}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors",
                      page === id
                        ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                        : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                    )}
                  >
                    <Icon className="size-4" />
                    {label}
                    {id === "timer" && <TimerNavBadge />}
                  </button>
                );
              })}
            </nav>
            <div className="border-t p-4">
              <p className="mb-1 text-xs font-medium">Update terakhir</p>
              <LastUpdated />
            </div>
          </aside>
          <main className="min-w-0 flex-1">
            {dbError ? (
              <div className="p-6 text-sm text-destructive">Database gagal dibuka: {dbError}</div>
            ) : (
              <NavProvider
                value={{
                  navigate: (p, t = null) => {
                    setPage(p);
                    setTarget(t);
                  },
                  target,
                }}
              >
                <Current />
              </NavProvider>
            )}
          </main>
        </div>
      </SyncProvider>
    </TimerProvider>
  );
}
