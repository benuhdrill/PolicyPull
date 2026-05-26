// ─── Template field definitions ───────────────────────────────────────────────

export type FieldType = "TEXT" | "DATE" | "SSN" | "PHONE" | "CURRENCY" | "CHECKBOX" | "SIGNATURE" | "INITIALS" | "IMAGE";
export type PdfType = "INTERACTIVE" | "FLAT";

// A data source key maps to actual case/client data at fill time
export type DataSourceKey =
  // Client
  | "client.fullName"
  | "client.firstName"
  | "client.lastName"
  | "client.email"
  | "client.phone"
  | "client.dateOfBirth"
  | "client.ssn"
  | "client.ssnLast4"
  | "client.address"
  | "client.addressLine1"
  | "client.city"
  | "client.state"
  | "client.zip"
  | "client.fullAddress"
  // Policy
  | "policy.existingPolicyNumber"
  | "policy.existingPolicyType"
  | "policy.existingPolicyAmount"
  | "policy.carrierName"
  | "policy.newPolicyNumber"
  | "policy.newCarrierName"
  // Banking
  | "banking.bankName"
  | "banking.routingNumber"
  | "banking.accountNumber"
  | "banking.accountType"
  // Agent
  | "agent.fullName"
  | "agent.firstName"
  | "agent.lastName"
  | "agent.npn"
  | "agent.email"
  // Case
  | "case.caseNumber"
  | "case.effectiveDate"
  | "case.today"
  // Signatures
  | "signature.clientSignature"
  | "signature.clientInitials"
  | "signature.date";

export interface DataSourceOption {
  key: DataSourceKey;
  label: string;
  group: string;
  fieldType: FieldType;
}

export const DATA_SOURCES: DataSourceOption[] = [
  // Client
  { key: "client.fullName", label: "Client Full Name", group: "Client", fieldType: "TEXT" },
  { key: "client.firstName", label: "Client First Name", group: "Client", fieldType: "TEXT" },
  { key: "client.lastName", label: "Client Last Name", group: "Client", fieldType: "TEXT" },
  { key: "client.email", label: "Client Email", group: "Client", fieldType: "TEXT" },
  { key: "client.phone", label: "Client Phone", group: "Client", fieldType: "PHONE" },
  { key: "client.dateOfBirth", label: "Date of Birth", group: "Client", fieldType: "DATE" },
  { key: "client.ssn", label: "SSN (Full — use with caution)", group: "Client", fieldType: "SSN" },
  { key: "client.ssnLast4", label: "SSN Last 4", group: "Client", fieldType: "TEXT" },
  { key: "client.fullAddress", label: "Full Address (one line)", group: "Client", fieldType: "TEXT" },
  { key: "client.addressLine1", label: "Street Address", group: "Client", fieldType: "TEXT" },
  { key: "client.city", label: "City", group: "Client", fieldType: "TEXT" },
  { key: "client.state", label: "State", group: "Client", fieldType: "TEXT" },
  { key: "client.zip", label: "ZIP Code", group: "Client", fieldType: "TEXT" },
  // Policy
  { key: "policy.existingPolicyNumber", label: "Existing Policy Number", group: "Policy", fieldType: "TEXT" },
  { key: "policy.existingPolicyType", label: "Policy Type", group: "Policy", fieldType: "TEXT" },
  { key: "policy.existingPolicyAmount", label: "Face Amount / Death Benefit", group: "Policy", fieldType: "CURRENCY" },
  { key: "policy.carrierName", label: "Carrier (Outgoing)", group: "Policy", fieldType: "TEXT" },
  { key: "policy.newPolicyNumber", label: "New Policy Number", group: "Policy", fieldType: "TEXT" },
  { key: "policy.newCarrierName", label: "New Carrier", group: "Policy", fieldType: "TEXT" },
  // Banking
  { key: "banking.bankName", label: "Bank Name", group: "Banking", fieldType: "TEXT" },
  { key: "banking.routingNumber", label: "Routing Number", group: "Banking", fieldType: "TEXT" },
  { key: "banking.accountNumber", label: "Account Number", group: "Banking", fieldType: "TEXT" },
  { key: "banking.accountType", label: "Account Type (Checking/Savings)", group: "Banking", fieldType: "TEXT" },
  // Agent
  { key: "agent.fullName", label: "Agent Full Name", group: "Agent", fieldType: "TEXT" },
  { key: "agent.npn", label: "Agent NPN", group: "Agent", fieldType: "TEXT" },
  { key: "agent.email", label: "Agent Email", group: "Agent", fieldType: "TEXT" },
  // Case / Dates
  { key: "case.caseNumber", label: "Case Number", group: "Case", fieldType: "TEXT" },
  { key: "case.effectiveDate", label: "Effective Date", group: "Case", fieldType: "DATE" },
  { key: "case.today", label: "Today's Date", group: "Case", fieldType: "DATE" },
  // Signatures
  { key: "signature.clientSignature", label: "Client Signature", group: "Signature", fieldType: "SIGNATURE" },
  { key: "signature.clientInitials", label: "Client Initials", group: "Signature", fieldType: "INITIALS" },
  { key: "signature.date", label: "Signature Date", group: "Signature", fieldType: "DATE" },
];

// ─── A single mapped field on a template ────────────────────────────────────

export interface TemplateFieldDefinition {
  id: string;                        // uuid
  label: string;                     // Human name: "Insured Name", "Policy Number"
  dataSource: DataSourceKey;
  fieldType: FieldType;
  required: boolean;

  // For INTERACTIVE PDFs: the AcroForm field name in the PDF
  acroFieldName?: string;

  // For FLAT PDFs: coordinates in PDF point space (72 dpi, origin = bottom-left)
  pageNumber?: number;               // 1-indexed
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  fontSize?: number;                 // default 10
  fontColor?: string;                // default #000000
}

// Parsed template object stored in CarrierForm.templateJson
export interface TemplateDefinition {
  pdfType: PdfType;
  fields: TemplateFieldDefinition[];
}

// Resolved values at form-fill time
export type FilledFormData = Record<string, string>;
