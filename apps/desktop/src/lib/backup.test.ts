import { describe, expect, it } from "vitest";
import { backupFileName, backupPath, shouldBackup } from "./backup";

// Selasa 10 Nov 2026 00:30 WIB (masih 9 Nov di UTC)
const NOW = "2026-11-09T17:30:00.000Z";

describe("backup", () => {
  it("nama file pakai tanggal WIB", () => {
    expect(backupFileName(NOW)).toBe("dayboard-2026-11-10.db");
  });
  it("path: slash di ujung folder dibuang", () => {
    expect(backupPath("D:\\OneDrive\\Backup\\", NOW)).toBe("D:\\OneDrive\\Backup\\dayboard-2026-11-10.db");
  });
  it("perlu backup kalau belum pernah atau tanggal WIB berganti", () => {
    expect(shouldBackup(undefined, NOW)).toBe(true);
    expect(shouldBackup({ lastDate: "2026-11-09", lastAt: null, error: null }, NOW)).toBe(true);
    expect(shouldBackup({ lastDate: "2026-11-10", lastAt: null, error: null }, NOW)).toBe(false);
  });
});
