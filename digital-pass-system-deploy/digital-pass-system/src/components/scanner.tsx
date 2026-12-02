"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Camera, CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import { confirmEntryAction, verifyPassAction, type ConfirmResult, type ScanResult } from "@/app/(app)/scanner/actions";

type EventOpt = { id: string; event_name: string };

const MESSAGES: Record<string, { text: string; tone: "ok" | "warn" | "bad" }> = {
  upcoming: { text: "Upcoming pass — this pass is not active yet.", tone: "warn" },
  expired: { text: "Expired pass — this QR code was for an earlier day.", tone: "bad" },
  cancelled: { text: "Cancelled event or pass.", tone: "bad" },
  invalid: { text: "Invalid QR — not recognised for this event.", tone: "bad" },
  rate_limited: { text: "Too many scans. Wait a moment and try again.", tone: "warn" },
  error: { text: "Could not reach the server. Check your connection and try again.", tone: "bad" },
};

export function Scanner({ events }: { events: EventOpt[] }) {
  const [eventId, setEventId] = useState(events[0]?.id ?? "");
  const [scanning, setScanning] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const [scan, setScan] = useState<ScanResult | null>(null);
  const [confirm, setConfirm] = useState<ConfirmResult | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();
  const scannerRef = useRef<import("html5-qrcode").Html5Qrcode | null>(null);
  const busy = useRef(false);

  const stopCamera = useCallback(async () => {
    const s = scannerRef.current;
    scannerRef.current = null;
    if (s) {
      try { await s.stop(); s.clear(); } catch { /* already stopped */ }
    }
    setScanning(false);
  }, []);

  useEffect(() => () => { void stopCamera(); }, [stopCamera]);

  const lookup = useCallback((code: string) => {
    if (busy.current) return;
    busy.current = true;
    setConfirm(null);
    startTransition(async () => {
      try {
        const res = await verifyPassAction(code, eventId);
        setScan(res);
        setSelected(new Set());
      } catch {
        setScan({ result: "error" });
      } finally {
        busy.current = false;
      }
    });
  }, [eventId]);

  async function startCamera() {
    setCamError(null);
    setScan(null);
    setConfirm(null);
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const s = new Html5Qrcode("qr-reader");
      scannerRef.current = s;
      await s.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (text) => { void stopCamera().then(() => lookup(text)); },
        () => {}
      );
      setScanning(true);
    } catch (e) {
      scannerRef.current = null;
      const msg = String(e);
      setCamError(
        /Permission|NotAllowed/i.test(msg)
          ? "Camera permission was denied. Allow camera access in your browser settings, or enter the pass ID below."
          : "Could not start the camera. Enter the pass ID below instead."
      );
    }
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  }

  function confirmEntry() {
    if (!scan?.pass_id || selected.size === 0) return;
    startTransition(async () => {
      try {
        const res = await confirmEntryAction(scan.pass_id!, [...selected]);
        setConfirm(res);
        if (res.status) setScan(res.status);
        setSelected(new Set());
      } catch {
        setConfirm({ result: "error" });
      }
    });
  }

  function reset() {
    setScan(null);
    setConfirm(null);
    setSelected(new Set());
    setManual("");
  }

  const remaining = scan?.members?.filter((m) => !m.entered) ?? [];
  const canEnter = scan?.result === "valid";

  if (events.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center">
        <p className="font-medium">No events to scan for</p>
        <p className="mt-1 text-sm text-slate-600">You have not been assigned to an active event yet.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md space-y-4">
      <label className="block text-sm font-medium">Event
        <select
          value={eventId}
          onChange={(e) => { setEventId(e.target.value); reset(); }}
          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
        >
          {events.map((e) => <option key={e.id} value={e.id}>{e.event_name}</option>)}
        </select>
      </label>

      {!scan && (
        <>
          <div id="qr-reader" className={scanning ? "overflow-hidden rounded-lg border border-slate-200" : "hidden"} />
          {!scanning && (
            <button onClick={startCamera} className="flex w-full items-center justify-center gap-2 rounded-md bg-[#0f2a52] px-4 py-3 text-sm font-medium text-white">
              <Camera size={16} /> Start camera
            </button>
          )}
          {scanning && <button onClick={() => void stopCamera()} className="w-full rounded-md border border-slate-300 px-4 py-2 text-sm">Stop camera</button>}
          {camError && <p role="alert" className="text-sm text-red-700">{camError}</p>}
          <form
            onSubmit={(e) => { e.preventDefault(); if (manual.trim()) lookup(manual); }}
            className="flex gap-2"
          >
            <input
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              placeholder="Enter pass ID"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm uppercase"
              aria-label="Pass ID"
            />
            <button disabled={pending} className="rounded-md border border-slate-300 px-3 py-2 text-sm disabled:opacity-60">Look up</button>
          </form>
        </>
      )}

      {pending && !scan && <p className="text-sm text-slate-500">Checking pass…</p>}

      {scan && !canEnter && (
        <ResultBanner tone={MESSAGES[scan.result]?.tone ?? "bad"} text={MESSAGES[scan.result]?.text ?? "Unknown result."} />
      )}

      {scan && canEnter && (
        <div className="space-y-3 rounded-lg border border-slate-200 p-4">
          <ResultBanner
            tone={confirm?.result === "confirmed" ? "ok" : remaining.length === 0 ? "warn" : "ok"}
            text={
              confirm?.result === "confirmed"
                ? `Entry confirmed — ${confirm.checked_in_now} member${confirm.checked_in_now === 1 ? "" : "s"} checked in.${confirm.already_entered ? ` ${confirm.already_entered} already entered.` : ""}`
                : remaining.length === 0
                ? "Already entered — all members on this pass are checked in."
                : "Valid pass"
            }
          />
          <div>
            <p className="font-medium">{scan.leader}</p>
            <p className="text-xs text-slate-500">{scan.event_name} · {scan.event_date} · ID {scan.public_id}</p>
          </div>
          <ul className="divide-y divide-slate-100">
            {scan.members?.map((m) => (
              <li key={m.id} className="flex items-center justify-between py-2">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    disabled={m.entered}
                    checked={m.entered || selected.has(m.id)}
                    onChange={() => toggle(m.id)}
                    className="h-5 w-5"
                  />
                  {m.name}
                </label>
                <span className={`text-xs ${m.entered ? "text-green-700" : "text-slate-500"}`}>{m.entered ? "Entered" : "Not entered"}</span>
              </li>
            ))}
          </ul>
          {remaining.length > 1 && (
            <button onClick={() => setSelected(new Set(remaining.map((m) => m.id)))} className="text-sm text-[#1d4ed8] hover:underline">
              Select all remaining members
            </button>
          )}
          <button
            onClick={confirmEntry}
            disabled={pending || selected.size === 0}
            className="w-full rounded-md bg-[#0f2a52] px-4 py-3 text-sm font-medium text-white disabled:opacity-50"
          >
            {pending ? "Saving…" : `Confirm entry${selected.size ? ` (${selected.size})` : ""}`}
          </button>
          {confirm && confirm.result !== "confirmed" && (
            <p role="alert" className="text-sm text-red-700">
              {MESSAGES[confirm.result]?.text ?? "Could not confirm entry. Scan the pass again."}
            </p>
          )}
        </div>
      )}

      {scan && <button onClick={reset} className="w-full rounded-md border border-slate-300 px-4 py-2 text-sm">Scan next pass</button>}
    </div>
  );
}

function ResultBanner({ tone, text }: { tone: "ok" | "warn" | "bad"; text: string }) {
  const Icon = tone === "ok" ? CheckCircle2 : tone === "warn" ? AlertTriangle : XCircle;
  const cls = tone === "ok" ? "bg-green-50 text-green-800" : tone === "warn" ? "bg-amber-50 text-amber-800" : "bg-red-50 text-red-800";
  return (
    <div role="status" className={`flex items-start gap-2 rounded-md p-3 text-sm ${cls}`}>
      <Icon size={18} className="mt-0.5 shrink-0" /> <span>{text}</span>
    </div>
  );
}
