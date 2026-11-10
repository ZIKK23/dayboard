// Palet tone untuk ikon berwarna (bubble, aksen matkul/project). Kelas Tailwind ditulis lengkap
// supaya terdeteksi saat build. Logika pilih tone murni (dites).

export type Tone = "sky" | "violet" | "emerald" | "amber" | "rose" | "orange" | "indigo" | "teal";

export const TONES: Tone[] = ["sky", "violet", "emerald", "amber", "rose", "orange", "indigo", "teal"];

/** bubble = latar lembut + ikon; solid = warna penuh (bar/titik); text = teks berwarna. */
export const TONE_CLASS: Record<Tone, { bubble: string; solid: string; text: string; soft: string }> = {
  sky: { bubble: "bg-sky-100 text-sky-600", solid: "bg-sky-500", text: "text-sky-700", soft: "bg-sky-50" },
  violet: { bubble: "bg-violet-100 text-violet-600", solid: "bg-violet-500", text: "text-violet-700", soft: "bg-violet-50" },
  emerald: { bubble: "bg-emerald-100 text-emerald-600", solid: "bg-emerald-500", text: "text-emerald-700", soft: "bg-emerald-50" },
  amber: { bubble: "bg-amber-100 text-amber-600", solid: "bg-amber-400", text: "text-amber-700", soft: "bg-amber-50" },
  rose: { bubble: "bg-rose-100 text-rose-600", solid: "bg-rose-500", text: "text-rose-700", soft: "bg-rose-50" },
  orange: { bubble: "bg-orange-100 text-orange-600", solid: "bg-orange-500", text: "text-orange-700", soft: "bg-orange-50" },
  indigo: { bubble: "bg-indigo-100 text-indigo-600", solid: "bg-indigo-500", text: "text-indigo-700", soft: "bg-indigo-50" },
  teal: { bubble: "bg-teal-100 text-teal-600", solid: "bg-teal-500", text: "text-teal-700", soft: "bg-teal-50" },
};

/** Tone stabil dari sebuah kunci (kode matkul, id project): kunci sama → warna sama. */
export function toneFor(key: string | null | undefined): Tone {
  if (!key) return "sky";
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return TONES[h % TONES.length];
}
