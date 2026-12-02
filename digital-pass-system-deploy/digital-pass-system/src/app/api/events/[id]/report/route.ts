import { NextResponse, type NextRequest } from "next/server";
import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { z } from "zod";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadAttendance, summarize } from "@/lib/attendance";

export const dynamic = "force-dynamic";

const query = z.object({
  format: z.enum(["csv", "xlsx", "pdf"]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

function csvCell(v: string) {
  // Neutralise spreadsheet formula injection and escape quotes.
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return new NextResponse("Not found", { status: 404 });
  const profile = await getProfile();
  if (!profile || profile.account_status !== "active" || profile.role === "volunteer") return new NextResponse("Forbidden", { status: 403 });

  const parsed = query.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!parsed.success) return new NextResponse("Invalid request", { status: 400 });

  const supabase = await createClient();
  const { data: ev } = await supabase.from("events").select("event_name").eq("id", id).single(); // RLS: owner/admin only
  if (!ev) return new NextResponse("Not found", { status: 404 });

  const rows = await loadAttendance(supabase, id, { date: parsed.data.date });
  const s = summarize(rows);
  const base = `attendance-${ev.event_name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}${parsed.data.date ? `-${parsed.data.date}` : ""}`;
  const fmtTime = (t: string | null) => (t ? new Date(t).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : "");

  if (parsed.data.format === "csv") {
    const lines = [["Date", "Member", "Group", "Status", "Checked in (IST)"].map(csvCell).join(",")];
    rows.forEach((r) => lines.push([r.date, r.member, r.group, r.status, fmtTime(r.checkedInAt)].map(csvCell).join(",")));
    return new NextResponse(lines.join("\r\n"), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${base}.csv"` },
    });
  }

  if (parsed.data.format === "xlsx") {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Attendance");
    ws.columns = [
      { header: "Date", key: "date", width: 12 },
      { header: "Member", key: "member", width: 28 },
      { header: "Group", key: "group", width: 28 },
      { header: "Status", key: "status", width: 14 },
      { header: "Checked in (IST)", key: "at", width: 22 },
    ];
    ws.getRow(1).font = { bold: true };
    rows.forEach((r) => ws.addRow({ date: r.date, member: r.member, group: r.group, status: r.status, at: fmtTime(r.checkedInAt) }));
    const sum = wb.addWorksheet("Summary");
    sum.addRows([
      ["Event", ev.event_name],
      ["Total registered members", s.registered],
      ["Total entered members", s.entered],
      ["Remaining members", s.remaining],
      ["Attendance percentage", `${s.percentage}%`],
    ]);
    sum.getColumn(1).width = 28;
    const buf = await wb.xlsx.writeBuffer();
    return new NextResponse(Buffer.from(buf), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${base}.xlsx"`,
      },
    });
  }

  // PDF
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 595, H = 842, M = 40;
  let page = pdf.addPage([W, H]);
  let y = H - M;
  const text = (t: string, x: number, size = 9, f = font) => page.drawText(t.slice(0, 48), { x, y, size, font: f, color: rgb(0.1, 0.15, 0.25) });
  text(`Attendance report — ${ev.event_name}`, M, 14, bold); y -= 20;
  text(`${parsed.data.date ?? "All dates"} · Registered ${s.registered} · Entered ${s.entered} · Remaining ${s.remaining} · ${s.percentage}%`, M, 9); y -= 24;
  const head = () => { text("Date", M, 9, bold); text("Member", M + 70, 9, bold); text("Group", M + 230, 9, bold); text("Status", M + 400, 9, bold); y -= 14; };
  head();
  for (const r of rows) {
    if (y < M) { page = pdf.addPage([W, H]); y = H - M; head(); }
    text(r.date, M); text(r.member, M + 70); text(r.group, M + 230); text(r.status, M + 400);
    y -= 13;
  }
  if (rows.length === 0) text("No attendance records for this selection.", M);
  const bytes = await pdf.save();
  return new NextResponse(Buffer.from(bytes), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${base}.pdf"` },
  });
}
