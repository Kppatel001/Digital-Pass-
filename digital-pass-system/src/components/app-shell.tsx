import Link from "next/link";
import { Home, CalendarDays, Users, ScanLine, User, LogOut, Bell, Shield, UserCheck, History } from "lucide-react";
import { logoutAction } from "@/app/(auth)/actions";
import type { Profile } from "@/lib/auth";

const NAV: Record<Profile["role"], { href: string; label: string; icon: typeof Home }[]> = {
  organizer: [
    { href: "/dashboard", label: "Home", icon: Home },
    { href: "/events", label: "Events", icon: CalendarDays },
    { href: "/participants", label: "Participants", icon: Users },
    { href: "/volunteers", label: "Volunteers", icon: UserCheck },
    { href: "/scanner", label: "Scanner", icon: ScanLine },
    { href: "/profile", label: "Profile", icon: User },
  ],
  volunteer: [
    { href: "/dashboard", label: "Home", icon: Home },
    { href: "/events", label: "Events", icon: CalendarDays },
    { href: "/scanner", label: "Scanner", icon: ScanLine },
    { href: "/history", label: "History", icon: History },
    { href: "/profile", label: "Profile", icon: User },
  ],
  super_admin: [
    { href: "/dashboard", label: "Home", icon: Home },
    { href: "/admin/organizers", label: "Organizers", icon: Shield },
    { href: "/events", label: "Events", icon: CalendarDays },
    { href: "/profile", label: "Profile", icon: User },
  ],
};

export function AppShell({ profile, unread, children }: { profile: Profile; unread: number; children: React.ReactNode }) {
  const items = NAV[profile.role];
  return (
    <div className="min-h-screen bg-white text-slate-900 md:flex">
      <aside className="hidden md:flex md:w-56 md:flex-col md:border-r md:border-slate-200 md:bg-slate-50 md:p-4">
        <p className="mb-6 text-lg font-semibold text-[#0f2a52]">Pass Manager</p>
        <nav className="space-y-1">
          {items.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-slate-200">
              <Icon size={16} /> {label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="flex-1 pb-16 md:pb-0">
        <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div>
            <p className="text-sm font-medium">{profile.full_name}</p>
            <p className="text-xs capitalize text-slate-500">{profile.role.replace("_", " ")}</p>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/notifications" aria-label="Notifications" className="relative text-slate-600">
              <Bell size={18} />
              {unread > 0 && <span className="absolute -right-2 -top-2 rounded-full bg-[#1d4ed8] px-1.5 text-[10px] text-white">{unread}</span>}
            </Link>
            <form action={logoutAction}>
              <button className="flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"><LogOut size={16} /> Log out</button>
            </form>
          </div>
        </header>
        <main className="mx-auto max-w-5xl p-4">{children}</main>
      </div>
      <nav className="fixed inset-x-0 bottom-0 flex justify-around border-t border-slate-200 bg-white py-2 md:hidden">
        {items.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="flex flex-col items-center text-[11px] text-slate-600">
            <Icon size={18} /> {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
