"use client";

import { useActionState } from "react";
import Link from "next/link";
import type { FormState } from "@/app/(auth)/actions";

type Field = { name: string; label: string; type?: string; autoComplete?: string };

export function AuthForm({
  title,
  subtitle,
  action,
  fields,
  submitLabel,
  footer,
}: {
  title: string;
  subtitle?: string;
  action: (s: FormState, f: FormData) => Promise<FormState>;
  fields: Field[];
  submitLabel: string;
  footer?: { text: string; href: string; label: string }[];
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-[#0f2a52]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
        <form action={formAction} className="mt-5 space-y-4">
          {fields.map((f) => (
            <div key={f.name}>
              <label htmlFor={f.name} className="block text-sm font-medium text-slate-700">
                {f.label}
              </label>
              <input
                id={f.name}
                name={f.name}
                type={f.type ?? "text"}
                autoComplete={f.autoComplete}
                required
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#0f2a52] focus:outline-none focus:ring-1 focus:ring-[#0f2a52]"
              />
            </div>
          ))}
          {state?.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
          {state?.message && <p role="status" className="text-sm text-green-700">{state.message}</p>}
          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-md bg-[#0f2a52] px-4 py-2 text-sm font-medium text-white hover:bg-[#0b1f3c] disabled:opacity-60"
          >
            {pending ? "Please wait…" : submitLabel}
          </button>
        </form>
        {footer && (
          <div className="mt-4 space-y-1 text-center text-sm text-slate-600">
            {footer.map((f) => (
              <p key={f.href}>
                {f.text} <Link href={f.href} className="font-medium text-[#1d4ed8] hover:underline">{f.label}</Link>
              </p>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
