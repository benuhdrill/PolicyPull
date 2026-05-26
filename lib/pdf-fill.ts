import { PDFDocument, StandardFonts, rgb, PDFFont, PDFPage } from "pdf-lib";
import { TemplateFieldDefinition, TemplateDefinition, FilledFormData, DataSourceKey } from "@/types/templates";
import { decrypt, decryptIfPresent } from "@/lib/encryption";
import { format } from "date-fns";

// ─── Resolve live case/client data into a flat key→value map ─────────────────

interface CaseDataForFill {
  client: {
    firstName: string;
    lastName: string;
    email: string | null;
    phone: string | null;
    dobEncrypted: string;
    ssnEncrypted: string | null;
    ssnLast4: string | null;
    addressLine1: string | null;
    city: string | null;
    state: string | null;
    zip: string | null;
    bankNameEncrypted: string | null;
    bankRoutingEncrypted: string | null;
    bankAccountEncrypted: string | null;
    bankAccountType: string | null;
  };
  case: {
    caseNumber: string;
    existingPolicyNumber: string | null;
    existingPolicyType: string | null;
    existingPolicyAmount: string | null;
    newPolicyNumber: string | null;
    newCarrierName: string | null;
    effectiveDate: Date | null;
  };
  carrier: { name: string } | null;
  agent: {
    firstName: string;
    lastName: string;
    email: string;
    npn: string | null;
  };
}

export function resolveDataSources(data: CaseDataForFill): FilledFormData {
  const { client, case: caseData, carrier, agent } = data;

  const dob = decryptIfPresent(client.dobEncrypted) ?? "";
  const ssn = decryptIfPresent(client.ssnEncrypted) ?? "";
  const bankName = decryptIfPresent(client.bankNameEncrypted) ?? "";
  const bankRouting = decryptIfPresent(client.bankRoutingEncrypted) ?? "";
  const bankAccount = decryptIfPresent(client.bankAccountEncrypted) ?? "";

  const fullAddress = [client.addressLine1, client.city, client.state, client.zip]
    .filter(Boolean).join(", ");

  const map: Record<DataSourceKey, string> = {
    "client.fullName": `${client.firstName} ${client.lastName}`.trim(),
    "client.firstName": client.firstName,
    "client.lastName": client.lastName,
    "client.email": client.email ?? "",
    "client.phone": client.phone ?? "",
    "client.dateOfBirth": dob ? formatDateValue(dob) : "",
    "client.ssn": ssn ? formatSSN(ssn) : "",
    "client.ssnLast4": client.ssnLast4 ?? "",
    "client.address": fullAddress,
    "client.addressLine1": client.addressLine1 ?? "",
    "client.city": client.city ?? "",
    "client.state": client.state ?? "",
    "client.zip": client.zip ?? "",
    "client.fullAddress": fullAddress,
    "policy.existingPolicyNumber": caseData.existingPolicyNumber ?? "",
    "policy.existingPolicyType": caseData.existingPolicyType ?? "",
    "policy.existingPolicyAmount": caseData.existingPolicyAmount ?? "",
    "policy.carrierName": carrier?.name ?? "",
    "policy.newPolicyNumber": caseData.newPolicyNumber ?? "",
    "policy.newCarrierName": caseData.newCarrierName ?? "",
    "banking.bankName": bankName,
    "banking.routingNumber": bankRouting,
    "banking.accountNumber": bankAccount,
    "banking.accountType": client.bankAccountType ?? "",
    "agent.fullName": `${agent.firstName} ${agent.lastName}`.trim(),
    "agent.firstName": agent.firstName,
    "agent.lastName": agent.lastName,
    "agent.npn": agent.npn ?? "",
    "agent.email": agent.email,
    "case.caseNumber": caseData.caseNumber,
    "case.effectiveDate": caseData.effectiveDate ? formatDateValue(caseData.effectiveDate.toISOString()) : "",
    "case.today": formatDateValue(new Date().toISOString()),
    // Signatures are inserted separately as images
    "signature.clientSignature": "",
    "signature.clientInitials": "",
    "signature.date": formatDateValue(new Date().toISOString()),
  };

  return map;
}

// ─── Main fill function ────────────────────────────────────────────────────────

export async function fillCarrierForm(
  templatePdfBytes: Uint8Array,
  template: TemplateDefinition,
  data: FilledFormData,
  signatureDataUrl?: string | null,
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(templatePdfBytes, { ignoreEncryption: true });

  if (template.pdfType === "INTERACTIVE") {
    await fillInteractivePdf(pdfDoc, template.fields, data, signatureDataUrl);
  } else {
    await fillFlatPdf(pdfDoc, template.fields, data, signatureDataUrl);
  }

  return pdfDoc.save();
}

