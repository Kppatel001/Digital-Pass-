import { notFound } from "next/navigation";
import { EventForm } from "@/components/event-form";
import { updateEventAction } from "@/app/(app)/actions";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default async function EditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireRole("organizer");
  const supabase = await createClient();
  const { data: ev } = await supabase.from("events").select("*").eq("id", id).single();
  if (!ev) notFound();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-[#0f2a52]">Edit event</h1>
      <EventForm action={updateEventAction.bind(null, id)} values={ev} submitLabel="Save changes" />
    </div>
  );
}
