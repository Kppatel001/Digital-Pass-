import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

async function markAllRead() {
  "use server";
  const p = await requireRole("super_admin", "organizer", "volunteer");
  const supabase = await createClient();
  await supabase.from("notifications").update({ is_read: true }).eq("user_id", p.id).eq("is_read", false);
  revalidatePath("/notifications");
}

export default async function NotificationsPage() {
  const p = await requireRole("super_admin", "organizer", "volunteer");
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications").select("id, title, message, is_read, created_at").eq("user_id", p.id).order("created_at", { ascending: false }).limit(50);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-[#0f2a52]">Notifications</h1>
        {!!data?.some((n) => !n.is_read) && (
          <form action={markAllRead}><button className="text-sm text-[#1d4ed8] hover:underline">Mark all as read</button></form>
        )}
      </div>
      {!data?.length ? (
        <p className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-600">You have no notifications.</p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {data.map((n) => (
            <li key={n.id} className={`p-4 ${n.is_read ? "" : "bg-slate-50"}`}>
              <p className="text-sm font-medium">{n.title}</p>
              <p className="text-sm text-slate-600">{n.message}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
