"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { useDropzone } from "react-dropzone";
import { Header } from "@/components/layout/Header";
import { TemplatePDFMapper } from "@/components/templates/TemplatePDFMapper";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { TemplateFieldDefinition } from "@/types/templates";
import {
  Loader2, ChevronRight, AlertCircle, CheckCircle2,
  CloudUpload, FileText, RotateCcw, ArrowLeft,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface TemplateDetail {
  id: string;
  name: string;
  version: string;
  pdfType: "FLAT" | "INTERACTIVE";
  pdfTemplateS3Key: string | null;
  templateJson: string;
  carrier: { id: string; name: string };
}

type EditStep = "configure" | "pdf" | "map" | "save";

export default function EditTemplatePage() {
  const router = useRouter();
  const params = useParams();
  const templateId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [template, setTemplate] = useState<TemplateDetail | null>(null);
  const [step, setStep] = useState<EditStep>("configure");

  // Form fields
  const [templateName, setTemplateName] = useState("");
  const [templateVersion, setTemplateVersion] = useState("");
  const [pdfType, setPdfType] = useState<"FLAT" | "INTERACTIVE">("FLAT");
  const [fields, setFields] = useState<TemplateFieldDefinition[]>([]);
  const [acroFieldNames, setAcroFieldNames] = useState<string[]>([]);

  // PDF replacement
  const [replacePdf, setReplacePdf] = useState(false);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [newS3Key, setNewS3Key] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load existing template
  useEffect(() => {
    fetch(`/api/templates/${templateId}`)
      .then((r) => r.json())
      .then(({ data }) => {
        setTemplate(data);
        setTemplateName(data.name);
        setTemplateVersion(data.version);
        setPdfType(data.pdfType);
        try {
          const parsed = JSON.parse(data.templateJson);
          setFields(Array.isArray(parsed) ? parsed : []);
        } catch {}
      })
      .catch(() => setError("Failed to load template"))
      .finally(() => setLoading(false));
  }, [templateId]);

  const onDrop = useCallback((accepted: File[]) => {
    if (accepted[0]) {
      setPdfFile(accepted[0]);
      setPdfPreviewUrl(URL.createObjectURL(accepted[0]));
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "application/pdf": [] },
    multiple: false,
  });

  async function handleUploadNewPdf() {
    if (!pdfFile) return;
    setUploading(true);
    setError(null);

    try {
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

      await fetch(uploadUrl, {
        method: "PUT",
        body: pdfFile,
        headers: { "Content-Type": "application/pdf" },
      });

      setNewS3Key(s3Key);

      // Detect AcroForm fields
      const detectRes = await fetch("/api/templates/detect-fields", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ s3Key }),
      });
      if (detectRes.ok) {
        const { fields: detected, pdfType: detectedType } = await detectRes.json();
        if (detected?.length > 0) {
          setAcroFieldNames(detected);
          setPdfType("INTERACTIVE");
        } else {
          setPdfType("FLAT");
        }
      }

      // Clear existing field mappings when PDF changes
      setFields([]);
      setStep("map");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleSave() {
    setSaving(true);
    setError(null);

    try {
      const body: Record<string, unknown> = {
        name: templateName,
        version: templateVersion,
        pdfType,
        templateJson: JSON.stringify(fields),
      };

      if (newS3Key) {
        body.pdfTemplateS3Key = newS3Key;
      }

      const res = await fetch(`/api/templates/${templateId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error ?? "Save failed");
      }

      router.push("/dashboard/templates");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col h-full overflow-hidden">
        <Header title="Edit Template" subtitle="Loading..." />
        <main className="flex-1 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-gray-300" />
        </main>
      </div>
    );
  }

  if (!template) {
    return (
      <div className="flex flex-col h-full overflow-hidden">
        <Header title="Edit Template" />
        <main className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <AlertCircle className="h-12 w-12 text-red-300 mx-auto mb-3" />
            <p className="text-gray-600">Template not found</p>
            <Button variant="outline" className="mt-4" onClick={() => router.push("/dashboard/templates")}>
              Back to Templates
            </Button>
          </div>
        </main>
      </div>
    );
  }

  // Determine preview URL — use new PDF if uploaded, otherwise we can't show the old one
  // without fetching a presigned URL (keep it simple here)
  const activePdfUrl = pdfPreviewUrl;

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <Header
        title={`Edit: ${template.name}`}
        subtitle={`${template.carrier.name} · ${template.version}`}
      />

      <main className="flex-1 overflow-y-auto p-6">
        <div className="max-w-5xl mx-auto space-y-6">
          <Button
            variant="ghost"
            size="sm"
            className="text-gray-500"
            onClick={() => router.push("/dashboard/templates")}
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Templates
          </Button>

          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <AlertCircle className="h-4 w-4" /> {error}
            </div>
          )}

          {/* Step: Configure basics */}
          {step === "configure" && (
            <Card className="max-w-xl">
              <CardHeader>
                <CardTitle>Template Settings</CardTitle>
                <CardDescription>
                  Update the name, version, and field mappings for this form.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Form Name</Label>
                  <Input
                    value={templateName}
                    onChange={(e) => setTemplateName(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Version</Label>
                  <Input
                    value={templateVersion}
                    onChange={(e) => setTemplateVersion(e.target.value)}
                    placeholder="e.g. 2025.1"
                  />
                </div>

                <div className="rounded-lg bg-blue-50 border border-blue-100 px-3 py-2">
                  <p className="text-xs font-medium text-blue-800">
                    Current PDF Type: {pdfType === "INTERACTIVE" ? "Interactive (AcroForm)" : "Flat / Scanned"}
                  </p>
                  <p className="text-xs text-blue-700 mt-0.5">
                    {fields.length} field{fields.length !== 1 ? "s" : ""} currently mapped
                  </p>
                </div>

                <div className="flex flex-col gap-2 pt-2">
                  <Button onClick={() => setStep("map")} disabled={!templateName}>
                    Edit Field Mappings <ChevronRight className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => { setReplacePdf(true); setStep("pdf"); }}
                  >
                    <RotateCcw className="h-4 w-4" /> Replace PDF (carrier updated their form)
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Step: Upload new PDF */}
          {step === "pdf" && (
            <Card className="max-w-xl">
              <CardHeader>
                <CardTitle>Upload Replacement PDF</CardTitle>
                <CardDescription>
                  Upload the new blank form from {template.carrier.name}.
                  Existing field mappings will be cleared so you can re-map to the new layout.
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
                    <p className="text-sm font-medium text-gray-700">Drop new PDF here</p>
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

                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setStep("configure")} className="flex-1">
                    Back
                  </Button>
                  <Button
                    className="flex-1"
                    onClick={handleUploadNewPdf}
                    disabled={!pdfFile || uploading}
                  >
                    {uploading ? (
                      <><Loader2 className="h-4 w-4 animate-spin" /> Uploading...</>
                    ) : (
                      <>Upload & Re-map <ChevronRight className="h-4 w-4" /></>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Step: Map fields */}
          {step === "map" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-gray-900">{templateName}</h2>
                  <p className="text-xs text-gray-500">
                    {pdfType === "FLAT"
                      ? "Draw boxes over fields to map them"
                      : "Map each detected field to a data source"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setStep(replacePdf ? "pdf" : "configure")}
                  >
                    Back
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => setStep("save")}
                    disabled={fields.length === 0}
                  >
                    Review ({fields.length} fields) <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {activePdfUrl ? (
                <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 h-[calc(100vh-300px)]">
                  <TemplatePDFMapper
                    pdfUrl={activePdfUrl}
                    pdfType={pdfType}
                    initialFields={fields}
                    acroFieldNames={acroFieldNames}
                    onChange={setFields}
                  />
                </div>
              ) : (
                <div className="rounded-xl border border-amber-100 bg-amber-50 p-6 text-center">
                  <AlertCircle className="h-8 w-8 text-amber-400 mx-auto mb-2" />
                  <p className="text-sm font-medium text-amber-800">No PDF preview available</p>
                  <p className="text-xs text-amber-700 mt-1">
                    To visually re-map fields, upload a new PDF first.
                    For interactive PDFs you can still map fields by name.
                  </p>
                  {pdfType === "INTERACTIVE" && acroFieldNames.length > 0 && (
                    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 h-[calc(100vh-400px)] mt-4">
                      <TemplatePDFMapper
                        pdfUrl=""
                        pdfType="INTERACTIVE"
                        initialFields={fields}
                        acroFieldNames={acroFieldNames}
                        onChange={setFields}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Step: Review & Save */}
          {step === "save" && (
            <Card className="max-w-xl">
              <CardHeader>
                <CardTitle>Review & Save Changes</CardTitle>
                <CardDescription>
                  These changes will apply to all future form fills for {template.carrier.name}.
                  In-progress forms will not be affected.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-xl bg-gray-50 border border-gray-100 p-4 space-y-2">
                  {[
                    ["Template Name", templateName],
                    ["Version", templateVersion],
                    ["PDF Type", pdfType === "INTERACTIVE" ? "Interactive (AcroForm)" : "Flat / Scanned"],
                    ["Mapped Fields", `${fields.length} fields`],
                    ["PDF", newS3Key ? "New PDF uploaded" : "Existing PDF retained"],
                  ].map(([label, value]) => (
                    <div key={label} className="flex gap-4 text-sm">
                      <dt className="w-36 text-gray-500 flex-shrink-0">{label}</dt>
                      <dd className="font-medium text-gray-900">{value}</dd>
                    </div>
                  ))}
                </div>

                <div className="max-h-48 overflow-y-auto space-y-1.5">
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
                    Save Changes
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
