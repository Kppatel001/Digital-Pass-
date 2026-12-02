import { describe, expect, it } from "vitest";
import { makeLinkToken, parseLinkToken, whatsappUrl } from "./links";

const id = "22222222-2222-2222-2222-222222222222";

describe("secure pass links", () => {
  it("round-trips a valid token", () => {
    const t = makeLinkToken({ kind: "g", id }, "secret");
    expect(parseLinkToken(t, "secret")).toEqual({ kind: "g", id });
  });
  it("rejects tampered, wrong-secret and malformed tokens", () => {
    const t = makeLinkToken({ kind: "p", id }, "secret");
    expect(parseLinkToken(t, "other")).toBeNull();
    expect(parseLinkToken(t.replace(/^p/, "g"), "secret")).toBeNull();
    expect(parseLinkToken(`p${id}.bad`, "secret")).toBeNull();
    expect(parseLinkToken("garbage", "secret")).toBeNull();
  });
  it("builds a WhatsApp share link with event, name, date and link", () => {
    const u = decodeURIComponent(whatsappUrl({ eventName: "Navratri", name: "Rahul Patel", date: "2026-12-25", link: "https://x/p/t" }));
    expect(u).toContain("Navratri");
    expect(u).toContain("Rahul Patel");
    expect(u).toContain("2026-12-25");
    expect(u).toContain("https://x/p/t");
  });
});
