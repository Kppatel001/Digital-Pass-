"use client";

import { useActionState } from "react";
import { addVolunteerAction } from "@/app/(app)/actions";

const input = "mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#0f2a52] focus:outline-none focus:ring-1 focus:ring-[#0f2a52]";

export function AddVolunteerForm() {
  const [state, action, pending] = useActionState(addVolunteerAction, undefined);
  return (
    <form action={action} className="grid max-w-xl gap-3 rounded-lg border border-slate-200 p-4 md:grid-cols-2">
      <label className="text-sm font-medium">Full name<input name="full_name" required className={input} /></label>
      <label className="text-sm font-medium">Mobile number<input name="mobile_number" type="tel" required className={input} /></label>
      <label className="text-sm font-medium">Email<input name="email" type="email" required className={input} /></label>
      <label className="text-sm font-medium">Temporary password<input name="password" type="password" minLength={8} required className={input} /></label>
      <div className="md:col-span-2">
        {state?.error && <p role="alert" className="mb-2 text-sm text-red-700">{state.error}</p>}
        {state?.message && <p role="status" className="mb-2 text-sm text-green-700">{state.message}</p>}
        <button disabled={pending} className="rounded-md bg-[#0f2a52] px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
          {pending ? "Adding…" : "Add volunteer"}
        </button>
      </div>
    </form>
  );
}
