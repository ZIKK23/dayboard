import { createContext, useContext } from "react";

// Navigasi berbasis state (D10): halaman bisa pindah ke halaman lain lewat useNavigate().
export type PageId = "today" | "timer" | "calendar" | "deadlines" | "tasks" | "stats" | "settings";

/** Item yang perlu disorot di halaman tujuan, mis. task tertentu di halaman Tasks. */
export type NavTarget = { taskId?: string } | null;

type NavApi = { navigate: (page: PageId, target?: NavTarget) => void; target: NavTarget };

const NavContext = createContext<NavApi>({ navigate: () => {}, target: null });

export const NavProvider = NavContext.Provider;
export const useNavigate = () => useContext(NavContext).navigate;
export const useNavTarget = () => useContext(NavContext).target;
