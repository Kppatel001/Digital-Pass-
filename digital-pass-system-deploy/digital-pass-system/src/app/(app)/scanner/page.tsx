import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Scanner } from "@/components/scanner";

export default async function ScannerPage() {
  await requireRole("volunteer", "organizer");
  const supabase = await createClient();
  // RLS returns only events this user owns or is assigned to.
  const { data: events } = await supabase
    .from("events")
    .select("id, event_name")
    .eq("event_status", "active")
    .order("start_date");
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-[#0f2a52]">Scanner</h1>
      <Scanner events={events ?? []} />
    </div>
  );
}
