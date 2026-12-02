import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { loadPassView } from "@/lib/pass-data";
import { rateLimit } from "@/lib/ratelimit";
import { PassActions } from "@/components/pass-actions";
import { passUrl, whatsappUrl } from "@/lib/links";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your pass", robots: { index: false, follow: false } };

const STATUS: Record<string, { label: string; cls: string }> = {
  valid: { label: "Valid today", cls: "bg-green-100 text-green-800" },
  upcoming: { label: "Not active yet", cls: "bg-amber-100 text-amber-800" },
  expired: { label: "Expired", cls: "bg-slate-200 text-slate-700" },
  cancelled: { label: "Cancelled", cls: "bg-red-100 text-red-800" },
};

export default async function PublicPassPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0] ?? "unknown";
  if (!rateLimit(`pass:${ip}`, 60, 60_000)) {
    return <main className="p-6 text-center text-sm">Too many requests. Please wait a minute and try again.</main>;
  }
  const pass = await loadPassView(token);
  if (!pass) notFound();
  const s = STATUS[pass.status];
  const link = passUrl(token);

  return (
    <main className="min-h-screen bg-slate-50 p-4 print:bg-white">
      <div className="mx-auto max-w-sm rounded-lg border border-slate-200 bg-white p-5 text-center shadow-sm">
        <p className="text-xs uppercase tracking-wide text-slate-500">Event pass</p>
        <h1 className="mt-1 text-lg font-semibold text-[#0f2a52]">{pass.eventName}</h1>
        <span className={`mt-2 inline-block rounded px-2 py-0.5 text-xs font-medium ${s.cls}`}>{s.label}</span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={pass.qrDataUrl} alt="Pass QR code" className="mx-auto my-4 h-56 w-56" />
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between"><dt className="text-slate-500">Name</dt><dd className="font-medium">{pass.holderName}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Pass ID</dt><dd className="font-mono">{pass.passId}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Date</dt><dd>{pass.date}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Total members</dt><dd>{pass.totalMembers}</dd></div>
        </dl>
        <p className="mt-3 text-xs text-slate-500">A new QR code is shown for each event day. Reopen this link on the day.</p>
        <PassActions
          link={link}
          pdfHref={`/api/pass/${token}/pdf`}
          whatsapp={whatsappUrl({ eventName: pass.eventName, name: pass.holderName, date: pass.date, link })}
        />
      </div>
    </main>
  );
}
