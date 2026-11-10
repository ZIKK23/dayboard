// Karakter Kala: gambar pose per mood + gelembung penyemangat + dunia kecil (D21).
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { KALA_MOODS, type KalaMood } from "./mood";
import { useKala } from "./KalaProvider";

// Gambar asli (webp/png dari user) otomatis menggantikan placeholder svg dengan nama sama.
const FILES = import.meta.glob<string>("../../assets/kala/*.{webp,png,svg}", { eager: true, query: "?url", import: "default" });
const RANK = { webp: 0, png: 1, svg: 2 } as const;

function pickAssets(): Record<string, string> {
  const best: Record<string, { url: string; rank: number }> = {};
  for (const [path, url] of Object.entries(FILES)) {
    const m = /\/([\w-]+)\.(webp|png|svg)$/.exec(path);
    if (!m) continue;
    const rank = RANK[m[2] as keyof typeof RANK];
    const cur = best[m[1]!];
    if (!cur || rank < cur.rank) best[m[1]!] = { url, rank };
  }
  return Object.fromEntries(Object.entries(best).map(([k, v]) => [k, v.url]));
}

const ASSETS = pickAssets();
export const KALA_HEAD = ASSETS.head;

const MOOD_LABEL: Record<KalaMood, string> = {
  idle: "chilling",
  focus: "focusing",
  paused: "waiting",
  break: "on a break",
  done: "celebrating a finished session",
  goal: "hyped, daily goal reached",
  concern: "on alert, a deadline is close",
  sleep: "sleeping",
  error: "dizzy, sync failed",
};

const MOTION: Partial<Record<KalaMood, string>> = {
  idle: "kala-float",
  focus: "kala-float",
  sleep: "kala-breathe",
  done: "kala-bounce",
  goal: "kala-bounce",
};

/** Titik status di avatar nav. */
export const MOOD_DOT: Record<KalaMood, string> = {
  idle: "bg-sky-400",
  focus: "bg-sun",
  paused: "bg-slate-400",
  break: "bg-emerald-400",
  done: "bg-emerald-400",
  goal: "bg-emerald-500",
  concern: "bg-rose-500",
  sleep: "bg-indigo-300",
  error: "bg-amber-600",
};

const BUBBLE_MS = 6_000;
const SIZE = { md: "size-32", lg: "size-36 sm:size-44" } as const;

// Pastikan setiap mood punya gambar (placeholder svg ikut di repo).
if (import.meta.env.DEV) {
  for (const m of KALA_MOODS) if (!ASSETS[m]) console.warn(`aset Kala tidak ada: ${m}`);
}

const BUBBLE_POS = {
  top: "-top-2 left-1/2 -translate-x-1/2 -translate-y-full",
  right: "top-4 left-full ml-1",
} as const;

export function Kala({
  size = "lg",
  world = false,
  bubbleAt = "top",
  className,
}: {
  size?: keyof typeof SIZE;
  world?: boolean;
  /** "right" untuk hero (di atas ada top bar, gelembung bisa terpotong). */
  bubbleAt?: keyof typeof BUBBLE_POS;
  className?: string;
}) {
  const { mood, line, progress, world: w } = useKala();
  const [salt, setSalt] = useState(0);
  const [bubble, setBubble] = useState<string | null>(null);

  // Mood berganti → gelembung muncul sebentar.
  useEffect(() => {
    setBubble(line(salt));
    const id = setTimeout(() => setBubble(null), BUBBLE_MS);
    return () => clearTimeout(id);
    // Sengaja hanya mood/klik: `line` berubah tiap detik (now), gelembung tidak boleh ikut berkedip.
  }, [mood, salt]);

  return (
    <div className={cn("relative flex shrink-0 flex-col items-center", className)}>
      {world && <KalaWorld stars={w.stars} storm={w.storm} />}
      {bubble && (
        <p
          role="status"
          className={cn("glass-strong animate-in fade-in slide-in-from-bottom-1 absolute z-10 w-max max-w-56 rounded-2xl px-3 py-1.5 text-center text-sm duration-300 motion-reduce:animate-none", BUBBLE_POS[bubbleAt])}
        >
          {bubble}
        </p>
      )}
      <button
        type="button"
        onClick={() => setSalt((s) => s + 1)}
        aria-label={`Kala is ${MOOD_LABEL[mood]}. Click for a new message.`}
        title="Kala"
        className={cn("relative rounded-3xl transition active:scale-95 motion-reduce:transition-none", SIZE[size])}
      >
        {/* Animasi gerak di wrapper, fade di img: dua-duanya pakai `animation`, jadi dipisah. */}
        <span className={cn("block size-full", MOTION[mood])}>
          <img
            key={mood}
            src={ASSETS[mood] ?? ASSETS.idle}
            alt=""
            draggable={false}
            className="size-full object-contain drop-shadow-lg animate-in fade-in duration-300 motion-reduce:animate-none"
          />
        </span>
      </button>
      {progress !== null && (
        <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-white/60" aria-hidden>
          <div className="h-full rounded-full bg-sun transition-[width] duration-1000" style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      )}
    </div>
  );
}

// Posisi bintang tetap (bukan acak) supaya tidak loncat tiap render.
const STAR_POS = [
  [8, 14], [86, 8], [18, 46], [92, 40], [4, 72], [78, 70], [50, 2],
] as const;

/** Dunia kecil di belakang Kala: bintang = task selesai hari ini, awan gelap = deadline mendekat. */
function KalaWorld({ stars, storm }: { stars: number; storm: number }) {
  return (
    // Tidak keluar ke atas (inset-y-0): area di atas hero terpotong oleh <main> yang scroll.
    <div aria-hidden className="pointer-events-none absolute -inset-x-6 inset-y-0">
      {storm > 0 && (
        // Radial gradient yang memudar sendiri, bukan blur: blur ikut terpotong di tepi wadah scroll.
        <div
          className="absolute transition-all duration-1000"
          style={{
            opacity: 0.25 + storm * 0.5,
            width: `${45 + storm * 35}%`,
            height: "45%",
            top: "2%",
            right: `${-8 + storm * 16}%`,
            background: "radial-gradient(closest-side, rgb(71 85 105 / 0.55), rgb(71 85 105 / 0.2) 55%, transparent)",
          }}
        />
      )}
      {STAR_POS.slice(0, stars).map(([x, y], i) => (
        <svg key={i} viewBox="0 0 20 20" className="kala-twinkle absolute size-4 text-sun drop-shadow" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * 0.4}s` }}>
          <path d="M10 0 L12.5 7.5 L20 10 L12.5 12.5 L10 20 L7.5 12.5 L0 10 L7.5 7.5 Z" fill="currentColor" />
        </svg>
      ))}
    </div>
  );
}

/** Kepala Kala kecil di top bar + titik status mood. */
export function KalaAvatar() {
  const { mood } = useKala();
  return (
    <span className="relative grid size-11 place-items-center rounded-full bg-gradient-to-br from-sun to-amber-400 shadow-md shadow-amber-300/40">
      <img src={KALA_HEAD} alt="" draggable={false} className="size-9 object-contain" />
      <span aria-hidden className={cn("absolute right-0 bottom-0 size-3 rounded-full ring-2 ring-white", MOOD_DOT[mood])} />
    </span>
  );
}
