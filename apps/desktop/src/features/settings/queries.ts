// Query SQLite untuk halaman Settings. SQL polos + parameter binding.
import { execute, getSetting, select, setSetting, type CourseRow, type PinnedPathRow } from "@/lib/db";
import { normalizeSettings, type AppSettings, type PinnedInput } from "./settings";

const APP_SETTINGS_KEY = "app";

export async function loadSettings(): Promise<AppSettings> {
  return normalizeSettings(await getSetting<unknown>(APP_SETTINGS_KEY));
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await setSetting(APP_SETTINGS_KEY, normalizeSettings(settings));
}

export function listPinned(): Promise<PinnedPathRow[]> {
  return select<PinnedPathRow>("SELECT * FROM pinned_paths ORDER BY sort_order, id");
}

/** Item baru selalu di paling bawah. Satu statement supaya sort_order unik (D14). */
export async function addPinned({ label, kind, value }: PinnedInput): Promise<void> {
  await execute(
    "INSERT INTO pinned_paths (id, label, kind, value, sort_order) SELECT $1, $2, $3, $4, COALESCE(MAX(sort_order), 0) + 1 FROM pinned_paths",
    [crypto.randomUUID(), label.trim(), kind, value.trim()],
  );
}

export async function deletePinned(id: string): Promise<void> {
  await execute("DELETE FROM pinned_paths WHERE id = $1", [id]);
}

/** Terapkan hasil swapOrder() dalam satu statement. */
export async function applyPinnedOrder(
  [a, b]: [{ id: string; sort_order: number }, { id: string; sort_order: number }],
): Promise<void> {
  await execute(
    "UPDATE pinned_paths SET sort_order = CASE id WHEN $1 THEN $2 WHEN $3 THEN $4 END WHERE id IN ($1, $3)",
    [a.id, a.sort_order, b.id, b.sort_order],
  );
}

export function listCourses(): Promise<CourseRow[]> {
  return select<CourseRow>("SELECT * FROM courses ORDER BY code");
}

/** Nama kosong → NULL (tampilan kembali ke kode kelas). */
export async function setCourseName(code: string, name: string): Promise<void> {
  await execute("UPDATE courses SET name = $1 WHERE code = $2", [name.trim() || null, code]);
}
