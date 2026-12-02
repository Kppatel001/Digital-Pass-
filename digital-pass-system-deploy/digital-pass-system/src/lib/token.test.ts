import { describe, expect, it } from "vitest";
import { eventDates, hashToken, istDate, passWindow, tokenForPass } from "./token";

describe("QR tokens", () => {
  const id = "11111111-1111-1111-1111-111111111111";
  it("is deterministic per pass and secret, and unpredictable across secrets", () => {
    expect(tokenForPass(id, "s1")).toBe(tokenForPass(id, "s1"));
    expect(tokenForPass(id, "s1")).not.toBe(tokenForPass(id, "s2"));
  });
  it("contains no personal data and stores only a hash", () => {
    const t = tokenForPass(id, "secret");
    expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hashToken(t)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(t)).not.toBe(t);
  });
});

describe("daily activation (Asia/Kolkata)", () => {
  it("rolls over at IST midnight, not UTC midnight", () => {
    // 2026-12-24T18:29:59Z is 23:59:59 IST on the 24th; one second later it is the 25th.
    expect(istDate(new Date("2026-12-24T18:29:59Z"))).toBe("2026-12-24");
    expect(istDate(new Date("2026-12-24T18:30:00Z"))).toBe("2026-12-25");
  });
  it("classifies passes as upcoming, valid or expired", () => {
    const now = new Date("2026-12-25T06:00:00Z");
    expect(passWindow("2026-12-26", now)).toBe("upcoming");
    expect(passWindow("2026-12-25", now)).toBe("valid");
    expect(passWindow("2026-12-24", now)).toBe("expired");
  });
  it("lists every day of a multi-day event", () => {
    expect(eventDates("2026-12-25", "2026-12-27")).toEqual(["2026-12-25", "2026-12-26", "2026-12-27"]);
    expect(eventDates("2026-12-25", "2026-12-25")).toEqual(["2026-12-25"]);
  });
});
