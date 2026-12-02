"use client";

import { useActionState, useState } from "react";
import { Plus, X } from "lucide-react";
import type { ActionState } from "@/app/(app)/actions";

const input = "mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#0f2a52] focus:outline-none focus:ring-1 focus:ring-[#0f2a52]";

export function RegistrationForm({
  eventId,
  action,
}: {
  eventId: string;
  action: (s: ActionState, f: FormData) => Promise<ActionState>;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [kind, setKind] = useState<"individual" | "group">("individual");
  const [members, setMembers] = useState<number[]>([0]);
  const [nextKey, setNextKey] = useState(1);

  return (
    <form action={formAction} className="max-w-xl space-y-4">
      <input type="hidden" name="event_id" value={eventId} />
      <input type="hidden" name="kind" value={kind} />
      <div className="inline-flex rounded-md border border-slate-300 p-0.5 text-sm">
        {(["individual", "group"] as const).map((k) => (
          <button
            type="button"
            key={k}
            onClick={() => setKind(k)}
            className={`rounded px-3 py-1.5 ${kind === k ? "bg-[#0f2a52] text-white" : "text-slate-700"}`}
          >
            {k === "individual" ? "Individual" : "Family / Group"}
          </button>
        ))}
      </div>

      {kind === "group" && (
        <label className="block text-sm font-medium">Group name (optional)
          <input name="group_name" className={input} />
        </label>
      )}
      <label className="block text-sm font-medium">{kind === "group" ? "Group leader name" : "Full name"}
        <input name="full_name" required className={input} />
      </label>
      <label className="block text-sm font-medium">Mobile number
        <input name="mobile_number" type="tel" required className={input} />
      </label>

      {kind === "group" && (
        <div className="space-y-2">
          <p className="text-sm font-medium">Other members</p>
          <p className="text-xs text-slate-500">The leader is counted automatically. Add everyone else below.</p>
          {members.map((key) => (
            <div key={key} className="flex gap-2">
              <input name="member" placeholder="Member name" className={input.replace("mt-1 ", "")} />
              <button
                type="button"
                aria-label="Remove member"
                onClick={() => setMembers((m) => m.filter((k) => k !== key))}
                className="rounded-md border border-slate-300 px-2 text-slate-600 hover:bg-slate-50"
              >
                <X size={16} />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => { setMembers((m) => [...m, nextKey]); setNextKey((n) => n + 1); }}
            className="flex items-center gap-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50"
          >
            <Plus size={14} /> Add member
          </button>
        </div>
      )}

      {state?.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      <button disabled={pending} className="rounded-md bg-[#0f2a52] px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
        {pending ? "Saving…" : "Register and generate pass"}
      </button>
    </form>
  );
}
