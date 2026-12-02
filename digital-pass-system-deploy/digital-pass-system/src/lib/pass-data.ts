import QRCode from "qrcode";
import { createServiceClient } from "@/lib/supabase/server";
import { parseLinkToken } from "@/lib/links";
import { istDate, tokenForPass } from "@/lib/token";

export type PassView = {
  eventName: string;
  eventStatus: string;
  holderName: string;
  passId: string;
  date: string;
  totalMembers: number;
  status: "valid" | "upcoming" | "expired" | "cancelled";
  qrDataUrl: string;
  qrPng: Buffer;
};

/** Resolves a public link token to the pass for today (or the next/last event day). Server-only. */
export async function loadPassView(linkToken: string): Promise<PassView | null> {
  const owner = parseLinkToken(linkToken);
  if (!owner) return null;
  const db = createServiceClient();
  const col = owner.kind === "g" ? "group_id" : "participant_id";
  const { data: passes } = await db
    .from("daily_passes")
    .select("id, public_id, event_id, event_date, pass_status")
    .eq(col, owner.id)
    .order("event_date");
  if (!passes?.length) return null;

  const today = istDate();
  const pick = passes.find((p) => p.event_date === today) ?? passes.find((p) => p.event_date > today) ?? passes[passes.length - 1];
  const { data: ev } = await db.from("events").select("event_name, event_status").eq("id", pick.event_id).single();
  if (!ev) return null;

  let holderName = "";
  let totalMembers = 1;
  if (owner.kind === "g") {
    const { data: g } = await db.from("pass_groups").select("group_name, group_leader_id").eq("id", owner.id).single();
    const { data: members } = await db.from("participants").select("id, full_name").eq("group_id", owner.id);
    totalMembers = members?.length ?? 0;
    holderName = members?.find((m) => m.id === g?.group_leader_id)?.full_name ?? g?.group_name ?? "Group";
  } else {
    const { data: p } = await db.from("participants").select("full_name").eq("id", owner.id).single();
    holderName = p?.full_name ?? "";
  }

  const status =
    ev.event_status === "cancelled" || pick.pass_status === "cancelled" ? "cancelled"
    : pick.event_date > today ? "upcoming"
    : pick.event_date < today ? "expired"
    : "valid";

  // The QR carries only the opaque token — no names, numbers or other personal data.
  const token = tokenForPass(pick.id);
  const qrPng = await QRCode.toBuffer(token, { width: 480, margin: 1, errorCorrectionLevel: "M" });
  const qrDataUrl = await QRCode.toDataURL(token, { width: 480, margin: 1, errorCorrectionLevel: "M" });

  return { eventName: ev.event_name, eventStatus: ev.event_status, holderName, passId: pick.public_id, date: pick.event_date, totalMembers, status, qrDataUrl, qrPng };
}
