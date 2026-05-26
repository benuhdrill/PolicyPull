"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Phone, Send, Loader2, CheckCircle2, XCircle,
  Clock, AlertCircle, RefreshCw, Download,
} from "lucide-react";
import { cn } from "@/lib/utils";

type FaxStatus = "queued" | "sending" | "sent" | "failed" | "not_sent";

interface FaxSendPanelProps {
  submissionId: string;
  carrierName: string;
  carrierFaxNumber?: string | null;
  currentFaxStatus?: string | null;
  currentFaxNumber?: string | null;
  faxedAt?: string | null;
  formStatus: string;
  onFaxSent?: () => void;
  onDownload?: () => void;
}

export function FaxSendPanel({
  submissionId,
  carrierName,
  carrierFaxNumber,
  currentFaxStatus,
  currentFaxNumber,
  faxedAt,
  formStatus,
  onFaxSent,
  onDownload,
}: FaxSendPanelProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [faxNumber, setFaxNumber] = useState(carrierFaxNumber ?? "");
  const [sending, setSending] = useState(false);
  const [polling, setPolling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState<FaxStatus | null>(
    currentFaxStatus as FaxStatus | null
  );
  const [liveAt, setLiveAt] = useState<string | null>(faxedAt ?? null);

  const isApproved = formStatus === "APPROVED" || formStatus === "SUBMITTED";
  const hasBeenFaxed = liveStatus && liveStatus !== "not_sent";

  async function handleSendFax() {
    if (!faxNumber.trim()) return;
    setSending(true);
    setError(null);

    try {
      const res = await fetch(`/api/forms/${submissionId}/fax`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ faxNumber: faxNumber.trim() }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Fax send failed");
      }

      setLiveStatus(data.status as FaxStatus);
      setLiveAt(new Date().toISOString());
      setDialogOpen(false);
      onFaxSent?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Fax send failed");
    } finally {
      setSending(false);
    }
  }

  async function handlePollStatus() {
    setPolling(true);
    try {
      const res = await fetch(`/api/forms/${submissionId}/fax`);
      const data = await res.json();
      if (res.ok) {
        setLiveStatus(data.status as FaxStatus);
        if (data.faxedAt) setLiveAt(data.faxedAt);
      }
    } catch {}
    setPolling(false);
  }

  return (
    <div className="rounded-xl border border-gray-100 bg-white p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50">
            <Phone className="h-4 w-4 text-blue-600" />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-900">Fax to Carrier</p>
            <p className="text-xs text-gray-500">{carrierName}</p>
          </div>
        </div>

        {hasBeenFaxed && (
          <Button
            variant="ghost"
            size="sm"
            onClick={handlePollStatus}
            disabled={polling}
            className="text-gray-400 hover:text-gray-600"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", polling && "animate-spin")} />
          </Button>
        )}
      </div>

      {/* Status display */}
      {hasBeenFaxed ? (
        <FaxStatusBadge status={liveStatus!} faxedAt={liveAt} faxNumber={currentFaxNumber} />
      ) : (
        <div className="rounded-lg bg-gray-50 border border-gray-100 px-3 py-2">
          <p className="text-xs text-gray-500">
            {carrierFaxNumber
              ? `Carrier fax on file: ${formatPhoneDisplay(carrierFaxNumber)}`
              : "No fax number on file — you can enter one when sending."}
          </p>
        </div>
      )}

      {/* Action buttons */}
      <div className="flex gap-2">
        {onDownload && (
          <Button
            variant="outline"
            size="sm"
            onClick={onDownload}
            className="flex-1 text-xs"
          >
            <Download className="h-3.5 w-3.5" /> Download PDF
          </Button>
        )}

        {isApproved && (
          <Button
            size="sm"
            onClick={() => setDialogOpen(true)}
            disabled={!isApproved}
            className={cn("flex-1 text-xs", hasBeenFaxed && "bg-amber-600 hover:bg-amber-700")}
          >
            <Send className="h-3.5 w-3.5" />
            {hasBeenFaxed ? "Re-send Fax" : "Send Fax"}
          </Button>
        )}

        {!isApproved && (
          <div className="flex-1 flex items-center gap-1.5 text-xs text-amber-600 bg-amber-50 rounded-lg px-3 py-2 border border-amber-100">
            <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" />
            Form must be approved before faxing
          </div>
        )}
      </div>

      {/* Send dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Send className="h-4 w-4 text-blue-600" /> Send Fax to {carrierName}
            </DialogTitle>
            <DialogDescription>
              The filled surrender form will be faxed directly to the carrier.
              Review the fax number below before sending.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="fax-number">Carrier Fax Number</Label>
              <Input
                id="fax-number"
                value={faxNumber}
                onChange={(e) => setFaxNumber(e.target.value)}
                placeholder="e.g. 800-555-1234"
                type="tel"
              />
              <p className="text-xs text-gray-400">
                US fax numbers only. 10-digit or E.164 format.
              </p>
            </div>

            {error && (
              <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                <XCircle className="h-4 w-4 flex-shrink-0" /> {error}
              </div>
            )}

            <div className="rounded-lg bg-amber-50 border border-amber-100 px-3 py-2">
              <p className="text-xs text-amber-800 font-medium">Before sending</p>
              <p className="text-xs text-amber-700 mt-0.5">
                Confirm the form has been reviewed and the client signature captured.
                This action cannot be undone.
              </p>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={sending}>
              Cancel
            </Button>
            <Button
              onClick={handleSendFax}
              disabled={!faxNumber.trim() || sending}
            >
              {sending ? (
                <><Loader2 className="h-4 w-4 animate-spin" /> Sending...</>
              ) : (
                <><Send className="h-4 w-4" /> Send Fax</>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Status badge sub-component ───────────────────────────────────────────────

function FaxStatusBadge({
  status,
  faxedAt,
  faxNumber,
}: {
  status: FaxStatus;
  faxedAt: string | null;
  faxNumber?: string | null;
}) {
  const config = {
    queued:  { icon: Clock,         color: "text-amber-600",  bg: "bg-amber-50 border-amber-100",  label: "Queued"  },
    sending: { icon: Loader2,       color: "text-blue-600",   bg: "bg-blue-50 border-blue-100",    label: "Sending" },
    sent:    { icon: CheckCircle2,  color: "text-emerald-600",bg: "bg-emerald-50 border-emerald-100", label: "Sent" },
    failed:  { icon: XCircle,       color: "text-red-600",    bg: "bg-red-50 border-red-100",      label: "Failed"  },
    not_sent:{ icon: AlertCircle,   color: "text-gray-500",   bg: "bg-gray-50 border-gray-100",    label: "Not sent"},
  }[status] ?? { icon: AlertCircle, color: "text-gray-500", bg: "bg-gray-50 border-gray-100", label: status };

  const Icon = config.icon;

  return (
    <div className={cn("flex items-center gap-2 rounded-lg border px-3 py-2", config.bg)}>
      <Icon className={cn("h-4 w-4 flex-shrink-0", config.color, status === "sending" && "animate-spin")} />
      <div className="flex-1 min-w-0">
        <p className={cn("text-xs font-medium", config.color)}>{config.label}</p>
        {faxNumber && (
          <p className="text-xs text-gray-500 truncate">{formatPhoneDisplay(faxNumber)}</p>
        )}
      </div>
      {faxedAt && (
        <p className="text-xs text-gray-400 flex-shrink-0">
          {new Date(faxedAt).toLocaleString(undefined, {
            month: "short", day: "numeric",
            hour: "numeric", minute: "2-digit",
          })}
        </p>
      )}
    </div>
  );
}

function formatPhoneDisplay(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 11 && digits.startsWith("1")) {
    return `+1 (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
  }
  return phone;
}
