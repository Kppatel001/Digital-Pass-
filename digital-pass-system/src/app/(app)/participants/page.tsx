import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default async function ParticipantsIndexPage() {
  await requireRole("organizer");
  const supabase = await createClient();
  const { data: events } = await supabase.from("events").select("id, event_name, start_date").order("start_date", { ascending: false });
  const { data: people } = await supabase.from("participants").select("event_id");
  const counts = new Map<string, number>();
  (people ?? []).forEach((p) => counts.set(p.event_id, (counts.get(p.event_id) ?? 0) + 1));

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-[#0f2a52]">Participants</h1>
      {!events?.length ? (
        <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center">
          <p className="font-medium">No events yet</p>
          <p className="mt-1 text-sm text-slate-600">Create an event before registering participants.</p>
          <Link href="/events/new" className="mt-3 inline-block rounded-md bg-[#0f2a52] px-3 py-2 text-sm text-white">Create event</Link>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {events.map((e) => (
            <li key={e.id} className="flex items-center justify-between p-4">
              <div>
                <p className="font-medium">{e.event_name}</p>
                <p className="text-sm text-slate-500">{counts.get(e.id) ?? 0} registered members</p>
              </div>
              <div className="flex gap-2 text-sm">
                <Link href={`/events/${e.id}/participants`} className="rounded-md border border-slate-300 px-3 py-1.5 hover:bg-slate-50">View</Link>
                <Link href={`/events/${e.id}/participants/new`} className="rounded-md bg-[#0f2a52] px-3 py-1.5 text-white">Add</Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
