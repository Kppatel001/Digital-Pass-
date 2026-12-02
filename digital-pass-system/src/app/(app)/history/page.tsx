import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { istDate } from "@/lib/token";

export default async function ScanHistoryPage() {
  const p = await requireRole("volunteer", "organizer");
  const supabase = await createClient();
  const { data } = await supabase
    .from("attendance_records")
    .select("id, checked_in_at, participant:participants(full_name), pass:daily_passes(event_date, event:events(event_name))")
    .eq("volunteer_id", p.id)
    .order("checked_in_at", { ascending: false })
    .limit(200);

  type Row = {
    id: string; checked_in_at: string;
    participant: { full_name: string } | { full_name: string }[] | null;
    pass: { event_date: string; event: { event_name: string } | { event_name: string }[] | null } | { event_date: string; event: { event_name: string } | { event_name: string }[] | null }[] | null;
  };
  const one = <T,>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v);
  const rows = ((data ?? []) as unknown as Row[]).map((r) => {
    const pass = one(r.pass);
    return { id: r.id, at: r.checked_in_at, name: one(r.participant)?.full_name ?? "", date: pass?.event_date ?? "", event: one(pass?.event ?? null)?.event_name ?? "" };
  });
  const today = istDate();
  const todayCount = rows.filter((r) => r.date === today).length;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-[#0f2a52]">My scan history</h1>
      <p className="text-sm text-slate-600">{todayCount} member{todayCount === 1 ? "" : "s"} checked in by you today.</p>
      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-600">No scans yet. Entries you confirm will appear here.</p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {rows.map((r) => (
            <li key={r.id} className="flex justify-between p-3 text-sm">
              <span>{r.name} <span className="text-slate-500">· {r.event}</span></span>
              <span className="text-slate-500">{new Date(r.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
