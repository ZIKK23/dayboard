import { useEffect, useState, type CSSProperties } from "react";
import { nowIso, skyPeriod, type SkyPeriod } from "@/lib/time";
import type { WeatherCondition } from "@/lib/sources/weather";

/** Periode langit saat ini; dicek ulang tiap 5 menit. */
export function useSkyPeriod(): SkyPeriod {
  const [period, setPeriod] = useState<SkyPeriod>(() => skyPeriod(nowIso()));
  useEffect(() => {
    const id = setInterval(() => setPeriod(skyPeriod(nowIso())), 5 * 60_000);
    return () => clearInterval(id);
  }, []);
  return period;
}

const DROPS: Partial<Record<WeatherCondition, number>> = { drizzle: 35, rain: 80, storm: 120 };

/** Posisi/kecepatan tetes deterministik dari indeks (tanpa Math.random supaya tidak lompat tiap render). */
function dropStyle(i: number, condition: WeatherCondition): CSSProperties {
  const fast = condition === "storm" ? 0.55 : condition === "rain" ? 0.75 : 1.1;
  return {
    "--x": `${(i * 37.7) % 100}%`,
    "--s": `${(fast + ((i * 13) % 10) / 25).toFixed(2)}s`,
    "--d": `-${(((i * 53) % 100) / 40).toFixed(2)}s`,
    "--h": `${condition === "drizzle" ? 28 + ((i * 7) % 16) : 60 + ((i * 11) % 40)}px`,
    "--o": `${(0.35 + ((i * 17) % 10) / 25).toFixed(2)}`,
  } as CSSProperties;
}

/** Jendela basah: titik air diam + tetes besar yang mengalir. Jumlah per intensitas hujan. */
const PANE: Partial<Record<WeatherCondition, { beads: number; runners: number }>> = {
  drizzle: { beads: 28, runners: 3 },
  rain: { beads: 48, runners: 6 },
  storm: { beads: 70, runners: 10 },
};

function beadStyle(i: number): CSSProperties {
  const size = 4 + ((i * 7) % 11);
  return {
    left: `${(i * 61.3) % 100}%`,
    top: `${(i * 29.7 + 7) % 100}%`,
    width: `${size}px`,
    height: `${Math.round(size * 1.15)}px`,
  } as CSSProperties;
}

function runnerStyle(i: number): CSSProperties {
  const size = 9 + ((i * 5) % 6);
  return {
    left: `${(i * 23.9 + 5) % 96}%`,
    top: `${(i * 17) % 45}%`,
    width: `${size}px`,
    height: `${Math.round(size * 1.25)}px`,
    "--run-s": `${7 + ((i * 3) % 6)}s`,
    "--run-d": `-${((i * 2.7) % 9).toFixed(1)}s`,
  } as CSSProperties;
}

/** Lapisan kaca basah di latar (D28). */
function WetPane({ condition }: { condition: WeatherCondition }) {
  const pane = PANE[condition];
  if (!pane) return null;
  return (
    <div key={`pane-${condition}`} className="wx-layer">
      {Array.from({ length: pane.beads }, (_, i) => (
        <span key={i} className="pane-bead" style={beadStyle(i)} />
      ))}
      {Array.from({ length: pane.runners }, (_, i) => (
        <span key={`r${i}`} className="pane-runner" style={runnerStyle(i)} />
      ))}
    </div>
  );
}

/**
 * Latar gradien langit per waktu + awan buram + efek cuaca (D27). Murni dekoratif:
 * semua lapisan pointer-events-none dan berada di belakang konten.
 */
export function SkyBackground({ period, condition }: { period: SkyPeriod; condition: WeatherCondition | null }) {
  const drops = condition ? (DROPS[condition] ?? 0) : 0;
  const sunny = (condition === "clear" && period !== "night") || condition === "hot";
  return (
    <div aria-hidden className={`sky sky-${period} pointer-events-none fixed inset-0 -z-10 overflow-hidden`}>
      {condition && <div key={`tint-${condition}`} className={`wx-layer wx-tint-${condition}`} />}

      {sunny && (
        <div key={`sun-${condition}`} className={`wx-layer ${condition === "hot" ? "wx-hot" : ""}`}>
          {condition === "hot" && <div className="wx-rays" />}
          <div className="wx-sun" />
          {condition === "hot" && <div className="wx-haze" />}
        </div>
      )}

      <div className={`clouds wx-layer ${condition ? `clouds-${condition}` : ""}`}>
        <div className="cloud left-[-8%] top-[8%] h-56 w-[38rem]" />
        <div className="cloud right-[-10%] top-[38%] h-64 w-[44rem] [animation-delay:-20s]" />
        <div className="cloud bottom-[-6%] left-[20%] h-48 w-[36rem] [animation-delay:-40s]" />
        {(condition === "cloudy" || condition === "rain" || condition === "storm" || condition === "drizzle") && (
          <>
            <div className="cloud cloud-extra left-[30%] top-[-6%] h-60 w-[46rem] [animation-delay:-10s]" />
            <div className="cloud cloud-extra right-[5%] top-[12%] h-52 w-[34rem] [animation-delay:-30s]" />
          </>
        )}
      </div>

      {condition === "fog" && (
        <div key="fog" className="wx-layer">
          <div className="wx-fog top-[20%]" />
          <div className="wx-fog top-[55%] [animation-delay:-25s]" />
        </div>
      )}

      {drops > 0 && (
        <div key={`rain-${condition}`} className="wx-layer wx-rain">
          {Array.from({ length: drops }, (_, i) => (
            <span key={i} className="raindrop" style={dropStyle(i, condition!)} />
          ))}
        </div>
      )}

      {condition && <WetPane condition={condition} />}

      {condition === "storm" && <div className="wx-flash" />}
    </div>
  );
}
