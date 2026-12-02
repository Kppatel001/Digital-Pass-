"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";

export type ActionState = { error?: string; message?: string } | undefined;

const CATEGORIES = [
  "Public Community Meal", "Wedding", "Religious Event", "Society Event", "Cultural Program", "School Event", "Other",
] as const;

const eventSchema = z
  .object({
    event_name: z.string().trim().min(2, "Enter an event name").max(200),
    event_category: z.enum(CATEGORIES),
    description: z.string().trim().max(2000).optional(),
    location: z.string().trim().min(2, "Enter a location").max(300),
    start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a start date"),
    end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose an end date"),
    start_time: z.string().regex(/^\d{2}:\d{2}$/, "Choose a start time"),
    end_time: z.string().regex(/^\d{2}:\d{2}$/, "Choose an end time"),
  })
  .refine((v) => v.end_date >= v.start_date, { message: "End date cannot be before start date", path: ["end_date"] })
  .refine((v) => v.start_date !== v.end_date || v.end_time > v.start_time, {
    message: "End time must be after start time", path: ["end_time"],
  });

export async function createEventAction(_: ActionState, form: FormData): Promise<ActionState> {
  const profile = await requireRole("organizer");
  const parsed = eventSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("events")
    .insert({ ...parsed.data, description: parsed.data.description || null, organizer_id: profile.id })
    .select("id")
    .single();
  if (error || !data) return { error: "Could not create the event. Please try again." };
  await supabase.from("audit_logs").insert({ user_id: profile.id, action: "event_created", entity_type: "event", entity_id: data.id });
  redirect(`/events/${data.id}`);
}

export async function updateEventAction(eventId: string, _: ActionState, form: FormData): Promise<ActionState> {
  await requireRole("organizer");
  const parsed = eventSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("events").update({ ...parsed.data, description: parsed.data.description || null }).eq("id", eventId).select("id");
  if (error || !data?.length) return { error: "Could not save changes." };
  // Dates may have changed: top up passes for any new days (idempotent).
  await supabase.rpc("generate_daily_passes", { p_event_id: eventId });
  revalidatePath(`/events/${eventId}`);
  redirect(`/events/${eventId}`);
}

export async function cancelEventAction(eventId: string) {
  const profile = await requireRole("organizer");
  const supabase = await createClient();
  await supabase.from("events").update({ event_status: "cancelled" }).eq("id", eventId);
  await supabase.from("audit_logs").insert({ user_id: profile.id, action: "event_cancelled", entity_type: "event", entity_id: eventId });
  revalidatePath(`/events/${eventId}`);
}

const mobile = z.string().trim().regex(/^[0-9+\-\s]{7,15}$/, "Enter a valid mobile number");

const registrationSchema = z.object({
  event_id: z.string().uuid(),
  kind: z.enum(["individual", "group"]),
  full_name: z.string().trim().min(1, "Enter a name").max(120), // individual name or group leader
  mobile_number: mobile,
  group_name: z.string().trim().max(120).optional(),
  members: z.array(z.string().trim().min(1).max(120)).max(50).default([]),
});

