"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FormSubmissionSummary } from "@/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/utils";
import {
  CheckCircle2, FileText, Loader2, Wand2, Download, Eye,
} from "lucide-react";
import { FormAutofillModal } from "./FormAutofillModal";
import { FaxSendPanel } from "./FaxSendPanel";

const STATUS_CONFIG = {
  DRAFT: { label: "Draft", variant: "secondary" as const },
  PENDING_REVIEW: { label: "Pending Review", variant: "warning" as const },
  APPROVED: { label: "Approved", variant: "success" as const },
  SUBMITTED: { label: "Submitted", variant: "purple" as const },
  REJECTED: { label: "Rejected", variant: "destructive" as const },
};

interface Props {
  caseId: string;
  carrierId: string | null;
  submissions: FormSubmissionSummary[];
  canApprove: boolean;
}

export function FormSubmissionPanel({ caseId, carrierId, submissions, canApprove }: Props) {
  const router = useRouter();
  const [showAutofill, setShowAutofill] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);

  async function handleApproveForm(submissionId: string) {
    setApprovingId(submissionId);
    try {
      await fetch(`/api/forms/${submissionId}/approve`, { method: "POST" });
      router.refresh();
    } finally {
      setApprovingId(null);
    }
  }

  async function handleExport(submissionId: string, caseNumber?: string) {
    setExportingId(submissionId);
    try {
      const res = await fetch(`/api/forms/${submissionId}/export`);
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `surrender-form-${caseNumber ?? submissionId}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExportingId(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* Generate new form */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Carrier Forms</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              AI-assisted autofill from uploaded documents and client data
            </p>
          </div>
          <Button size="sm" onClick={() => setShowAutofill(true)}>
            <Wand2 className="h-4 w-4" /> Generate Form
          </Button>
        </div>

        {submissions.length === 0 ? (
          <div className="rounded-lg border-2 border-dashed border-gray-200 py-10 text-center">
            <FileText className="mx-auto h-8 w-8 text-gray-200" />
            <p className="mt-2 text-sm text-gray-400">No forms generated yet</p>
            <button
              onClick={() => setShowAutofill(true)}
              className="mt-2 text-xs text-blue-600 hover:underline font-medium"
            >
              Generate surrender form →
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {submissions.map((sub) => {
              const config = STATUS_CONFIG[sub.status] ?? STATUS_CONFIG.DRAFT;
              const showFaxPanel = sub.status === "APPROVED" || sub.status === "SUBMITTED";

              return (
                <div key={sub.id} className="rounded-xl border border-gray-100 overflow-hidden">
                  {/* Form header row */}
                  <div className="flex items-center gap-4 bg-gray-50/50 p-4">
                    <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-blue-50">
                      <FileText className="h-5 w-5 text-blue-500" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-gray-900">{sub.carrierFormName}</span>
                        <Badge variant={config.variant}>{config.label}</Badge>
                      </div>
                      <p className="text-xs text-gray-400 mt-0.5">
                        {sub.carrierName} · Created {formatDateTime(sub.createdAt)}
                      </p>
                      {sub.approvedByName && (
                        <p className="text-xs text-emerald-600 mt-0.5">
                          ✓ Approved by {sub.approvedByName}
                          {sub.approvedAt ? ` on ${formatDateTime(sub.approvedAt)}` : ""}
                        </p>
                      )}
                    </div>

                    {/* Action buttons */}
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <Button variant="ghost" size="icon-sm" title="Preview PDF" asChild>
                        <a href={`/api/forms/${sub.id}/export`} target="_blank" rel="noopener noreferrer">
                          <Eye className="h-3.5 w-3.5" />
                        </a>
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        title="Download PDF"
                        onClick={() => handleExport(sub.id)}
                        disabled={exportingId === sub.id}
                      >
                        {exportingId === sub.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Download className="h-3.5 w-3.5" />
                        )}
                      </Button>
                      {canApprove && sub.status === "PENDING_REVIEW" && (
                        <Button
                          size="sm"
                          variant="success"
                          onClick={() => handleApproveForm(sub.id)}
                          disabled={approvingId === sub.id}
                        >
                          {approvingId === sub.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          Approve
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Fax panel — shows for APPROVED and SUBMITTED forms */}
                  {showFaxPanel && (
                    <div className="p-4 border-t border-gray-100">
                      <FaxSendPanel
                        submissionId={sub.id}
                        carrierName={sub.carrierName}
                        carrierFaxNumber={sub.carrierFaxNumber}
                        currentFaxStatus={sub.faxStatus}
                        currentFaxNumber={sub.faxNumber}
                        faxedAt={sub.faxedAt}
                        formStatus={sub.status}
                        onFaxSent={() => router.refresh()}
                        onDownload={() => handleExport(sub.id)}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showAutofill && (
        <FormAutofillModal
          caseId={caseId}
          carrierId={carrierId}
          onClose={() => setShowAutofill(false)}
          onSuccess={() => {
            setShowAutofill(false);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
