"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { useDropzone } from "react-dropzone";
import { Header } from "@/components/layout/Header";
import { TemplatePDFMapper } from "@/components/templates/TemplatePDFMapper";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { TemplateFieldDefinition } from "@/types/templates";
import {
  Upload, FileText, Loader2, ChevronRight, AlertCircle,
  CheckCircle2, CloudUpload, Layers,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Step = "upload" | "configure" | "map" | "save";

interface CarrierOption {
  id: string;
  name: string;
}

export default function NewTemplatePage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("upload");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [pdfType, setPdfType] = useState<"FLAT" | "INTERACTIVE">("FLAT");
  const [uploading, setUploading] = useState(false);
  const [uploadedS3Key, setUploadedS3Key] = useState<string | null>(null);
  const [carriers, setCarriers] = useState<CarrierOption[]>([]);
  const [carrierId, setCarrierId] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [templateVersion, setTemplateVersion] = useState("2024.1");
  const [fields, setFields] = useState<TemplateFieldDefinition[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [acroFieldNames, setAcroFieldNames] = useState<string[]>([]);

  // Load carriers on mount
  useState(() => {
    fetch("/api/carriers")
      .then((r) => r.json())
      .then((data) => setCarriers(data.data ?? data))
      .catch(console.error);
  });

  const onDrop = useCallback((accepted: File[]) => {
    if (accepted[0]) {
      setPdfFile(accepted[0]);
      // Create object URL for preview
      const url = URL.createObjectURL(accepted[0]);
      setPdfPreviewUrl(url);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "application/pdf": [] },
    multiple: false,
  });

  async function handleUpload() {
    if (!pdfFile) return;
    setUploading(true);
    setError(null);

    try {
      // Get a presigned S3 URL for the template PDF
      const res = await fetch("/api/templates/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: pdfFile.name,
          fileSize: pdfFile.size,
          contentType: "application/pdf",
        }),
      });
      if (!res.ok) throw new Error("Failed to get upload URL");
      const { uploadUrl, s3Key } = await res.json();

      // Upload to S3
      await fetch(uploadUrl, {
        method: "PUT",
        body: pdfFile,
        headers: { "Content-Type": "application/pdf" },
      });

      setUploadedS3Key(s3Key);

      // If the PDF has AcroForm fields, detect them
      const detectRes = await fetch("/api/templates/detect-fields", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ s3Key }),
      });
      if (detectRes.ok) {
        const { fields: detectedFields, pdfType: detectedType } = await detectRes.json();
        if (detectedFields?.length > 0) {
          setAcroFieldNames(detectedFields);
          setPdfType("INTERACTIVE");
        } else {
          setPdfType("FLAT");
        }
      }

      setStep("configure");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleSave() {
    if (!carrierId || !templateName || !uploadedS3Key) return;
    setSaving(true);
    setError(null);

    try {
      const res = await fetch("/api/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          carrierId,
          name: templateName,
          version: templateVersion,
          pdfType,
          pdfTemplateS3Key: uploadedS3Key,
          templateJson: JSON.stringify(fields),
          description: `${templateName} - ${templateVersion}`,
        }),
      });
      if (!res.ok) {
        const body = await res.json();
        throw new Error(body.error ?? "Save failed");
      }
      router.push("/dashboard/templates");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  const steps: { id: Step; label: string }[] = [
    { id: "upload", label: "Upload PDF" },
    { id: "configure", label: "Configure" },
    { id: "map", label: "Map Fields" },
    { id: "save", label: "Save" },
  ];

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <Header title="New Form Template" subtitle="Map a carrier surrender form to client data" />

      <main className="flex-1 overflow-y-auto p-6">
        <div className="max-w-5xl mx-auto">
          {/* Step indicator */}
          <div className="flex items-center gap-2 mb-6">
            {steps.map((s, i) => {
              const isDone = steps.findIndex((x) => x.id === step) > i;
              const isActive = s.id === step;
              return (
                <div key={s.id} className="flex items-center gap-2">
                  <div className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold",
                    isDone ? "bg-emerald-500 text-white" :
                    isActive ? "bg-blue-600 text-white" :
                    "bg-gray-100 text-gray-400"
                  )}>
                    {isDone ? "✓" : i + 1}
                  </div>
                  <span className={cn("text-sm", isActive ? "font-medium text-gray-900" : "text-gray-400")}>
                    {s.label}
                  </span>
                  {i < steps.length - 1 && (
                    <ChevronRight className="h-4 w-4 text-gray-300" />
                  )}
                </div>
              );
            })}
          </div>

          {error && (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <AlertCircle className="h-4 w-4" /> {error}
            </div>
          )}

          {/* Step 1: Upload PDF */}
          {step === "upload" && (
            <Card className="max-w-xl mx-auto">
              <CardHeader>
                <CardTitle>Upload Carrier Form PDF</CardTitle>
                <CardDescription>
                  Upload the blank surrender/cancellation form from the carrier.
                  We'll detect if it has fillable fields automatically.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {!pdfFile ? (
                  <div
                    {...getRootProps()}
                    className={cn(
                      "flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-10 text-center cursor-pointer transition-colors",
                      isDragActive ? "border-blue-400 bg-blue-50" : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
                    )}
                  >
                    <input {...getInputProps()} />
                    <CloudUpload className={cn("h-12 w-12 mb-3", isDragActive ? "text-blue-400" : "text-gray-300")} />
                    <p className="text-sm font-medium text-gray-700">Drop carrier PDF here</p>
                    <p className="text-xs text-gray-400 mt-1">PDF only · Blank carrier form</p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 flex items-center gap-3">
                    <FileText className="h-8 w-8 text-blue-500 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{pdfFile.name}</p>
                      <p className="text-xs text-gray-400">{(pdfFile.size / 1024).toFixed(0)} KB</p>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => { setPdfFile(null); setPdfPreviewUrl(null); }}>
                      Change
                    </Button>
                  </div>
                )}

                <Button
                  className="w-full"
                  onClick={handleUpload}
                  disabled={!pdfFile || uploading}
                >
                  {uploading ? (
                    <><Loader2 className="h-4 w-4 animate-spin" /> Uploading & detecting fields...</>
                  ) : (
                    <><Upload className="h-4 w-4" /> Upload & Continue</>
                  )}
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Step 2: Configure */}
          {step === "configure" && (
            <Card className="max-w-xl mx-auto">
              <CardHeader>
                <CardTitle>Configure Template</CardTitle>
                <CardDescription>
                  Name this template and assign it to a carrier.
                  {pdfType === "INTERACTIVE" ? (
                    <span className="ml-1 text-emerald-600 font-medium">✓ Interactive PDF detected — {acroFieldNames.length} fillable fields found</span>
                  ) : (
                    <span className="ml-1 text-blue-600 font-medium">Flat PDF — you'll draw boxes on each field</span>
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Carrier *</Label>
                  <Select value={carrierId} onValueChange={setCarrierId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select the carrier this form belongs to" />
                    </SelectTrigger>
                    <SelectContent>
                      {carriers.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Form Name *</Label>
                  <Input
                    value={templateName}
                    onChange={(e) => setTemplateName(e.target.value)}
                    placeholder="e.g. Nationwide Surrender Request Form"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Version</Label>
                  <Input
                    value={templateVersion}
                    onChange={(e) => setTemplateVersion(e.target.value)}
                    placeholder="e.g. 2024.1"
                  />
                </div>

                <div className="rounded-lg bg-amber-50 border border-amber-100 p-3">
                  <p className="text-xs font-medium text-amber-800">PDF Type: {pdfType === "INTERACTIVE" ? "Interactive (AcroForm)" : "Flat / Scanned"}</p>
                  <p className="text-xs text-amber-600 mt-0.5">
                    {pdfType === "INTERACTIVE"
                      ? "The next step will ask you to map each detected field to the correct data source."
                      : "The next step will let you draw boxes over each field on the PDF to tell the system where to place each piece of data."
                    }
                  </p>
                </div>

                <div className="flex justify-between pt-2">
                  <Button variant="outline" onClick={() => setStep("upload")}>Back</Button>
                  <Button
                    onClick={() => setStep("map")}
                    disabled={!carrierId || !templateName}
                  >
                    Next: Map Fields <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Step 3: Map Fields */}
          {step === "map" && pdfPreviewUrl && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-gray-900">{templateName}</h2>
                  <p className="text-xs text-gray-500">
                    {pdfType === "FLAT"
                      ? "Click and drag on the PDF to draw a box over each field that needs to be filled"
                      : "Map each detected PDF field to the correct data source"
                    }
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => setStep("configure")}>Back</Button>
                  <Button
                    size="sm"
                    onClick={() => setStep("save")}
                    disabled={fields.length === 0}
                  >
                    Next: Review ({fields.length} fields) <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 h-[calc(100vh-300px)]">
                <TemplatePDFMapper
                  pdfUrl={pdfPreviewUrl}
                  pdfType={pdfType}
                  initialFields={fields}
                  acroFieldNames={acroFieldNames}
                  onChange={setFields}
                />
              </div>
            </div>
          )}

          {/* Step 4: Review & Save */}
          {step === "save" && (
            <Card className="max-w-xl mx-auto">
              <CardHeader>
                <CardTitle>Review & Save Template</CardTitle>
                <CardDescription>
                  Review the field mappings before saving. This template will be available for all agents.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-xl bg-gray-50 border border-gray-100 p-4 space-y-2">
                  {[
                    ["Template Name", templateName],
                    ["PDF Type", pdfType === "INTERACTIVE" ? "Interactive (AcroForm)" : "Flat / Scanned"],
                    ["Version", templateVersion],
                    ["Mapped Fields", `${fields.length} fields`],
                  ].map(([label, value]) => (
                    <div key={label} className="flex gap-4 text-sm">
                      <dt className="w-32 text-gray-500 flex-shrink-0">{label}</dt>
                      <dd className="font-medium text-gray-900">{value}</dd>
                    </div>
                  ))}
                </div>

                <div className="max-h-64 overflow-y-auto space-y-1.5">
                  {fields.map((f) => (
                    <div key={f.id} className="flex items-center gap-2 text-xs bg-gray-50 rounded-lg px-3 py-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 flex-shrink-0" />
                      <span className="font-medium text-gray-900">{f.label}</span>
                      <span className="text-gray-400">→</span>
                      <span className="text-gray-600">{f.dataSource}</span>
                      {f.pageNumber && <span className="ml-auto text-gray-300">pg {f.pageNumber}</span>}
                    </div>
                  ))}
                </div>

                <div className="flex justify-between pt-2">
                  <Button variant="outline" onClick={() => setStep("map")}>Back</Button>
                  <Button variant="success" onClick={handleSave} disabled={saving}>
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                    Save Template
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}
