import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

async function setStatus(profileId: string, status: "active" | "suspended" | "deactivated") {
  "use server";
  const admin = await requireRole("super_admin");
  const supabase = await createClient();
  // RLS policy profiles_admin_update allows this only for an active super admin.
  const { error } = await supabase.from("profiles").update({ account_status: status }).eq("id", profileId).neq("role", "super_admin");
  if (!error) await supabase.from("audit_logs").insert({ user_id: admin.id, action: `account_${status}`, entity_type: "profile", entity_id: profileId });
  revalidatePath("/admin/organizers");
}

export default async function AdminOrganizersPage() {
  await requireRole("super_admin");
  const supabase = await createClient();
  const { data: orgs } = await supabase
    .from("profiles").select("id, full_name, email, account_status, created_at").eq("role", "organizer").order("created_at", { ascending: false });
  const { data: events } = await supabase.from("events").select("organizer_id");
  const counts = new Map<string, number>();
  (events ?? []).forEach((e) => counts.set(e.organizer_id, (counts.get(e.organizer_id) ?? 0) + 1));
  const { data: logs } = await supabase.from("audit_logs").select("id, action, entity_type, created_at").order("created_at", { ascending: false }).limit(20);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold text-[#0f2a52]">Organizers</h1>
      {!orgs?.length ? (
        <p className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-600">No organizers have registered yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {orgs.map((o) => (
            <li key={o.id} className="flex flex-col gap-2 p-4 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="font-medium">{o.full_name} <span className="ml-1 rounded bg-slate-200 px-2 py-0.5 text-xs capitalize">{o.account_status}</span></p>
                <p className="text-sm text-slate-500">{o.email} · {counts.get(o.id) ?? 0} events</p>
              </div>
              <div className="flex gap-2 text-sm">
                {o.account_status !== "active" && <form action={setStatus.bind(null, o.id, "active")}><button className="rounded-md bg-[#0f2a52] px-3 py-1.5 text-white">Activate</button></form>}
                {o.account_status !== "suspended" && <form action={setStatus.bind(null, o.id, "suspended")}><button className="rounded-md border border-slate-300 px-3 py-1.5">Suspend</button></form>}
                {o.account_status !== "deactivated" && <form action={setStatus.bind(null, o.id, "deactivated")}><button className="rounded-md border border-slate-300 px-3 py-1.5">Deactivate</button></form>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <section>
        <h2 className="mb-2 text-sm font-semibold">Recent platform activity</h2>
        {!logs?.length ? <p className="text-sm text-slate-500">No activity recorded yet.</p> : (
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
            {logs.map((l) => (
              <li key={l.id} className="flex justify-between p-3"><span>{l.action.replace(/_/g, " ")} · {l.entity_type}</span><span className="text-slate-500">{new Date(l.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</span></li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
