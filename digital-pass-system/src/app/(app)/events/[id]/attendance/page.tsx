import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadAttendance, summarize } from "@/lib/attendance";
import { eventDates, istDate } from "@/lib/token";

export default async function AttendancePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ date?: string; q?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  await requireRole("organizer", "super_admin");
  const supabase = await createClient();
  const { data: ev } = await supabase.from("events").select("id, event_name, start_date, end_date").eq("id", id).single();
  if (!ev) notFound();

  const dates = eventDates(ev.start_date, ev.end_date);
  const today = istDate();
  const date = sp.date && dates.includes(sp.date) ? sp.date : dates.includes(today) ? today : dates[0];
  const rows = await loadAttendance(supabase, id, { date, search: sp.q });
  const s = summarize(rows);
  const dl = (fmt: string) => `/api/events/${id}/report?format=${fmt}&date=${date}`;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-[#0f2a52]">Attendance</h1>
        <p className="text-sm text-slate-600">{ev.event_name}</p>
      </div>

      <form className="flex flex-wrap items-end gap-2">
        <label className="text-sm">Date
          <select name="date" defaultValue={date} className="mt-1 block rounded-md border border-slate-300 px-3 py-2 text-sm">
            {dates.map((d) => <option key={d}>{d}</option>)}
          </select>
        </label>
        <label className="text-sm">Search participant or group
          <input name="q" defaultValue={sp.q ?? ""} className="mt-1 block rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </label>
        <button className="rounded-md bg-[#0f2a52] px-3 py-2 text-sm text-white">Apply</button>
      </form>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["Registered members", s.registered],
          ["Entered members", s.entered],
          ["Remaining members", s.remaining],
          ["Attendance", `${s.percentage}%`],
        ].map(([label, value]) => (
          <div key={label as string} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-semibold text-[#0f2a52]">{value}</p>
          </div>
        ))}
      </section>

      <div className="flex flex-wrap gap-2 text-sm">
        {(["pdf", "xlsx", "csv"] as const).map((f) => (
          <a key={f} href={dl(f)} className="rounded-md border border-slate-300 px-3 py-1.5 hover:bg-slate-50">
            Download {f === "xlsx" ? "Excel" : f.toUpperCase()}
          </a>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center">
          <p className="font-medium">No attendance records</p>
          <p className="mt-1 text-sm text-slate-600">Register participants or change the filters to see members for this date.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr><th className="p-3">Member</th><th className="p-3">Group</th><th className="p-3">Status</th><th className="p-3">Checked in (IST)</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, i) => (
                <tr key={i}>
                  <td className="p-3">{r.member}</td>
                  <td className="p-3 text-slate-600">{r.group}</td>
                  <td className={`p-3 ${r.status === "Entered" ? "text-green-700" : "text-slate-500"}`}>{r.status}</td>
                  <td className="p-3 text-slate-600">{r.checkedInAt ? new Date(r.checkedInAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
