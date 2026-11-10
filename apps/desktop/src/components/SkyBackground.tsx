import { useEffect, useState } from "react";
import { nowIso, skyPeriod, type SkyPeriod } from "@/lib/time";

/** Periode langit saat ini; dicek ulang tiap 5 menit. */
export function useSkyPeriod(): SkyPeriod {
  const [period, setPeriod] = useState<SkyPeriod>(() => skyPeriod(nowIso()));
  useEffect(() => {
    const id = setInterval(() => setPeriod(skyPeriod(nowIso())), 5 * 60_000);
    return () => clearInterval(id);
  }, []);
  return period;
}

/** Latar gradien langit per waktu + awan buram. Murni dekoratif. */
export function SkyBackground({ period }: { period: SkyPeriod }) {
  return (
    <div aria-hidden className={`sky sky-${period} pointer-events-none fixed inset-0 -z-10 overflow-hidden`}>
      <div className="cloud left-[-8%] top-[8%] h-56 w-[38rem]" />
      <div className="cloud right-[-10%] top-[38%] h-64 w-[44rem] [animation-delay:-20s]" />
      <div className="cloud bottom-[-6%] left-[20%] h-48 w-[36rem] [animation-delay:-40s]" />
    </div>
  );
}
