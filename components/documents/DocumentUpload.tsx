"use client";

import { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Upload,
  File,
  CheckCircle2,
  AlertCircle,
  X,
  CloudUpload,
} from "lucide-react";
import { cn, formatFileSize } from "@/lib/utils";
import { DocumentType } from "@/types";

const ALLOWED_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/jpg", "image/tiff", "image/webp"];
const MAX_SIZE = 25 * 1024 * 1024; // 25MB

const DOC_TYPES: { value: DocumentType; label: string }[] = [
  { value: "POLICY_STATEMENT", label: "Policy Statement" },
  { value: "VOIDED_CHECK", label: "Voided Check" },
  { value: "AUTH_FORM", label: "Signed Authorization Form" },
  { value: "ID_DOCUMENT", label: "ID Document" },
  { value: "BENEFICIARY_FORM", label: "Beneficiary Form" },
  { value: "SURRENDER_FORM", label: "Surrender Form" },
  { value: "OTHER", label: "Other" },
];

interface Props {
  caseId: string;
  onSuccess?: () => void;
}

type UploadState = "idle" | "uploading" | "success" | "error";

export function DocumentUpload({ caseId, onSuccess }: Props) {
  const [docType, setDocType] = useState<DocumentType>("POLICY_STATEMENT");
  const [file, setFile] = useState<File | null>(null);
  const [uploadState, setUploadState] = useState<UploadState>("idle");
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const onDrop = useCallback((accepted: File[], rejected: unknown[]) => {
    if (rejected.length > 0) {
      setErrorMsg("File type not allowed or file is too large (max 25MB).");
      return;
    }
    if (accepted[0]) {
      setFile(accepted[0]);
      setErrorMsg(null);
      setUploadState("idle");
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "application/pdf": [], "image/*": [".png", ".jpg", ".jpeg", ".tiff", ".webp"] },
    maxSize: MAX_SIZE,
    multiple: false,
  });

  async function handleUpload() {
    if (!file) return;
    setUploadState("uploading");
    setProgress(10);
    setErrorMsg(null);

    try {
      // Step 1: Get presigned upload URL
      const urlRes = await fetch("/api/documents/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caseId,
          fileName: file.name,
          contentType: file.type,
          fileSize: file.size,
          docType,
        }),
      });
      if (!urlRes.ok) throw new Error("Failed to get upload URL");
      const { uploadUrl, s3Key } = await urlRes.json();
      setProgress(30);

      // Step 2: Upload directly to S3 with presigned URL
      const uploadRes = await fetch(uploadUrl, {
        method: "PUT",
        body: file,
        headers: { "Content-Type": file.type },
      });
      if (!uploadRes.ok) throw new Error("S3 upload failed");
      setProgress(70);

      // Step 3: Register document in database
      const regRes = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caseId,
          s3Key,
          fileName: file.name,
          fileSize: file.size,
          mimeType: file.type,
          docType,
        }),
      });
      if (!regRes.ok) throw new Error("Failed to register document");
      setProgress(100);

      setUploadState("success");
      setTimeout(() => {
        onSuccess?.();
      }, 800);
    } catch (err) {
      setUploadState("error");
      setErrorMsg(err instanceof Error ? err.message : "Upload failed");
    }
  }

  return (
    <div className="space-y-4">
      {/* Document type selector */}
      <div className="space-y-1.5">
        <Label>Document Type</Label>
        <Select value={docType} onValueChange={(v) => setDocType(v as DocumentType)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DOC_TYPES.map((t) => (
              <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Drop zone */}
      {!file ? (
        <div
          {...getRootProps()}
          className={cn(
            "flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center cursor-pointer transition-colors",
            isDragActive
              ? "border-blue-400 bg-blue-50"
              : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
          )}
        >
          <input {...getInputProps()} />
          <CloudUpload className={cn("h-10 w-10 mb-3", isDragActive ? "text-blue-500" : "text-gray-300")} />
          <p className="text-sm font-medium text-gray-700">
            {isDragActive ? "Drop file here" : "Drag & drop or click to upload"}
          </p>
          <p className="mt-1 text-xs text-gray-400">PDF, PNG, JPG, TIFF — max 25MB</p>
        </div>
      ) : (
        <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white border border-gray-200">
              <File className="h-5 w-5 text-blue-500" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-900 truncate">{file.name}</p>
              <p className="text-xs text-gray-400">{formatFileSize(file.size)}</p>
            </div>
            {uploadState === "idle" && (
              <button
                onClick={() => setFile(null)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {uploadState === "uploading" && (
            <div className="mt-3 space-y-1.5">
              <Progress value={progress} className="h-1.5" />
              <p className="text-xs text-gray-500">Uploading securely... {progress}%</p>
            </div>
          )}

          {uploadState === "success" && (
            <div className="mt-3 flex items-center gap-2 text-emerald-600 text-sm">
              <CheckCircle2 className="h-4 w-4" />
              Upload complete! Processing OCR...
            </div>
          )}
        </div>
      )}

      {/* Error */}
      {errorMsg && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 border border-red-100 px-3 py-2.5 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 flex-shrink-0" />
          {errorMsg}
        </div>
      )}

      {/* Upload button */}
      {file && uploadState === "idle" && (
        <Button className="w-full" onClick={handleUpload}>
          <Upload className="h-4 w-4" />
          Upload {file.name}
        </Button>
      )}
    </div>
  );
}

// Progress bar component (shadcn-style)
function Progress({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn("relative h-2 w-full overflow-hidden rounded-full bg-gray-200", className)}>
      <div
        className="h-full bg-blue-500 transition-all duration-300 rounded-full"
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}
