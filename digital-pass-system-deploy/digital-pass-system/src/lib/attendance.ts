import type { SupabaseClient } from "@supabase/supabase-js";

export type AttendanceRow = {
  member: string;
  group: string;
  date: string;
  status: "Entered" | "Not entered";
  checkedInAt: string | null;
};

export type AttendanceSummary = { registered: number; entered: number; remaining: number; percentage: number };

export function summarize(rows: Pick<AttendanceRow, "status">[]): AttendanceSummary {
  const registered = rows.length;
  const entered = rows.filter((r) => r.status === "Entered").length;
  return {
    registered,
    entered,
    remaining: registered - entered,
    percentage: registered === 0 ? 0 : Math.round((entered / registered) * 1000) / 10,
  };
}

/** Per-member, per-date attendance. Pass a user-scoped client so RLS enforces access. */
export async function loadAttendance(
  supabase: SupabaseClient,
  eventId: string,
  opts: { date?: string; search?: string } = {}
): Promise<AttendanceRow[]> {
  let q = supabase.from("daily_passes").select("id, event_date, participant_id, group_id").eq("event_id", eventId).order("event_date");
  if (opts.date) q = q.eq("event_date", opts.date);
  const { data: passes } = await q;
  if (!passes?.length) return [];

  const { data: people } = await supabase.from("participants").select("id, full_name, group_id").eq("event_id", eventId).order("created_at");
  const { data: groups } = await supabase.from("pass_groups").select("id, group_name, group_leader_id").eq("event_id", eventId);
  const { data: records } = await supabase
    .from("attendance_records")
    .select("daily_pass_id, participant_id, checked_in_at")
    .in("daily_pass_id", passes.map((p) => p.id));

  const done = new Map((records ?? []).map((r) => [`${r.daily_pass_id}:${r.participant_id}`, r.checked_in_at as string]));
  const groupById = new Map((groups ?? []).map((g) => [g.id, g]));
  const nameById = new Map((people ?? []).map((p) => [p.id, p.full_name]));

  const rows: AttendanceRow[] = [];
  for (const pass of passes) {
    const members = (people ?? []).filter((p) => (pass.participant_id ? p.id === pass.participant_id : p.group_id === pass.group_id));
    const g = pass.group_id ? groupById.get(pass.group_id) : undefined;
    const groupLabel = g ? g.group_name || `${nameById.get(g.group_leader_id ?? "") ?? "Group"}'s group` : "Individual";
    for (const m of members) {
      const at = done.get(`${pass.id}:${m.id}`) ?? null;
      rows.push({ member: m.full_name, group: groupLabel, date: pass.event_date, status: at ? "Entered" : "Not entered", checkedInAt: at });
    }
  }
  const term = opts.search?.trim().toLowerCase();
  return term ? rows.filter((r) => r.member.toLowerCase().includes(term) || r.group.toLowerCase().includes(term)) : rows;
}
