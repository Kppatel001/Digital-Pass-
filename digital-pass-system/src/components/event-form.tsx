"use client";

import { useActionState } from "react";
import type { ActionState } from "@/app/(app)/actions";

const CATEGORIES = ["Public Community Meal", "Wedding", "Religious Event", "Society Event", "Cultural Program", "School Event", "Other"];

type Values = Partial<Record<"event_name" | "event_category" | "description" | "location" | "start_date" | "end_date" | "start_time" | "end_time", string>>;

const input = "mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#0f2a52] focus:outline-none focus:ring-1 focus:ring-[#0f2a52]";

export function EventForm({
  action,
  values = {},
  submitLabel,
}: {
  action: (s: ActionState, f: FormData) => Promise<ActionState>;
  values?: Values;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className="max-w-xl space-y-4">
      <label className="block text-sm font-medium">Event name
        <input name="event_name" required defaultValue={values.event_name} className={input} />
      </label>
      <label className="block text-sm font-medium">Event category
        <select name="event_category" required defaultValue={values.event_category ?? CATEGORIES[0]} className={input}>
          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label className="block text-sm font-medium">Description (optional)
        <textarea name="description" rows={3} defaultValue={values.description ?? ""} className={input} />
      </label>
      <label className="block text-sm font-medium">Location
        <input name="location" required defaultValue={values.location} className={input} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-medium">Start date
          <input type="date" name="start_date" required defaultValue={values.start_date} className={input} />
        </label>
        <label className="block text-sm font-medium">End date
          <input type="date" name="end_date" required defaultValue={values.end_date} className={input} />
        </label>
        <label className="block text-sm font-medium">Start time
          <input type="time" name="start_time" required defaultValue={values.start_time?.slice(0, 5)} className={input} />
        </label>
        <label className="block text-sm font-medium">End time
          <input type="time" name="end_time" required defaultValue={values.end_time?.slice(0, 5)} className={input} />
        </label>
      </div>
      <p className="text-xs text-slate-500">Times use Asia/Kolkata. For a one-day event, set both dates the same.</p>
      {state?.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      <button disabled={pending} className="rounded-md bg-[#0f2a52] px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
        {pending ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
