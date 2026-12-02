"use server";

import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/ratelimit";

export type Member = { id: string; name: string; entered: boolean };
export type ScanResult = {
  result: "valid" | "upcoming" | "expired" | "cancelled" | "invalid" | "rate_limited" | "error";
  pass_id?: string;
  public_id?: string;
  event_id?: string;
  event_name?: string;
  event_date?: string;
  leader?: string;
  members?: Member[];
};
export type ConfirmResult = {
  result: "confirmed" | "upcoming" | "expired" | "cancelled" | "invalid" | "forbidden" | "invalid_members" | "error";
  checked_in_now?: number;
  already_entered?: number;
  status?: ScanResult;
};

const codeSchema = z.string().trim().min(4).max(200);

/** Backend verification: the browser never decides whether a pass is valid. */
export async function verifyPassAction(code: string, eventId: string): Promise<ScanResult> {
  const profile = await requireRole("volunteer", "organizer");
  if (!rateLimit(`scan:${profile.id}`, 120, 60_000)) return { result: "rate_limited" };
  const parsed = codeSchema.safeParse(code);
  if (!parsed.success) return { result: "invalid" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("verify_pass", { p_code: parsed.data });
  if (error || !data) return { result: "error" };
  const res = data as ScanResult;
  // A pass for a different event than the one selected is treated as invalid for this scan session.
  if (res.event_id && res.event_id !== eventId) return { result: "invalid" };
  return res;
}

export async function confirmEntryAction(passId: string, memberIds: string[]): Promise<ConfirmResult> {
  await requireRole("volunteer", "organizer");
  const ids = z.array(z.string().uuid()).min(1).max(100).safeParse(memberIds);
  if (!z.string().uuid().safeParse(passId).success || !ids.success) return { result: "invalid" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("confirm_entry", { p_pass_id: passId, p_member_ids: ids.data });
  if (error || !data) return { result: "error" };
  return data as ConfirmResult;
}
