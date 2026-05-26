"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, AlertCircle, Loader2, Wand2, Save } from "lucide-react";
import { cn } from "@/lib/utils";

interface AutofillField {
  key: string;
  label: string;
  value: string;
  confidence: "high" | "medium" | "low" | "empty";
  source: "ocr" | "client_record" | "case_data" | "manual";
}

interface CarrierForm {
  id: string;
  name: string;
}

interface Props {
  caseId: string;
  carrierId: string | null;
  onClose: () => void;
  onSuccess: () => void;
}

const CONFIDENCE_CONFIG = {
  high: { label: "High", color: "text-emerald-600", bg: "bg-emerald-50 border-emerald-200" },
  medium: { label: "Review", color: "text-amber-600", bg: "bg-amber-50 border-amber-200" },
  low: { label: "Low", color: "text-red-500", bg: "bg-red-50 border-red-200" },
  empty: { label: "Empty", color: "text-gray-400", bg: "bg-gray-50 border-gray-200" },
};

export function FormAutofillModal({ caseId, carrierId, onClose, onSuccess }: Props) {
  const [step, setStep] = useState<"select" | "review" | "saving">("select");
  const [carrierForms, setCarrierForms] = useState<CarrierForm[]>([]);
  const [selectedFormId, setSelectedFormId] = useState<string>("");
  const [fields, setFields] = useState<AutofillField[]>([]);
  const [editedFields, setEditedFields] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (carrierId) {
      fetch(`/api/carriers/${carrierId}/forms`)
        .then((r) => r.json())
        .then(setCarrierForms)
        .catch(console.error);
    }
  }, [carrierId]);

  async function handleAutofill() {
    if (!selectedFormId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/forms/${caseId}/autofill`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ carrierFormId: selectedFormId }),
      });
      if (!res.ok) throw new Error("Autofill failed");
      const data = await res.json();
      setFields(data.fields);
      setEditedFields(Object.fromEntries(data.fields.map((f: AutofillField) => [f.key, f.value])));
      setStep("review");
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    setStep("saving");
    try {
      const res = await fetch(`/api/forms/${caseId}/save`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          carrierFormId: selectedFormId,
          fieldValues: editedFields,
        }),
      });
      if (!res.ok) throw new Error("Save failed");
      onSuccess();
    } catch (err) {
      setStep("review");
      console.error(err);
    }
  }

  const needsReviewCount = fields.filter((f) => f.confidence === "low" || f.confidence === "empty").length;

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wand2 className="h-5 w-5 text-blue-500" />
            AI Form Autofill
          </DialogTitle>
          <DialogDescription>
            Fields are pre-filled from OCR extraction and client records. Review highlighted fields before saving.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto min-h-0">
          {step === "select" && (
            <div className="space-y-4 py-2">
              <div className="space-y-1.5">
                <Label>Select Carrier Form Template</Label>
                {carrierForms.length > 0 ? (
                  <Select value={selectedFormId} onValueChange={setSelectedFormId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose a form template..." />
                    </SelectTrigger>
                    <SelectContent>
                      {carrierForms.map((f) => (
                        <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <div className="rounded-lg bg-amber-50 border border-amber-100 p-4 text-sm text-amber-700">
                    No form templates found for this carrier.{" "}
                    <a href="/dashboard/templates" className="font-medium underline">
                      Add templates →
                    </a>
                  </div>
                )}
              </div>

              <div className="rounded-lg bg-blue-50 border border-blue-100 p-4">
                <p className="text-sm font-medium text-blue-800">How it works</p>
                <ul className="mt-2 space-y-1 text-xs text-blue-700">
                  <li>• OCR data from uploaded documents is extracted automatically</li>
                  <li>• Fields are matched to carrier-specific form fields</li>
                  <li>• Low-confidence fields are highlighted for your review</li>
                  <li>• You must review and approve before any form is submitted</li>
                </ul>
              </div>
            </div>
          )}

          {step === "review" && (
            <div className="space-y-3 py-2">
              {needsReviewCount > 0 && (
                <div className="flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-100 px-4 py-3 text-sm text-amber-800">
                  <AlertCircle className="h-4 w-4 flex-shrink-0" />
                  {needsReviewCount} field{needsReviewCount !== 1 ? "s" : ""} need your review
                </div>
              )}

              <div className="space-y-2">
                {fields.map((field) => {
                  const conf = CONFIDENCE_CONFIG[field.confidence];
                  return (
                    <div
                      key={field.key}
                      className={cn(
                        "rounded-lg border p-3",
                        field.confidence === "high" ? "bg-white border-gray-100" : conf.bg
                      )}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <Label className="text-xs">{field.label}</Label>
                        <div className="flex items-center gap-2">
                          <span className={cn("text-[10px] font-semibold uppercase tracking-wide", conf.color)}>
                            {conf.label} confidence
                          </span>
                          {field.source !== "manual" && (
                            <Badge variant="secondary" className="text-[10px]">
                              {field.source.replace("_", " ")}
                            </Badge>
                          )}
                        </div>
                      </div>
                      <Input
                        value={editedFields[field.key] ?? ""}
                        onChange={(e) =>
                          setEditedFields((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className={cn(
                          "h-8 text-sm",
                          field.confidence === "high" ? "" : "border-amber-300 focus-visible:ring-amber-400"
                        )}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {step === "saving" && (
            <div className="flex flex-col items-center justify-center py-12 gap-3">
              <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
              <p className="text-sm text-gray-600">Saving form...</p>
            </div>
          )}
        </div>

        <DialogFooter className="pt-4 border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          {step === "select" && (
            <Button onClick={handleAutofill} disabled={!selectedFormId || loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
              Run Autofill
            </Button>
          )}
          {step === "review" && (
            <Button variant="success" onClick={handleSave}>
              <Save className="h-4 w-4" />
              Save & Mark for Review
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
