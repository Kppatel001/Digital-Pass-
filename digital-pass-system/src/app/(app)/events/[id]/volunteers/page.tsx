import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { assignVolunteerAction, unassignVolunteerAction } from "@/app/(app)/actions";

type Vol = { id: string; volunteer_status: string; profile: { full_name: string; email: string } | { full_name: string; email: string }[] };
const nameOf = (v: Vol) => (Array.isArray(v.profile) ? v.profile[0] : v.profile);

export default async function EventVolunteersPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireRole("organizer");
  const supabase = await createClient();
  const { data: ev } = await supabase.from("events").select("id, event_name").eq("id", id).single();
  if (!ev) notFound();

  const { data: vols } = await supabase
    .from("volunteers")
    .select("id, volunteer_status, profile:profiles!volunteers_profile_id_fkey(full_name, email)")
    .eq("volunteer_status", "active");
  const { data: assigned } = await supabase.from("volunteer_event_assignments").select("volunteer_id").eq("event_id", id);
  const assignedIds = new Set((assigned ?? []).map((a) => a.volunteer_id));
  const all = (vols ?? []) as unknown as Vol[];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-[#0f2a52]">Volunteers</h1>
        <p className="text-sm text-slate-600">{ev.event_name}</p>
      </div>
      {all.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center">
          <p className="font-medium">No active volunteers</p>
          <Link href="/volunteers" className="mt-2 inline-block text-sm text-[#1d4ed8] hover:underline">Add a volunteer first</Link>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {all.map((v) => {
            const isAssigned = assignedIds.has(v.id);
            const action = (isAssigned ? unassignVolunteerAction : assignVolunteerAction).bind(null, v.id, id);
            return (
              <li key={v.id} className="flex items-center justify-between p-4">
                <div>
                  <p className="font-medium">{nameOf(v).full_name}</p>
                  <p className="text-sm text-slate-500">{nameOf(v).email}</p>
                </div>
                <form action={action}>
                  <button className={`rounded-md px-3 py-1.5 text-sm ${isAssigned ? "border border-slate-300 hover:bg-slate-50" : "bg-[#0f2a52] text-white"}`}>
                    {isAssigned ? "Remove from event" : "Assign to event"}
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
