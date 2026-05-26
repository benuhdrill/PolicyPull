"use client";

import { useRef, useState } from "react";
import SignatureCanvas from "react-signature-canvas";
import { Button } from "@/components/ui/button";
import { RotateCcw, Check, Pen, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  label?: string;
  onCapture: (dataUrl: string) => void;
  onClear?: () => void;
  existingDataUrl?: string | null;
  className?: string;
}

export function SignaturePad({ label = "Client Signature", onCapture, onClear, existingDataUrl, className }: Props) {
  const sigRef = useRef<SignatureCanvas>(null);
  const [isEmpty, setIsEmpty] = useState(!existingDataUrl);
  const [captured, setCaptured] = useState<string | null>(existingDataUrl ?? null);
  const [mode, setMode] = useState<"view" | "sign">(existingDataUrl ? "view" : "sign");

  function handleClear() {
    sigRef.current?.clear();
    setIsEmpty(true);
    setCaptured(null);
    onClear?.();
  }

  function handleCapture() {
    if (!sigRef.current || isEmpty) return;
    const dataUrl = sigRef.current.toDataURL("image/png");
    setCaptured(dataUrl);
    setMode("view");
    onCapture(dataUrl);
  }

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center justify-between">
        <label className="text-sm font-medium text-gray-700 flex items-center gap-1.5">
          <Pen className="h-3.5 w-3.5 text-gray-400" />
          {label}
        </label>
        {mode === "view" && captured && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setMode("sign");
              setCaptured(null);
              setIsEmpty(true);
              onClear?.();
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" /> Re-sign
          </Button>
        )}
      </div>

      {mode === "sign" ? (
        <>
          <div className="relative rounded-xl border-2 border-gray-200 bg-white overflow-hidden">
            {/* Signature baseline */}
            <div className="absolute bottom-8 left-6 right-6 h-px bg-gray-200 pointer-events-none" />
            <div className="absolute bottom-5 left-6 text-[10px] text-gray-300 pointer-events-none">
              Sign above this line
            </div>

            <SignatureCanvas
              ref={sigRef}
              penColor="#1a1a1a"
              canvasProps={{
                width: 500,
                height: 160,
                className: "block w-full touch-none",
                style: { touchAction: "none" },
              }}
              onEnd={() => setIsEmpty(false)}
              onBegin={() => setIsEmpty(false)}
              backgroundColor="rgb(255,255,255)"
            />
          </div>

          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleClear}
              className="flex-1"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Clear
            </Button>
            <Button
              size="sm"
              variant="success"
              onClick={handleCapture}
              disabled={isEmpty}
              className="flex-1"
            >
              <Check className="h-3.5 w-3.5" /> Capture Signature
            </Button>
          </div>

          <p className="text-[10px] text-gray-400 text-center">
            By signing above, the client authorizes the surrender/cancellation of their policy.
          </p>
        </>
      ) : (
        <>
          {captured && (
            <div className="relative rounded-xl border border-gray-200 bg-gray-50 p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={captured}
                alt="Client signature"
                className="max-h-20 max-w-full object-contain mx-auto"
              />
              <div className="absolute bottom-2 right-3">
                <div className="flex items-center gap-1 text-xs text-emerald-600 font-medium">
                  <Check className="h-3.5 w-3.5" /> Captured
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ─── Multi-signature form (for forms needing multiple signature spots) ────────

interface MultiSigProps {
  fields: Array<{ id: string; label: string }>;
  onComplete: (signatures: Record<string, string>) => void;
}

export function MultiSignatureForm({ fields, onComplete }: MultiSigProps) {
  const [signatures, setSignatures] = useState<Record<string, string>>({});

  function handleCapture(fieldId: string, dataUrl: string) {
    const updated = { ...signatures, [fieldId]: dataUrl };
    setSignatures(updated);
    if (Object.keys(updated).length === fields.length) {
      onComplete(updated);
    }
  }

  const allSigned = fields.every((f) => signatures[f.id]);

  return (
    <div className="space-y-4">
      {fields.map((f) => (
        <SignaturePad
          key={f.id}
          label={f.label}
          existingDataUrl={signatures[f.id]}
          onCapture={(url) => handleCapture(f.id, url)}
          onClear={() => {
            const { [f.id]: _, ...rest } = signatures;
            setSignatures(rest);
          }}
        />
      ))}

      {!allSigned && (
        <div className="flex items-center gap-2 text-xs text-amber-600 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
          <AlertCircle className="h-3.5 w-3.5" />
          {fields.length - Object.keys(signatures).length} signature{fields.length - Object.keys(signatures).length !== 1 ? "s" : ""} remaining
        </div>
      )}
    </div>
  );
}
