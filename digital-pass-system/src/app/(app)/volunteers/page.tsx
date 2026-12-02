import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AddVolunteerForm } from "@/components/add-volunteer-form";
import { setVolunteerStatusAction } from "@/app/(app)/actions";

export default async function VolunteersPage() {
  await requireRole("organizer");
  const supabase = await createClient();
  const { data: vols } = await supabase
    .from("volunteers")
    .select("id, volunteer_status, profile:profiles!volunteers_profile_id_fkey(full_name, email, mobile_number)")
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold text-[#0f2a52]">Volunteers</h1>
      <AddVolunteerForm />
      {!vols?.length ? (
        <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center">
          <p className="font-medium">No volunteers yet</p>
          <p className="mt-1 text-sm text-slate-600">Add a volunteer, then assign them to an event from the event page.</p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {vols.map((v) => {
            const p = (Array.isArray(v.profile) ? v.profile[0] : v.profile) as { full_name: string; email: string; mobile_number: string | null };
            const active = v.volunteer_status === "active";
            return (
              <li key={v.id} className="flex items-center justify-between p-4">
                <div>
                  <p className="font-medium">{p.full_name} {!active && <span className="ml-1 rounded bg-slate-200 px-2 py-0.5 text-xs">Inactive</span>}</p>
                  <p className="text-sm text-slate-500">{p.email} · {p.mobile_number}</p>
                </div>
                <form action={setVolunteerStatusAction.bind(null, v.id, active ? "inactive" : "active")}>
                  <button className="rounded-md border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50">
                    {active ? "Deactivate" : "Activate"}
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
