import { createContext, useContext } from "react";

// Navigasi berbasis state (D10): halaman bisa pindah ke halaman lain lewat useNavigate().
export type PageId = "today" | "timer" | "deadlines" | "tasks" | "settings";

const NavContext = createContext<(page: PageId) => void>(() => {});

export const NavProvider = NavContext.Provider;
export const useNavigate = () => useContext(NavContext);
