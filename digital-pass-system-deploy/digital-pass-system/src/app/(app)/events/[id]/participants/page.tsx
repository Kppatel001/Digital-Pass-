import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { makeLinkToken, passUrl, whatsappUrl } from "@/lib/links";
import { CopyLinkButton } from "@/components/copy-link-button";

export default async function EventParticipantsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireRole("organizer");
  const supabase = await createClient();
  const { data: ev } = await supabase.from("events").select("id, event_name, start_date").eq("id", id).single();
  if (!ev) notFound();

  const { data: people } = await supabase
    .from("participants")
    .select("id, full_name, mobile_number, group_id")
    .eq("event_id", id)
    .order("created_at");
  const { data: groups } = await supabase.from("pass_groups").select("id, group_name, group_leader_id").eq("event_id", id).order("created_at");

  const solo = (people ?? []).filter((p) => !p.group_id);
  const byGroup = new Map<string, NonNullable<typeof people>>();
  (people ?? []).filter((p) => p.group_id).forEach((p) => byGroup.set(p.group_id!, [...(byGroup.get(p.group_id!) ?? []), p]));

  const rows = [
    ...solo.map((p) => ({ key: p.id, title: p.full_name, sub: p.mobile_number ?? "", count: 1, token: makeLinkToken({ kind: "p", id: p.id }) })),
    ...(groups ?? []).map((g) => {
      const members = byGroup.get(g.id) ?? [];
      const leader = members.find((m) => m.id === g.group_leader_id) ?? members[0];
      return {
        key: g.id,
        title: `${leader?.full_name ?? "Group"}${g.group_name ? ` — ${g.group_name}` : ""}`,
        sub: members.map((m) => m.full_name).join(", "),
        count: members.length,
        token: makeLinkToken({ kind: "g", id: g.id }),
      };
    }),
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[#0f2a52]">Participants</h1>
          <p className="text-sm text-slate-600">{ev.event_name}</p>
        </div>
        <Link href={`/events/${id}/participants/new`} className="rounded-md bg-[#0f2a52] px-3 py-2 text-sm text-white">Add participants</Link>
      </div>
      {rows.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center">
          <p className="font-medium">No participants registered</p>
          <p className="mt-1 text-sm text-slate-600">Register an individual or a family to generate passes.</p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {rows.map((r) => {
            const link = passUrl(r.token);
            return (
              <li key={r.key} className="flex flex-col gap-2 p-4 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <p className="font-medium">{r.title} <span className="text-xs font-normal text-slate-500">({r.count} {r.count === 1 ? "member" : "members"})</span></p>
                  {r.sub && <p className="truncate text-sm text-slate-500">{r.sub}</p>}
                </div>
                <div className="flex shrink-0 flex-wrap gap-2 text-sm">
                  <a href={link} target="_blank" rel="noopener noreferrer" className="rounded-md border border-slate-300 px-3 py-1.5 hover:bg-slate-50">View pass</a>
                  <a
                    href={whatsappUrl({ eventName: ev.event_name, name: r.title, date: ev.start_date, link })}
                    target="_blank" rel="noopener noreferrer"
                    className="rounded-md border border-slate-300 px-3 py-1.5 hover:bg-slate-50"
                  >WhatsApp</a>
                  <CopyLinkButton link={link} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
