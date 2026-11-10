import type { ReactNode } from "react";

/** Cincin progres SVG (0–1). Bagian terisi kuning matahari, sisanya garis putus-putus seperti referensi. */
export function ProgressRing({
  value,
  size = 180,
  stroke = 14,
  label,
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  label: string;
  children?: ReactNode;
}) {
  const v = Math.min(1, Math.max(0, value));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(v * 100)}
      >
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(14 165 233 / 0.25)" strokeWidth={3} strokeDasharray="2 7" />
        {/* Tanpa isi saat 0, supaya ujung bulat (linecap) tidak tampil sebagai titik. */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          opacity={v > 0 ? 1 : 0}
          stroke="url(#ring-sun)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * v} ${c}`}
          className="transition-[stroke-dasharray] duration-700 ease-out motion-reduce:transition-none"
        />
        <defs>
          <linearGradient id="ring-sun" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fde68a" />
            <stop offset="100%" stopColor="#f59e0b" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}
