import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { cancelEventAction } from "@/app/(app)/actions";

export default async function EventDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await requireRole("super_admin", "organizer", "volunteer");
  const supabase = await createClient();
  const { data: ev } = await supabase.from("events").select("*").eq("id", id).single();
  if (!ev) notFound();
  const isOwner = profile.role === "organizer" && ev.organizer_id === profile.id;
  const cancel = cancelEventAction.bind(null, id);

  const link = "rounded-md border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50";
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-[#0f2a52]">{ev.event_name}</h1>
        <p className="text-sm text-slate-600">
          {ev.event_category} · {ev.location} · {ev.start_date}{ev.end_date !== ev.start_date ? ` – ${ev.end_date}` : ""}, {ev.start_time.slice(0, 5)}–{ev.end_time.slice(0, 5)} IST
        </p>
        {ev.event_status !== "active" && <span className="mt-1 inline-block rounded bg-slate-200 px-2 py-0.5 text-xs capitalize">{ev.event_status}</span>}
        {ev.description && <p className="mt-2 text-sm">{ev.description}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {isOwner && <Link href={`/events/${id}/participants/new`} className="rounded-md bg-[#0f2a52] px-3 py-2 text-sm text-white">Add participants</Link>}
        {isOwner && <Link href={`/events/${id}/participants`} className={link}>Manage participants</Link>}
        {isOwner && <Link href={`/events/${id}/volunteers`} className={link}>Volunteers</Link>}
        {isOwner && <Link href={`/events/${id}/edit`} className={link}>Edit event</Link>}
        {profile.role !== "volunteer" && <Link href={`/events/${id}/attendance`} className={link}>Attendance</Link>}
        <Link href="/scanner" className={link}>Open scanner</Link>
      </div>
      {isOwner && ev.event_status === "active" && (
        <form action={cancel}>
          <button className="text-sm text-red-700 hover:underline">Cancel this event</button>
        </form>
      )}
    </div>
  );
}
