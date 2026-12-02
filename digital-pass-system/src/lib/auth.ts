import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "super_admin" | "organizer" | "volunteer";
export type Profile = {
  id: string;
  full_name: string;
  email: string;
  role: Role;
  account_status: "active" | "suspended" | "deactivated";
};

export async function getProfile(): Promise<Profile | null> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, account_status")
    .eq("id", auth.user.id)
    .single();
  return (data as Profile) ?? null;
}

/** Server-side guard: redirects unauthenticated, inactive or wrong-role users. */
export async function requireRole(...roles: Role[]): Promise<Profile> {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  if (profile.account_status !== "active") redirect("/login?error=account_inactive");
  if (!roles.includes(profile.role)) redirect("/dashboard");
  return profile;
}
