import { EventForm } from "@/components/event-form";
import { createEventAction } from "@/app/(app)/actions";
import { requireRole } from "@/lib/auth";

export default async function NewEventPage() {
  await requireRole("organizer");
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-[#0f2a52]">Create event</h1>
      <EventForm action={createEventAction} submitLabel="Create event" />
    </div>
  );
}
