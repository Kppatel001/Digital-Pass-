"use client";

import { useState } from "react";
import { Copy, Download, MessageCircle, Printer } from "lucide-react";

export function PassActions({ link, pdfHref, whatsapp }: { link: string; pdfHref: string; whatsapp: string }) {
  const [copied, setCopied] = useState(false);
  const btn = "flex items-center justify-center gap-1 rounded-md border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50";
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this link", link);
    }
  }
  return (
    <div className="mt-4 grid grid-cols-2 gap-2 print:hidden">
      <a href={pdfHref} className={btn}><Download size={14} /> Download PDF</a>
      <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={btn}><MessageCircle size={14} /> WhatsApp</a>
      <button onClick={copy} className={btn}><Copy size={14} /> {copied ? "Copied" : "Copy link"}</button>
      <button onClick={() => window.print()} className={btn}><Printer size={14} /> Print</button>
    </div>
  );
}