// ─── AcroForm (Interactive) fill ──────────────────────────────────────────────

async function fillInteractivePdf(
  pdfDoc: PDFDocument,
  fields: TemplateFieldDefinition[],
  data: FilledFormData,
  signatureDataUrl?: string | null,
) {
  const form = pdfDoc.getForm();
  const pdfFields = form.getFields();

  for (const field of fields) {
    if (!field.acroFieldName) continue;
    const value = data[field.dataSource] ?? "";

    try {
      if (field.fieldType === "SIGNATURE" && signatureDataUrl) {
        // Embed signature image in the signature field
        const sigField = form.getButton(field.acroFieldName);
        const pngBytes = dataUrlToBytes(signatureDataUrl);
        const pngImage = await pdfDoc.embedPng(pngBytes);
        sigField.setImage(pngImage);
      } else if (field.fieldType === "CHECKBOX") {
        const checkField = form.getCheckBox(field.acroFieldName);
        if (value === "true" || value === "yes" || value === "x" || value === "1") {
          checkField.check();
        }
      } else {
        const textField = form.getTextField(field.acroFieldName);
        textField.setText(value);
      }
    } catch {
      // Field may not exist or be a different type — skip gracefully
    }
  }

  form.flatten();
}

// ─── Flat PDF (coordinate-based) fill ────────────────────────────────────────

async function fillFlatPdf(
  pdfDoc: PDFDocument,
  fields: TemplateFieldDefinition[],
  data: FilledFormData,
  signatureDataUrl?: string | null,
) {
  const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const pages = pdfDoc.getPages();

  for (const field of fields) {
    if (field.x === undefined || field.y === undefined) continue;
    const pageIndex = (field.pageNumber ?? 1) - 1;
    const page = pages[pageIndex];
    if (!page) continue;

    const value = data[field.dataSource] ?? "";
    if (!value) continue;

    if (field.fieldType === "SIGNATURE" && signatureDataUrl) {
      await embedSignatureImage(pdfDoc, page, field, signatureDataUrl);
    } else if (field.fieldType === "CHECKBOX") {
      if (value === "true" || value === "yes" || value === "x") {
        drawCheckmark(page, field, helvetica);
      }
    } else {
      drawTextValue(page, field, value, helvetica);
    }
  }
}

function drawTextValue(
  page: PDFPage,
  field: TemplateFieldDefinition,
  value: string,
  font: PDFFont,
) {
  const fontSize = field.fontSize ?? 10;
  const x = field.x!;
  const y = field.y!;

  // Clip text to fit within field width
  const maxWidth = field.width ?? 200;
  const truncated = truncateToFit(value, font, fontSize, maxWidth);

  page.drawText(truncated, {
    x: x + 2,
    y: y + 2,
    size: fontSize,
    font,
    color: rgb(0, 0, 0),
    maxWidth: maxWidth - 4,
  });
}

function drawCheckmark(page: PDFPage, field: TemplateFieldDefinition, font: PDFFont) {
  page.drawText("✓", {
    x: (field.x ?? 0) + 2,
    y: (field.y ?? 0) + 2,
    size: field.fontSize ?? 12,
    font,
    color: rgb(0, 0, 0),
  });
}

async function embedSignatureImage(
  pdfDoc: PDFDocument,
  page: PDFPage,
  field: TemplateFieldDefinition,
  dataUrl: string,
) {
  const pngBytes = dataUrlToBytes(dataUrl);
  const pngImage = await pdfDoc.embedPng(pngBytes);
  const { width, height } = pngImage.scale(1);

  const fieldW = field.width ?? 150;
  const fieldH = field.height ?? 40;
  const scale = Math.min(fieldW / width, fieldH / height, 1);

  page.drawImage(pngImage, {
    x: field.x! + 2,
    y: field.y! + 2,
    width: width * scale,
    height: height * scale,
  });
}

// ─── Utilities ─────────────────────────────────────────────────────────────────

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.replace(/^data:[^;]+;base64,/, "");
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function formatDateValue(isoDate: string): string {
  try {
    return format(new Date(isoDate), "MM/dd/yyyy");
  } catch {
    return isoDate;
  }
}

function formatSSN(ssn: string): string {
  const clean = ssn.replace(/\D/g, "");
  if (clean.length === 9) return `${clean.slice(0, 3)}-${clean.slice(3, 5)}-${clean.slice(5)}`;
  return ssn;
}

function truncateToFit(text: string, font: PDFFont, size: number, maxWidth: number): string {
  let truncated = text;
  while (truncated.length > 0) {
    const w = font.widthOfTextAtSize(truncated, size);
    if (w <= maxWidth) return truncated;
    truncated = truncated.slice(0, -1);
  }
  return truncated;
}
