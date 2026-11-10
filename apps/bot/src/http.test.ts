import { describe, expect, it } from "vitest";
import { isAuthorized, readJson } from "./http";

const req = (auth?: string, body?: string) =>
  new Request("https://x.test/inbox", { method: "POST", headers: auth ? { authorization: auth } : {}, body });

describe("isAuthorized", () => {
  it("token cocok", async () => {
    expect(await isAuthorized(req("Bearer tok-123"), "tok-123")).toBe(true);
  });
  it("token salah, tanpa header, skema lain, atau secret belum dipasang", async () => {
    expect(await isAuthorized(req("Bearer tok-124"), "tok-123")).toBe(false);
    expect(await isAuthorized(req(), "tok-123")).toBe(false);
    expect(await isAuthorized(req("Basic tok-123"), "tok-123")).toBe(false);
    expect(await isAuthorized(req("Bearer "), "")).toBe(false);
    expect(await isAuthorized(req("Bearer x"), undefined)).toBe(false);
  });
});

describe("readJson", () => {
  it("JSON valid / rusak / kebesaran", async () => {
    expect(await readJson(req(undefined, '{"a":1}'))).toEqual({ a: 1 });
    expect(await readJson(req(undefined, "{rusak"))).toBeUndefined();
    expect(await readJson(req(undefined, '"' + "x".repeat(100) + '"'), 50)).toBeUndefined();
    // dihitung byte, bukan karakter: 40 "é" = 80 byte
    expect(await readJson(req(undefined, '"' + "é".repeat(40) + '"'), 60)).toBeUndefined();
  });
});
