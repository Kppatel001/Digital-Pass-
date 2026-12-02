"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/ratelimit";

export type FormState = { error?: string; message?: string } | undefined;

const registerSchema = z.object({
  full_name: z.string().trim().min(2, "Enter your full name").max(120),
  email: z.string().trim().email("Enter a valid email address"),
  mobile_number: z.string().trim().regex(/^[0-9+\-\s]{7,15}$/, "Enter a valid mobile number"),
  password: z.string().min(8, "Password must be at least 8 characters").max(72),
});
const loginSchema = z.object({ email: z.string().trim().email(), password: z.string().min(1) });

export async function registerAction(_: FormState, form: FormData): Promise<FormState> {
  const parsed = registerSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  // Role is never taken from the client: the database trigger always assigns "organizer".
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.full_name, mobile_number: parsed.data.mobile_number },
      emailRedirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback`,
    },
  });
  if (error) return { error: "Could not create the account. Check your details and try again." };
  return { message: "Account created. Check your email to confirm your address, then log in." };
}

export async function loginAction(_: FormState, form: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Enter your email and password." };
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0] ?? "unknown";
  if (!rateLimit(`login:${ip}`, 20, 15 * 60_000) || !rateLimit(`login:${parsed.data.email.toLowerCase()}`, 8, 15 * 60_000)) {
    return { error: "Too many login attempts. Please wait a few minutes and try again." };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "Incorrect email or password." };
  const { data: profile } = await supabase.from("profiles").select("account_status").single();
  if (profile?.account_status !== "active") {
    await supabase.auth.signOut();
    return { error: "This account is not active. Contact your organizer or administrator." };
  }
  redirect("/dashboard");
}

export async function forgotPasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const email = z.string().trim().email().safeParse(form.get("email"));
  if (!email.success) return { error: "Enter a valid email address." };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email.data, {
    redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/reset-password`,
  });
  // Same response whether or not the email exists.
  return { message: "If an account exists for that email, a reset link has been sent." };
}

export async function resetPasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const pw = z.string().min(8, "Password must be at least 8 characters").max(72).safeParse(form.get("password"));
  if (!pw.success) return { error: pw.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: pw.data });
  if (error) return { error: "The reset link has expired. Request a new one." };
  redirect("/dashboard");
}

export async function logoutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
