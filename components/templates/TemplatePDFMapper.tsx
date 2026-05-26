"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { TemplateFieldDefinition, DATA_SOURCES, DataSourceKey, FieldType } from "@/types/templates";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Trash2, ChevronLeft, ChevronRight, MousePointerClick,
  Plus, Edit2, Check, X, Info, Layers,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { randomUUID } from "crypto";

interface Props {
  pdfUrl: string;                   // Presigned S3 URL or data URL
  pdfType: "FLAT" | "INTERACTIVE";
  initialFields: TemplateFieldDefinition[];
  acroFieldNames?: string[];        // For INTERACTIVE PDFs — detected field names
  onChange: (fields: TemplateFieldDefinition[]) => void;
}

// Groups for the data source dropdown
const GROUPS = ["Client", "Policy", "Banking", "Agent", "Case", "Signature"];

// Color per field type
const FIELD_TYPE_COLORS: Record<FieldType, string> = {
  TEXT: "#3b82f6",
  DATE: "#8b5cf6",
  SSN: "#ef4444",
  PHONE: "#10b981",
  CURRENCY: "#f59e0b",
  CHECKBOX: "#6b7280",
  SIGNATURE: "#ec4899",
  INITIALS: "#f97316",
  IMAGE: "#6b7280",
};

interface PendingAnnotation {
  pageNumber: number;
  normX: number;   // 0-1 normalized within page canvas
  normY: number;
  normW: number;
  normH: number;
  pixelRect: { x: number; y: number; w: number; h: number };
}

