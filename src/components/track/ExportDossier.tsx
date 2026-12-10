"use client";

import { useRef, useState } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { toast } from "@/components/ui/toast";
import { logError } from "@/lib/errors";
import { latestTracking } from "@/app/(site)/track/actions";

type Phase = "idle" | "fetching" | "building";

/**
 * EXPORT DOSSIER: builds the PDF dossier in the browser from the latest public tracking record and downloads it.
 * The PDF library is loaded only when someone clicks, so the tracking page stays light. One export at a time.
 */
export function ExportDossier({ trackingNumber, company }: { trackingNumber: string; company: string }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const running = useRef(false);

  async function run() {
    if (running.current) return;
    running.current = true;
    setPhase("fetching");
    try {
      // The record as it is now, not as it was when the page loaded.
      const [r, lib, doc] = await Promise.all([latestTracking(trackingNumber), import("@react-pdf/renderer"), import("./DossierPdf")]);
      if (!r.ok) {
        const m =
          r.reason === "limited" ? { title: "Too many requests. Try again shortly." }
          : r.reason === "notfound" ? { title: "Shipment not found" }
          : { title: "Export failed", description: "The tracking record couldn't be loaded. Try again." };
        toast.error(m.title, { description: "description" in m ? m.description : undefined });
        return;
      }
      setPhase("building");
      const at = new Date();
      const blob = await lib.pdf(<doc.DossierDocument t={r.t} generatedAt={at.toISOString()} company={company} siteUrl={window.location.origin} />).toBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.dossierFilename(r.t.trackingNumber, at);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      toast.success("Download ready", { description: a.download });
    } catch (e) {
      const m = logError("track.export", e, { stage: phase });
      toast.error("Export failed", { description: m.source === "network" ? m.title : "The dossier couldn't be generated. Try again." });
    } finally {
      running.current = false;
      setPhase("idle");
    }
  }

  const busy = phase !== "idle";
  return (
    <button type="button" onClick={run} disabled={busy} aria-busy={busy} className="btn btn-secondary btn-sm print:hidden">
      {busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <FileDown aria-hidden className="size-4" />}
      {phase === "fetching" ? "Exporting…" : phase === "building" ? "Preparing dossier…" : "Export dossier"}
    </button>
  );
}
