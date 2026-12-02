import { requireRole } from "@/lib/auth";

export default async function ProfilePage() {
  const p = await requireRole("super_admin", "organizer", "volunteer");
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-[#0f2a52]">Profile</h1>
      <dl className="max-w-md space-y-2 rounded-lg border border-slate-200 p-4 text-sm">
        <div className="flex justify-between"><dt className="text-slate-500">Name</dt><dd>{p.full_name}</dd></div>
        <div className="flex justify-between"><dt className="text-slate-500">Email</dt><dd>{p.email}</dd></div>
        <div className="flex justify-between"><dt className="text-slate-500">Role</dt><dd className="capitalize">{p.role.replace("_", " ")}</dd></div>
        <div className="flex justify-between"><dt className="text-slate-500">Account</dt><dd className="capitalize">{p.account_status}</dd></div>
      </dl>
      <a href="/forgot-password" className="text-sm text-[#1d4ed8] hover:underline">Change password</a>
    </div>
  );
}
