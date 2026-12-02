import { notFound } from "next/navigation";
import { RegistrationForm } from "@/components/registration-form";
import { registerParticipantsAction } from "@/app/(app)/actions";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default async function NewParticipantPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireRole("organizer");
  const supabase = await createClient();
  const { data: ev } = await supabase.from("events").select("id, event_name").eq("id", id).single();
  if (!ev) notFound();
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-[#0f2a52]">Add participants</h1>
        <p className="text-sm text-slate-600">{ev.event_name}</p>
      </div>
      <RegistrationForm eventId={id} action={registerParticipantsAction} />
    </div>
  );
}
