import { describe, expect, it } from "vitest";
import { daysUntil, deadlineUrgency, urgencyLabel } from "./deadlines";

// Sekarang: Senin 9 Nov 2026 10:00 WIB (03:00Z).
const NOW = "2026-11-09T03:00:00.000Z";

describe("deadlineUrgency (batas hari WIB)", () => {
  it("due sudah lewat → overdue", () => {
    expect(deadlineUrgency("2026-11-09T02:59:59.000Z", NOW)).toBe("overdue");
  });

  it("23:59 WIB hari yang sama → today", () => {
    expect(deadlineUrgency("2026-11-09T16:59:00.000Z", NOW)).toBe("today");
  });

  it("00:00 WIB besok (17:00Z hari ini) → tomorrow, padahal masih tanggal UTC yang sama", () => {
    expect(deadlineUrgency("2026-11-09T17:00:00.000Z", NOW)).toBe("tomorrow");
    expect(daysUntil("2026-11-09T17:00:00.000Z", NOW)).toBe(1);
  });

  it("23:59 WIB besok → tomorrow", () => {
    expect(deadlineUrgency("2026-11-10T16:59:00.000Z", NOW)).toBe("tomorrow");
  });

  it("H-2 dan H-3 → soon, H-4..H-7 → week, lebih jauh → later", () => {
    expect(deadlineUrgency("2026-11-11T16:59:00.000Z", NOW)).toBe("soon");
    expect(deadlineUrgency("2026-11-12T16:59:00.000Z", NOW)).toBe("soon");
    expect(deadlineUrgency("2026-11-13T16:59:00.000Z", NOW)).toBe("week");
    expect(deadlineUrgency("2026-11-16T16:59:00.000Z", NOW)).toBe("week");
    expect(deadlineUrgency("2026-11-17T16:59:00.000Z", NOW)).toBe("later");
  });

  it("menjelang tengah malam WIB: 23:30 WIB now, due 00:30 WIB → tomorrow", () => {
    const lateNight = "2026-11-09T16:30:00.000Z"; // 23:30 WIB
    expect(deadlineUrgency("2026-11-09T17:30:00.000Z", lateNight)).toBe("tomorrow");
  });
});

describe("urgencyLabel", () => {
  it("label sesuai kategori", () => {
    expect(urgencyLabel("2026-11-09T01:00:00.000Z", NOW)).toBe("Overdue");
    expect(urgencyLabel("2026-11-09T16:59:00.000Z", NOW)).toBe("Today");
    expect(urgencyLabel("2026-11-10T16:59:00.000Z", NOW)).toBe("Tomorrow");
    expect(urgencyLabel("2026-11-12T16:59:00.000Z", NOW)).toBe("In 3 days");
    expect(urgencyLabel("2026-11-15T16:59:00.000Z", NOW)).toBe("This week");
    expect(urgencyLabel("2026-12-01T16:59:00.000Z", NOW)).toBeNull();
  });
});
