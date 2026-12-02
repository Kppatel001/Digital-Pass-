import { createHash, createHmac } from "crypto";

/** Must match private.token_for() in the database: base64url(HMAC-SHA256(secret, pass_id)). */
export function tokenForPass(passId: string, secret = process.env.PASS_TOKEN_SECRET): string {
  if (!secret) throw new Error("PASS_TOKEN_SECRET is not configured");
  return createHmac("sha256", secret).update(passId).digest("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export type PassWindow = "upcoming" | "valid" | "expired";

/** Day-of-event check in Asia/Kolkata. Mirrors the checks inside verify_pass / confirm_entry. */
export function passWindow(eventDate: string, now: Date = new Date()): PassWindow {
  const today = istDate(now);
  if (eventDate > today) return "upcoming";
  if (eventDate < today) return "expired";
  return "valid";
}

export function istDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
}

export function eventDates(start: string, end: string): string[] {
  const out: string[] = [];
  const d = new Date(start + "T00:00:00Z");
  const last = new Date(end + "T00:00:00Z");
  while (d <= last) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}
