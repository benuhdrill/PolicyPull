"use client";

import { useState } from "react";
import { DocumentUpload } from "./DocumentUpload";
import { DocumentSummary, DocumentType } from "@/types";
import { formatFileSize, formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  FileText,
  Download,
  Eye,
  CheckCircle2,
  Clock,
  AlertCircle,
  Scan,
  Plus,
  Image,
} from "lucide-react";
import { useRouter } from "next/navigation";

const TYPE_LABELS: Record<DocumentType, string> = {
  POLICY_STATEMENT: "Policy Statement",
  VOIDED_CHECK: "Voided Check",
  AUTH_FORM: "Authorization Form",
  SURRENDER_FORM: "Surrender Form",
  ID_DOCUMENT: "ID Document",
  BENEFICIARY_FORM: "Beneficiary Form",
  OTHER: "Other",
};

interface Props {
  caseId: string;
  documents: DocumentSummary[];
  canUpload: boolean;
}

export function DocumentList({ caseId, documents, canUpload }: Props) {
  const router = useRouter();
  const [showUpload, setShowUpload] = useState(false);
  const [ocrLoading, setOcrLoading] = useState<string | null>(null);

  async function triggerOcr(docId: string) {
    setOcrLoading(docId);
    try {
      await fetch(`/api/documents/${docId}/ocr`, { method: "POST" });
      router.refresh();
    } finally {
      setOcrLoading(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* Upload section */}
      {canUpload && (
        <div>
          {showUpload ? (
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-gray-900">Upload Document</h3>
                <Button variant="ghost" size="sm" onClick={() => setShowUpload(false)}>Cancel</Button>
              </div>
              <DocumentUpload
                caseId={caseId}
                onSuccess={() => {
                  setShowUpload(false);
                  router.refresh();
                }}
              />
            </div>
          ) : (
            <Button
              variant="outline"
              onClick={() => setShowUpload(true)}
              className="w-full border-dashed h-16 text-gray-500 hover:text-gray-700"
            >
              <Plus className="h-4 w-4 mr-2" />
              Upload Document
            </Button>
          )}
        </div>
      )}

      {/* Document cards */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-50 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">Documents ({documents.length})</h3>
        </div>

        {documents.length === 0 ? (
          <div className="py-12 text-center">
            <FileText className="mx-auto h-8 w-8 text-gray-200" />
            <p className="mt-2 text-sm text-gray-400">No documents uploaded yet</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {documents.map((doc) => (
              <div key={doc.id} className="px-5 py-4">
                <div className="flex items-start gap-4">
                  {/* Icon */}
                  <div className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl ${
                    doc.mimeType.startsWith("image/") ? "bg-purple-50" : "bg-blue-50"
                  }`}>
                    {doc.mimeType.startsWith("image/") ? (
                      <Image className="h-5 w-5 text-purple-500" />
                    ) : (
                      <FileText className="h-5 w-5 text-blue-500" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium text-gray-900 truncate">{doc.fileName}</span>
                      <Badge variant="secondary" className="text-xs">{TYPE_LABELS[doc.type] ?? doc.type}</Badge>
                      <DocumentStatusBadge status={doc.status} />
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-xs text-gray-400">
                      <span>{formatFileSize(doc.fileSize)}</span>
                      <span>·</span>
                      <span>Uploaded {formatDate(doc.createdAt)}</span>
                      {doc.ocrConfidence != null && (
                        <>
                          <span>·</span>
                          <span className={doc.ocrConfidence >= 80 ? "text-emerald-600" : "text-amber-500"}>
                            OCR {doc.ocrConfidence.toFixed(0)}% confidence
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {doc.status === "UPLOADING" || doc.status === "PROCESSING" ? null : (
                      <>
                        {doc.ocrConfidence == null && doc.status !== "OCR_PENDING" && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            title="Run OCR"
                            onClick={() => triggerOcr(doc.id)}
                            disabled={ocrLoading === doc.id}
                          >
                            <Scan className={`h-3.5 w-3.5 ${ocrLoading === doc.id ? "animate-pulse" : ""}`} />
                          </Button>
                        )}
                        {doc.downloadUrl && (
                          <>
                            <Button variant="ghost" size="icon-sm" title="View" asChild>
                              <a href={doc.downloadUrl} target="_blank" rel="noopener noreferrer">
                                <Eye className="h-3.5 w-3.5" />
                              </a>
                            </Button>
                            <Button variant="ghost" size="icon-sm" title="Download" asChild>
                              <a href={doc.downloadUrl} download={doc.fileName}>
                                <Download className="h-3.5 w-3.5" />
                              </a>
                            </Button>
                          </>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function DocumentStatusBadge({ status }: { status: string }) {
  switch (status) {
    case "VERIFIED":
      return <Badge variant="success" className="gap-1"><CheckCircle2 className="h-3 w-3" />Verified</Badge>;
    case "OCR_COMPLETE":
      return <Badge variant="info" className="gap-1"><Scan className="h-3 w-3" />OCR Done</Badge>;
    case "OCR_PENDING":
      return <Badge variant="warning" className="gap-1"><Clock className="h-3 w-3" />OCR Pending</Badge>;
    case "UPLOADING":
    case "PROCESSING":
      return <Badge variant="secondary">Processing...</Badge>;
    case "REJECTED":
      return <Badge variant="destructive" className="gap-1"><AlertCircle className="h-3 w-3" />Rejected</Badge>;
    default:
      return <Badge variant="secondary">{status}</Badge>;
  }
}