export function TemplatePDFMapper({
  pdfUrl, pdfType, initialFields, acroFieldNames = [], onChange,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pdfjsLib, setPdfjsLib] = useState<typeof import("pdfjs-dist") | null>(null);
  const [pdfDoc, setPdfDoc] = useState<import("pdfjs-dist").PDFDocumentProxy | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [fields, setFields] = useState<TemplateFieldDefinition[]>(initialFields);
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null);
  const [pendingAnnotation, setPendingAnnotation] = useState<PendingAnnotation | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [drawStart, setDrawStart] = useState<{ x: number; y: number } | null>(null);
  const [canvasScale, setCanvasScale] = useState({ x: 1, y: 1 });
  const [pageHeightPt, setPageHeightPt] = useState(792); // US Letter default
  const [editingField, setEditingField] = useState<TemplateFieldDefinition | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  // Load PDF.js dynamically (avoid SSR issues)
  useEffect(() => {
    import("pdfjs-dist").then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${lib.version}/pdf.worker.min.js`;
      setPdfjsLib(lib);
    });
  }, []);

  // Load PDF document
  useEffect(() => {
    if (!pdfjsLib || !pdfUrl) return;
    pdfjsLib.getDocument(pdfUrl).promise.then((doc) => {
      setPdfDoc(doc);
      setTotalPages(doc.numPages);
    }).catch(console.error);
  }, [pdfjsLib, pdfUrl]);

  // Render current page to canvas
  const renderPage = useCallback(async (pageNum: number) => {
    if (!pdfDoc || !canvasRef.current) return;
    const page = await pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1.5 });

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = viewport.width;
    canvas.height = viewport.height;

    // Scale factors: canvas pixels → PDF points
    setCanvasScale({
      x: page.getViewport({ scale: 1 }).width / viewport.width,
      y: page.getViewport({ scale: 1 }).height / viewport.height,
    });
    setPageHeightPt(page.getViewport({ scale: 1 }).height);

    await page.render({ canvasContext: ctx, viewport }).promise;
  }, [pdfDoc]);

  useEffect(() => {
    renderPage(currentPage);
  }, [renderPage, currentPage]);

  // Notify parent of changes
  useEffect(() => {
    onChange(fields);
  }, [fields, onChange]);

  // Mouse events for drawing annotation boxes (FLAT PDFs only)
  function getRelativePos(e: React.MouseEvent) {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      canvasW: rect.width,
      canvasH: rect.height,
    };
  }

  function handleMouseDown(e: React.MouseEvent) {
    if (pdfType !== "FLAT") return;
    e.preventDefault();
    const pos = getRelativePos(e);
    setDrawStart({ x: pos.x, y: pos.y });
    setIsDrawing(true);
  }

  function handleMouseUp(e: React.MouseEvent) {
    if (!isDrawing || !drawStart || pdfType !== "FLAT") return;
    setIsDrawing(false);
    const pos = getRelativePos(e);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();

    const x1 = Math.min(drawStart.x, pos.x);
    const y1 = Math.min(drawStart.y, pos.y);
    const x2 = Math.max(drawStart.x, pos.x);
    const y2 = Math.max(drawStart.y, pos.y);
    const w = x2 - x1;
    const h = y2 - y1;

    if (w < 8 || h < 8) {
      setDrawStart(null);
      return;
    }

    // Normalize to 0-1 range
    const normX = x1 / rect.width;
    const normY = y1 / rect.height;
    const normW = w / rect.width;
    const normH = h / rect.height;

    setPendingAnnotation({
      pageNumber: currentPage,
      normX, normY, normW, normH,
      pixelRect: { x: x1, y: y1, w, h },
    });
    setDrawStart(null);
  }

  function confirmAnnotation(dataSource: DataSourceKey, label: string) {
    if (!pendingAnnotation || !canvasRef.current) return;
    const canvas = canvasRef.current;

    // Convert normalized coords → PDF point coords
    const pageW = canvas.width * canvasScale.x;
    const x_pt = pendingAnnotation.normX * pageW;
    const w_pt = pendingAnnotation.normW * pageW;
    const h_pt = pendingAnnotation.normH * pageHeightPt;
    // PDF y origin is bottom-left; canvas y origin is top-left
    const y_pt = pageHeightPt - (pendingAnnotation.normY * pageHeightPt) - h_pt;

    const fieldType = DATA_SOURCES.find((d) => d.key === dataSource)?.fieldType ?? "TEXT";

    const newField: TemplateFieldDefinition = {
      id: Math.random().toString(36).slice(2),
      label,
      dataSource,
      fieldType,
      required: true,
      pageNumber: pendingAnnotation.pageNumber,
      x: Math.round(x_pt),
      y: Math.round(y_pt),
      width: Math.round(w_pt),
      height: Math.round(h_pt),
      fontSize: 10,
    };

    setFields((prev) => [...prev, newField]);
    setPendingAnnotation(null);
  }

  function deleteField(id: string) {
    setFields((prev) => prev.filter((f) => f.id !== id));
    if (selectedFieldId === id) setSelectedFieldId(null);
  }

  function updateField(id: string, updates: Partial<TemplateFieldDefinition>) {
    setFields((prev) => prev.map((f) => f.id === id ? { ...f, ...updates } : f));
  }

  const currentPageFields = fields.filter((f) => f.pageNumber === currentPage);

  // Draw overlay boxes for existing fields on the canvas
  function getPixelRect(field: TemplateFieldDefinition) {
    const canvas = canvasRef.current;
    if (!canvas || !field.x || !field.y) return null;
    const rect = canvas.getBoundingClientRect();
    const pageW = canvas.width * canvasScale.x;
    // Convert PDF coords back to canvas pixels
    const pixX = (field.x / pageW) * rect.width;
    const pixW = ((field.width ?? 80) / pageW) * rect.width;
    const pixH = ((field.height ?? 20) / pageHeightPt) * rect.height;
    const pixY = rect.height - ((field.y / pageHeightPt) * rect.height) - pixH;
    return { x: pixX, y: pixY, w: pixW, h: pixH };
  }

  return (
    <div className="flex h-full gap-4">
      {/* PDF Canvas + annotation overlay */}
      <div className="flex-1 min-w-0">
        {/* Page navigation */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon-sm" onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-sm text-gray-600">Page {currentPage} of {totalPages}</span>
            <Button variant="ghost" size="icon-sm" onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          {pdfType === "FLAT" && (
            <div className="flex items-center gap-1.5 text-xs text-blue-600 bg-blue-50 px-3 py-1.5 rounded-lg">
              <MousePointerClick className="h-3.5 w-3.5" />
              Click and drag on a field to map it
            </div>
          )}
        </div>

        {/* Canvas container */}
        <div
          className="relative border border-gray-200 rounded-xl overflow-hidden bg-gray-100 cursor-crosshair"
          ref={containerRef}
        >
          <canvas
            ref={canvasRef}
            className="block w-full"
            onMouseDown={handleMouseDown}
            onMouseUp={handleMouseUp}
          />

          {/* Overlay for existing field annotations */}
          <div ref={overlayRef} className="absolute inset-0 pointer-events-none">
            {currentPageFields.map((field) => {
              const rect = getPixelRect(field);
              if (!rect) return null;
              const color = FIELD_TYPE_COLORS[field.fieldType] ?? "#3b82f6";
              const isSelected = selectedFieldId === field.id;
              return (
                <div
                  key={field.id}
                  className={cn(
                    "absolute border-2 rounded pointer-events-auto cursor-pointer transition-all",
                    isSelected ? "ring-2 ring-offset-1" : "hover:ring-1"
                  )}
                  style={{
                    left: rect.x,
                    top: rect.y,
                    width: rect.w,
                    height: rect.h,
                    borderColor: color,
                    backgroundColor: color + "20",
                    outlineColor: color,
                  }}
                  onClick={(e) => { e.stopPropagation(); setSelectedFieldId(field.id); }}
                  title={field.label}
                >
                  <span
                    className="absolute -top-5 left-0 text-[9px] font-semibold px-1 py-0.5 rounded whitespace-nowrap"
                    style={{ backgroundColor: color, color: "white" }}
                  >
                    {field.label}
                  </span>
                </div>
              );
            })}

            {/* Pending annotation — being drawn */}
            {isDrawing && drawStart && (
              <div className="absolute border-2 border-dashed border-blue-500 bg-blue-100/30 rounded"
                style={{ left: drawStart.x, top: drawStart.y, width: 2, height: 2 }}
              />
            )}

            {/* Pending annotation — awaiting field assignment */}
            {pendingAnnotation && (
              <div
                className="absolute border-2 border-dashed border-blue-500 bg-blue-100/40 rounded"
                style={{
                  left: pendingAnnotation.pixelRect.x,
                  top: pendingAnnotation.pixelRect.y,
                  width: pendingAnnotation.pixelRect.w,
                  height: pendingAnnotation.pixelRect.h,
                }}
              />
            )}
          </div>
        </div>

        {/* Pending annotation form */}
        {pendingAnnotation && (
          <PendingFieldForm
            onConfirm={confirmAnnotation}
            onCancel={() => setPendingAnnotation(null)}
          />
        )}
      </div>

      {/* Right panel — field list */}
      <div className="w-72 flex-shrink-0 flex flex-col gap-3">
        {/* Interactive PDF — map existing AcroForm fields */}
        {pdfType === "INTERACTIVE" && acroFieldNames.length > 0 && (
          <div className="bg-blue-50 border border-blue-100 rounded-xl p-4">
            <p className="text-xs font-semibold text-blue-800 mb-3 flex items-center gap-2">
              <Layers className="h-3.5 w-3.5" />
              Detected Form Fields ({acroFieldNames.length})
            </p>
            <p className="text-xs text-blue-600 mb-3">
              Map each PDF field to the correct client/policy data source.
            </p>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {acroFieldNames.map((name) => {
                const existing = fields.find((f) => f.acroFieldName === name);
                return (
                  <AcroFieldMapper
                    key={name}
                    acroFieldName={name}
                    existingField={existing}
                    onMap={(dataSource, label) => {
                      if (existing) {
                        updateField(existing.id, { dataSource, label });
                      } else {
                        const ft = DATA_SOURCES.find((d) => d.key === dataSource)?.fieldType ?? "TEXT";
                        setFields((prev) => [...prev, {
                          id: Math.random().toString(36).slice(2),
                          label,
                          dataSource,
                          fieldType: ft,
                          required: true,
                          acroFieldName: name,
                        }]);
                      }
                    }}
                    onRemove={existing ? () => deleteField(existing.id) : undefined}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Mapped fields list */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm flex-1 overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-gray-50 flex items-center justify-between">
            <h3 className="text-xs font-semibold text-gray-700">
              Mapped Fields ({fields.length})
            </h3>
            <Badge variant="secondary" className="text-[10px]">
              Page {currentPage}: {currentPageFields.length}
            </Badge>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-gray-50">
            {fields.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <MousePointerClick className="mx-auto h-6 w-6 text-gray-300" />
                <p className="mt-2 text-xs text-gray-400">
                  {pdfType === "FLAT"
                    ? "Draw boxes on the PDF to map fields"
                    : "Map the detected form fields above"
                  }
                </p>
              </div>
            ) : (
              fields.map((field) => {
                const isSelected = selectedFieldId === field.id;
                const color = FIELD_TYPE_COLORS[field.fieldType] ?? "#3b82f6";
                const isOnCurrentPage = field.pageNumber === currentPage;
                return (
                  <div
                    key={field.id}
                    className={cn(
                      "px-4 py-2.5 cursor-pointer transition-colors",
                      isSelected ? "bg-blue-50" : "hover:bg-gray-50",
                      !isOnCurrentPage && "opacity-40"
                    )}
                    onClick={() => {
                      setSelectedFieldId(field.id);
                      if (field.pageNumber) setCurrentPage(field.pageNumber);
                    }}
                  >
                    {editingField?.id === field.id ? (
                      <FieldEditForm
                        field={editingField}
                        onChange={setEditingField}
                        onSave={() => {
                          updateField(editingField.id, editingField);
                          setEditingField(null);
                        }}
                        onCancel={() => setEditingField(null)}
                      />
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="h-2 w-2 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-gray-900 truncate">{field.label}</p>
                            <p className="text-[10px] text-gray-400 truncate">
                              {DATA_SOURCES.find((d) => d.key === field.dataSource)?.label ?? field.dataSource}
                            </p>
                            {field.pageNumber && (
                              <p className="text-[10px] text-gray-300">pg {field.pageNumber}</p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5 flex-shrink-0">
                          <Button variant="ghost" size="icon-sm"
                            onClick={(e) => { e.stopPropagation(); setEditingField({ ...field }); }}
                          >
                            <Edit2 className="h-3 w-3" />
                          </Button>
                          <Button variant="ghost" size="icon-sm"
                            onClick={(e) => { e.stopPropagation(); deleteField(field.id); }}
                          >
                            <Trash2 className="h-3 w-3 text-red-400" />
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {pdfType === "FLAT" && (
            <div className="p-3 border-t border-gray-50 bg-gray-50/50">
              <p className="text-[10px] text-gray-400 leading-relaxed">
                <Info className="h-3 w-3 inline mr-1" />
                Draw a box over each field on the PDF. A popup will ask what data goes there.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Pending annotation popup ────────────────────────────────────────────────

function PendingFieldForm({
  onConfirm,
  onCancel,
}: {
  onConfirm: (dataSource: DataSourceKey, label: string) => void;
  onCancel: () => void;
}) {
  const [dataSource, setDataSource] = useState<DataSourceKey>("client.fullName");
  const [label, setLabel] = useState("");

  useEffect(() => {
    const ds = DATA_SOURCES.find((d) => d.key === dataSource);
    if (ds) setLabel(ds.label);
  }, [dataSource]);

  return (
    <div className="mt-3 border border-blue-200 bg-blue-50 rounded-xl p-4 space-y-3 animate-fade-in">
      <p className="text-sm font-semibold text-blue-800">What is this field?</p>
      <div className="space-y-2">
        <div>
          <Label className="text-xs">Data Source</Label>
          <Select value={dataSource} onValueChange={(v) => setDataSource(v as DataSourceKey)}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {GROUPS.map((group) => (
                <div key={group}>
                  <div className="px-2 py-1 text-[10px] font-semibold text-gray-400 uppercase tracking-wide">{group}</div>
                  {DATA_SOURCES.filter((d) => d.group === group).map((d) => (
                    <SelectItem key={d.key} value={d.key} className="text-xs">
                      {d.label}
                    </SelectItem>
                  ))}
                </div>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Display Label (optional)</Label>
          <Input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="h-8 text-xs"
            placeholder="e.g. Insured Name"
          />
        </div>
      </div>
      <div className="flex gap-2">
        <Button size="sm" className="flex-1" onClick={() => onConfirm(dataSource, label || (DATA_SOURCES.find((d) => d.key === dataSource)?.label ?? dataSource))}>
          <Check className="h-3.5 w-3.5" /> Map Field
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

// ─── AcroForm field mapper row ────────────────────────────────────────────────

function AcroFieldMapper({
  acroFieldName,
  existingField,
  onMap,
  onRemove,
}: {
  acroFieldName: string;
  existingField?: TemplateFieldDefinition;
  onMap: (dataSource: DataSourceKey, label: string) => void;
  onRemove?: () => void;
}) {
  const [dataSource, setDataSource] = useState<DataSourceKey>(existingField?.dataSource ?? "client.fullName");

  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 min-w-0">
        <p className="text-[10px] font-mono text-gray-600 truncate">{acroFieldName}</p>
        <Select
          value={dataSource}
          onValueChange={(v) => {
            const ds = v as DataSourceKey;
            setDataSource(ds);
            const label = DATA_SOURCES.find((d) => d.key === ds)?.label ?? ds;
            onMap(ds, label);
          }}
        >
          <SelectTrigger className="h-7 text-[10px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DATA_SOURCES.map((d) => (
              <SelectItem key={d.key} value={d.key} className="text-xs">{d.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {existingField && (
        <div className="flex items-center gap-1 flex-shrink-0">
          <div className="h-2 w-2 rounded-full bg-emerald-500" title="Mapped" />
          {onRemove && (
            <button onClick={onRemove} className="text-gray-300 hover:text-red-400">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Inline field edit form ────────────────────────────────────────────────────

function FieldEditForm({
  field,
  onChange,
  onSave,
  onCancel,
}: {
  field: TemplateFieldDefinition;
  onChange: (f: TemplateFieldDefinition) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="space-y-2">
      <div>
        <Label className="text-[10px]">Label</Label>
        <Input
          value={field.label}
          onChange={(e) => onChange({ ...field, label: e.target.value })}
          className="h-7 text-xs"
        />
      </div>
      <div>
        <Label className="text-[10px]">Data Source</Label>
        <Select value={field.dataSource} onValueChange={(v) => onChange({ ...field, dataSource: v as DataSourceKey })}>
          <SelectTrigger className="h-7 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DATA_SOURCES.map((d) => (
              <SelectItem key={d.key} value={d.key} className="text-xs">{d.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {field.x !== undefined && (
        <div>
          <Label className="text-[10px]">Font Size</Label>
          <Input
            type="number"
            value={field.fontSize ?? 10}
            onChange={(e) => onChange({ ...field, fontSize: parseInt(e.target.value) || 10 })}
            className="h-7 text-xs"
            min={6}
            max={20}
          />
        </div>
      )}
      <div className="flex gap-1.5">
        <Button size="sm" className="flex-1 h-7 text-xs" onClick={onSave}>
          <Check className="h-3 w-3" /> Save
        </Button>
        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
