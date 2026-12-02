import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { istDate } from "@/lib/token";

type EventRow = { id: string; event_name: string; start_date: string; end_date: string; event_status: string };

export default async function DashboardPage() {
  const profile = await requireRole("super_admin", "organizer", "volunteer");
  const supabase = await createClient();
  const today = istDate();

  // RLS limits every query below to what this user is allowed to see.
  const { data: events } = await supabase
    .from("events")
    .select("id, event_name, start_date, end_date, event_status")
    .order("start_date", { ascending: false });
  const list = (events ?? []) as EventRow[];

  const { count: participantCount } = await supabase.from("participants").select("id", { count: "exact", head: true });
  const { data: todayPasses } = await supabase.from("daily_passes").select("id, group_id, participant_id").eq("event_date", today);
  const passIds = (todayPasses ?? []).map((p) => p.id);

  let registeredToday = 0;
  let enteredToday = 0;
  if (passIds.length) {
    const { count: entered } = await supabase.from("attendance_records").select("id", { count: "exact", head: true }).in("daily_pass_id", passIds);
    enteredToday = entered ?? 0;
    const groupIds = (todayPasses ?? []).filter((p) => p.group_id).map((p) => p.group_id as string);
    const singles = (todayPasses ?? []).filter((p) => p.participant_id).length;
    let members = 0;
    if (groupIds.length) {
      const { count } = await supabase.from("participants").select("id", { count: "exact", head: true }).in("group_id", groupIds);
      members = count ?? 0;
    }
    registeredToday = singles + members;
  }

  const upcoming = list.filter((e) => e.start_date > today && e.event_status === "active");
  const isOrganizer = profile.role === "organizer";

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold text-[#0f2a52]">Welcome, {profile.full_name}</h1>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["Total Events", list.length],
          ["Total Participants", participantCount ?? 0],
          ["Today's Entries", enteredToday],
          ["Remaining Entries", Math.max(registeredToday - enteredToday, 0)],
        ].map(([label, value]) => (
          <div key={label as string} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-semibold text-[#0f2a52]">{value}</p>
          </div>
        ))}
      </section>

      <section className="flex flex-wrap gap-2">
        {isOrganizer && <Link href="/events/new" className="rounded-md bg-[#0f2a52] px-3 py-2 text-sm text-white">Create Event</Link>}
        {isOrganizer && <Link href="/participants" className="rounded-md border border-slate-300 px-3 py-2 text-sm">Add Participants</Link>}
        <Link href="/events" className="rounded-md border border-slate-300 px-3 py-2 text-sm">View Events</Link>
        <Link href="/scanner" className="rounded-md border border-slate-300 px-3 py-2 text-sm">Open Scanner</Link>
      </section>

      {list.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center">
          <p className="font-medium">No events yet</p>
          <p className="mt-1 text-sm text-slate-600">
            {isOrganizer ? "Create your first event to start registering participants." : "You have not been assigned to any events."}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <EventList title="Recent Events" events={list.slice(0, 5)} empty="No events." />
          <EventList title="Upcoming Events" events={upcoming.slice(0, 5)} empty="No upcoming events." />
        </div>
      )}
    </div>
  );
}

function EventList({ title, events, empty }: { title: string; events: EventRow[]; empty: string }) {
  return (
    <section className="rounded-lg border border-slate-200 p-4">
      <h2 className="mb-2 text-sm font-semibold">{title}</h2>
      {events.length === 0 ? (
        <p className="text-sm text-slate-500">{empty}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {events.map((e) => (
            <li key={e.id}>
              <Link href={`/events/${e.id}`} className="flex justify-between py-2 text-sm hover:text-[#1d4ed8]">
                <span>{e.event_name}</span>
                <span className="text-slate-500">{e.start_date}{e.end_date !== e.start_date ? ` – ${e.end_date}` : ""}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
