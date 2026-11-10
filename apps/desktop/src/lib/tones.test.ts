import { describe, expect, it } from "vitest";
import { TONES, toneFor } from "./tones";

describe("toneFor", () => {
  it("stabil dan selalu dari daftar tone", () => {
    expect(toneFor("BBK4AAB2-BS1SI-47-REG-02-EISD")).toBe(toneFor("BBK4AAB2-BS1SI-47-REG-02-EISD"));
    expect(TONES).toContain(toneFor("apa saja"));
  });
  it("kunci kosong → sky", () => {
    expect(toneFor(null)).toBe("sky");
    expect(toneFor("")).toBe("sky");
  });
  it("kunci berbeda menyebar ke beberapa tone", () => {
    const tones = new Set(["A", "B", "C", "D", "E", "F", "G", "H"].map(toneFor));
    expect(tones.size).toBeGreaterThan(3);
  });
});
