"use client";

import { useState } from "react";

export function CopyLinkButton({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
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
    <button onClick={copy} className="rounded-md border border-slate-300 px-3 py-1.5 hover:bg-slate-50">
      {copied ? "Copied" : "Copy link"}
    </button>
  );
}