export async function registerParticipantsAction(_: ActionState, form: FormData): Promise<ActionState> {
  const profile = await requireRole("organizer");
  const raw = {
    event_id: form.get("event_id"),
    kind: form.get("kind"),
    full_name: form.get("full_name"),
    mobile_number: form.get("mobile_number"),
    group_name: form.get("group_name") || undefined,
    members: form.getAll("member").map(String).filter((m) => m.trim()),
  };
  const parsed = registrationSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const v = parsed.data;
  const supabase = await createClient();

  const { data: ev } = await supabase.from("events").select("id, event_status").eq("id", v.event_id).single();
  if (!ev) return { error: "Event not found." };
  if (ev.event_status !== "active") return { error: "This event is not active." };

  if (v.kind === "individual") {
    const { error } = await supabase.from("participants").insert({ event_id: v.event_id, full_name: v.full_name, mobile_number: v.mobile_number });
    if (error) return { error: "Could not register the participant." };
  } else {
    const { data: group, error: gErr } = await supabase
      .from("pass_groups").insert({ event_id: v.event_id, group_name: v.group_name || null }).select("id").single();
    if (gErr || !group) return { error: "Could not create the group." };
    const names = [v.full_name, ...v.members];
    const { data: rows, error: pErr } = await supabase
      .from("participants")
      .insert(names.map((n, i) => ({ event_id: v.event_id, group_id: group.id, full_name: n, mobile_number: i === 0 ? v.mobile_number : null })))
      .select("id, full_name, created_at")
      .order("created_at");
    if (pErr || !rows?.length) {
      await supabase.from("pass_groups").delete().eq("id", group.id);
      return { error: "Could not save the group members." };
    }
    const leader = rows.find((r) => r.full_name === v.full_name) ?? rows[0];
    await supabase.from("pass_groups").update({ group_leader_id: leader.id }).eq("id", group.id);
  }

  const { error: genErr } = await supabase.rpc("generate_daily_passes", { p_event_id: v.event_id });
  if (genErr) return { error: "Registered, but passes could not be generated. Open the event and try again." };
  await supabase.from("audit_logs").insert({ user_id: profile.id, action: "participants_registered", entity_type: "event", entity_id: v.event_id });
  revalidatePath(`/events/${v.event_id}`);
  redirect(`/events/${v.event_id}/participants`);
}

const volunteerSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().email("Enter a valid email address"),
  mobile_number: mobile,
  password: z.string().min(8, "Password must be at least 8 characters").max(72),
});

/** Creating a login for someone else needs the service role, so it runs only on the server after the organizer check. */
export async function addVolunteerAction(_: ActionState, form: FormData): Promise<ActionState> {
  const profile = await requireRole("organizer");
  const parsed = volunteerSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const admin = createServiceClient();
  const { data: created, error } = await admin.auth.admin.createUser({
    email: parsed.data.email, password: parsed.data.password, email_confirm: true,
    user_metadata: { full_name: parsed.data.full_name, mobile_number: parsed.data.mobile_number },
  });
  if (error || !created.user) return { error: "Could not create the volunteer. The email may already be in use." };
  const { error: vErr } = await admin.from("profiles").update({ role: "volunteer" }).eq("id", created.user.id);
  const { error: linkErr } = await admin.from("volunteers").insert({ profile_id: created.user.id, organizer_id: profile.id });
  if (vErr || linkErr) {
    await admin.auth.admin.deleteUser(created.user.id);
    return { error: "Could not finish creating the volunteer." };
  }
  await admin.from("audit_logs").insert({ user_id: profile.id, action: "volunteer_added", entity_type: "profile", entity_id: created.user.id });
  revalidatePath("/volunteers");
  return { message: "Volunteer added. Share their email and password with them securely." };
}

export async function setVolunteerStatusAction(volunteerId: string, status: "active" | "inactive") {
  await requireRole("organizer");
  const supabase = await createClient();
  await supabase.from("volunteers").update({ volunteer_status: status }).eq("id", volunteerId);
  revalidatePath("/volunteers");
}

export async function assignVolunteerAction(volunteerId: string, eventId: string) {
  const profile = await requireRole("organizer");
  const supabase = await createClient();
  await supabase.from("volunteer_event_assignments").insert({ volunteer_id: volunteerId, event_id: eventId, assigned_by: profile.id });
  revalidatePath(`/events/${eventId}/volunteers`);
}

export async function unassignVolunteerAction(volunteerId: string, eventId: string) {
  await requireRole("organizer");
  const supabase = await createClient();
  await supabase.from("volunteer_event_assignments").delete().eq("volunteer_id", volunteerId).eq("event_id", eventId);
  revalidatePath(`/events/${eventId}/volunteers`);
}
