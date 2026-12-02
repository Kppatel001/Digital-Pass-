import { createHmac, timingSafeEqual } from "crypto";

export type PassOwner = { kind: "p" | "g"; id: string };

function sig(kind: string, id: string, secret = process.env.PASS_TOKEN_SECRET) {
  if (!secret) throw new Error("PASS_TOKEN_SECRET is not configured");
  return createHmac("sha256", secret).update(`link:${kind}:${id}`).digest("base64url");
}

/** Shareable pass link token: "<kind><uuid>.<signature>". Unforgeable without the server secret; holds no personal data. */
export function makeLinkToken(owner: PassOwner, secret?: string): string {
  return `${owner.kind}${owner.id}.${sig(owner.kind, owner.id, secret)}`;
}

export function parseLinkToken(token: string, secret?: string): PassOwner | null {
  const m = /^([pg])([0-9a-f-]{36})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!m) return null;
  const expected = Buffer.from(sig(m[1], m[2], secret));
  const given = Buffer.from(m[3]);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return { kind: m[1] as "p" | "g", id: m[2] };
}

export function passUrl(token: string, base = process.env.NEXT_PUBLIC_APP_URL ?? "") {
  return `${base}/p/${token}`;
}

export function whatsappUrl(opts: { eventName: string; name: string; date: string; link: string }) {
  const text = `Your pass for ${opts.eventName}\nName: ${opts.name}\nDate: ${opts.date}\nOpen your pass: ${opts.link}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
