import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default async function EventsPage() {
  const profile = await requireRole("super_admin", "organizer", "volunteer");
  const supabase = await createClient();
  const { data: events } = await supabase
    .from("events")
    .select("id, event_name, event_category, location, start_date, end_date, event_status")
    .order("start_date", { ascending: false });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-[#0f2a52]">Events</h1>
        {profile.role === "organizer" && (
          <Link href="/events/new" className="rounded-md bg-[#0f2a52] px-3 py-2 text-sm text-white">Create event</Link>
        )}
      </div>
      {!events?.length ? (
        <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center">
          <p className="font-medium">No events</p>
          <p className="mt-1 text-sm text-slate-600">
            {profile.role === "organizer" ? "Create an event to begin." : profile.role === "volunteer" ? "You have not been assigned to any event yet." : "No events on the platform yet."}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {events.map((e) => (
            <li key={e.id}>
              <Link href={`/events/${e.id}`} className="flex flex-col gap-1 p-4 hover:bg-slate-50 md:flex-row md:items-center md:justify-between">
                <div>
                  <p className="font-medium">{e.event_name}</p>
                  <p className="text-sm text-slate-500">{e.event_category} · {e.location}</p>
                </div>
                <div className="text-sm text-slate-600">
                  {e.start_date}{e.end_date !== e.start_date ? ` – ${e.end_date}` : ""}
                  {e.event_status !== "active" && <span className="ml-2 rounded bg-slate-200 px-2 py-0.5 text-xs capitalize">{e.event_status}</span>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
