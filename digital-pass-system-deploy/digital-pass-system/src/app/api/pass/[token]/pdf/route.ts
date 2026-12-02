import { NextResponse, type NextRequest } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { loadPassView } from "@/lib/pass-data";
import { rateLimit } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "unknown";
  if (!rateLimit(`pdf:${ip}`, 20, 60_000)) return new NextResponse("Too many requests", { status: 429 });
  const { token } = await params;
  const pass = await loadPassView(token);
  if (!pass) return new NextResponse("Not found", { status: 404 });

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([300, 460]);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const navy = rgb(0.06, 0.16, 0.32);
  const grey = rgb(0.4, 0.45, 0.5);

  page.drawRectangle({ x: 10, y: 10, width: 280, height: 440, borderColor: rgb(0.8, 0.83, 0.87), borderWidth: 1 });
  page.drawText("EVENT PASS", { x: 24, y: 420, size: 9, font, color: grey });
  page.drawText(pass.eventName.slice(0, 34), { x: 24, y: 396, size: 15, font: bold, color: navy });
  const qr = await pdf.embedPng(pass.qrPng);
  page.drawImage(qr, { x: 50, y: 170, width: 200, height: 200 });

  const rows: [string, string][] = [
    ["Name", pass.holderName.slice(0, 28)],
    ["Pass ID", pass.passId],
    ["Date", pass.date],
    ["Total members", String(pass.totalMembers)],
    ["Status", pass.status === "valid" ? "Valid today" : pass.status[0].toUpperCase() + pass.status.slice(1)],
  ];
  rows.forEach(([k, v], i) => {
    const y = 145 - i * 20;
    page.drawText(k, { x: 24, y, size: 10, font, color: grey });
    page.drawText(v, { x: 130, y, size: 10, font: bold, color: navy });
  });
  page.drawText("Show this QR code at entry. A new code applies each event day.", { x: 24, y: 28, size: 7, font, color: grey });

  const bytes = await pdf.save();
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="pass-${pass.passId}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
