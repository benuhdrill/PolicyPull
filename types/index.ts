import {
  CaseStatus,
  DocumentType,
  DocumentStatus,
  FormStatus,
  UserRole,
  AuditAction,
  NotificationType,
} from "@prisma/client";

export type {
  CaseStatus,
  DocumentType,
  DocumentStatus,
  FormStatus,
  UserRole,
  AuditAction,
  NotificationType,
};

// ─── UI Display Types ─────────────────────────────────────────────────────────

export interface AgencyStats {
  activeCases: number;
  pendingReview: number;
  completedThisMonth: number;
  documentsUploaded: number;
}

export interface CaseSummary {
  id: string;
  caseNumber: string;
  status: CaseStatus;
  priority: number;
  clientName: string;
  carrierName: string | null;
  agentName: string;
  createdAt: string;
  updatedAt: string;
  dueDate: string | null;
  documentCount: number;
}

export interface CaseDetail {
  id: string;
  caseNumber: string;
  status: CaseStatus;
  priority: number;
  existingPolicyNumber: string | null;
  existingPolicyType: string | null;
  existingPolicyAmount: string | null;
  newPolicyNumber: string | null;
  newCarrierName: string | null;
  effectiveDate: string | null;
  submittedAt: string | null;
  completedAt: string | null;
  dueDate: string | null;
  internalNotes: string | null;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
  client: ClientSummary;
  agent: UserSummary;
  assignedTo: UserSummary | null;
  carrier: CarrierSummary | null;
  documents: DocumentSummary[];
  formSubmissions: FormSubmissionSummary[];
  notes: CaseNoteSummary[];
  events: CaseEventSummary[];
}

export interface ClientSummary {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  addressLine1: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  ssnLast4: string | null;
  // Decrypted fields — only returned when user has VIEW_PII permission
  dateOfBirth?: string | null;
  ssn?: string | null;
  bankName?: string | null;
  bankRoutingNumber?: string | null;
  bankAccountNumber?: string | null;
  bankAccountType?: string | null;
}

export interface UserSummary {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  avatarUrl: string | null;
}

export interface CarrierSummary {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  phone: string | null;
  faxNumber: string | null;
}

export interface DocumentSummary {
  id: string;
  type: DocumentType;
  status: DocumentStatus;
  fileName: string;
  fileSize: number;
  mimeType: string;
  createdAt: string;
  ocrConfidence: number | null;
  downloadUrl?: string; // Presigned URL, short-lived
}

export interface FormSubmissionSummary {
  id: string;
  status: FormStatus;
  carrierFormName: string;
  carrierId: string;
  carrierName: string;
  carrierFaxNumber: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  submittedAt: string | null;
  faxStatus: string | null;
  faxNumber: string | null;
  faxedAt: string | null;
  createdAt: string;
}

export interface CaseNoteSummary {
  id: string;
  content: string;
  isInternal: boolean;
  authorName: string;
  authorAvatar: string | null;
  createdAt: string;
}

export interface CaseEventSummary {
  id: string;
  eventType: string;
  title: string;
  description: string | null;
  actorId: string | null;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  action: AuditAction;
  entityType: string;
  entityId: string | null;
  changes: string | null;
  ipAddress: string | null;
  success: boolean;
  errorMsg: string | null;
  createdAt: string;
  user: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  } | null;
}

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  caseId: string | null;
}

// ─── API Request/Response Types ───────────────────────────────────────────────

export interface CreateCaseRequest {
  clientId?: string;
  newClient?: {
    firstName: string;
    lastName: string;
    email?: string;
    phone?: string;
    dateOfBirth: string;
    ssn?: string;
    ssnLast4?: string;
    addressLine1?: string;
    addressLine2?: string;
    city?: string;
    state?: string;
    zip?: string;
  };
  carrierId?: string;
  existingPolicyNumber?: string;
  existingPolicyType?: string;
  existingPolicyAmount?: string;
  newPolicyNumber?: string;
  newCarrierName?: string;
  dueDate?: string;
}

export interface UpdateCaseRequest {
  status?: CaseStatus;
  priority?: number;
  carrierId?: string;
  existingPolicyNumber?: string;
  existingPolicyType?: string;
  existingPolicyAmount?: string;
  newPolicyNumber?: string;
  newCarrierName?: string;
  effectiveDate?: string;
  dueDate?: string;
  internalNotes?: string;
  assignedToId?: string;
}

export interface FormAutofillRequest {
  caseId: string;
  carrierFormId: string;
}

export interface FormAutofillResponse {
  fields: Array<{
    key: string;
    label: string;
    value: string;
    confidence: "high" | "medium" | "low" | "empty";
    source: "ocr" | "client_record" | "case_data" | "manual";
  }>;
}

export interface ApiError {
  error: string;
  code?: string;
  details?: unknown;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
