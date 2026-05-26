import { API_BASE_URL } from "@/constants/config";
import { getStoredToken } from "./auth";

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = await getStoredToken();
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers ?? {}),
    },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(body.error ?? "Request failed", res.status);
  }

  return res.json();
}

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
    this.name = "ApiError";
  }
}

// ─── Cases ───────────────────────────────────────────────────────────────────

export interface Case {
  id: string;
  caseNumber: string;
  status: string;
  priority: number;
  client: { firstName: string; lastName: string; email?: string; phone?: string };
  carrier: { id?: string; name: string; faxNumber?: string | null } | null;
  agent: { firstName: string; lastName: string };
  existingPolicyNumber: string | null;
  existingPolicyType: string | null;
  existingPolicyAmount: string | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CaseDetail extends Case {
  client: {
    id: string;
    firstName: string; lastName: string;
    email: string | null; phone: string | null;
    addressLine1: string | null; city: string | null; state: string | null; zip: string | null;
    ssnLast4: string | null;
  };
  newPolicyNumber: string | null;
  newCarrierName: string | null;
  rejectionReason: string | null;
  documents: Array<{
    id: string; fileName: string; fileType: string; fileSize: number;
    status: string; createdAt: string;
  }>;
  formSubmissions: Array<{
    id: string; status: string;
    carrierForm: { name: string; version: string } | null;
    carrier: { name: string; faxNumber: string | null } | null;
    approvedBy: { firstName: string; lastName: string } | null;
    approvedAt: string | null;
    faxStatus: string | null;
    faxNumber: string | null;
    faxedAt: string | null;
    createdAt: string;
  }>;
  events: Array<{
    id: string; eventType: string; title: string; description: string | null;
    actor: { firstName: string; lastName: string } | null;
    createdAt: string;
  }>;
  notes: Array<{
    id: string; content: string;
    author: { firstName: string; lastName: string };
    createdAt: string;
  }>;
}

export async function getCases(params?: { status?: string }): Promise<Case[]> {
  const qs = params?.status ? `?status=${params.status}` : "";
  const res = await request<{ data: Case[] }>(`/api/cases${qs}`);
  return res.data ?? [];
}

export async function getCase(id: string): Promise<CaseDetail> {
  const res = await request<{ data: CaseDetail }>(`/api/cases/${id}`);
  return res.data;
}

export async function createCase(body: {
  client: {
    firstName: string; lastName: string;
    dateOfBirth: string; ssn?: string; ssnLast4?: string;
    email?: string; phone?: string;
    addressLine1?: string; city?: string; state?: string; zip?: string;
  };
  carrierId?: string;
  existingPolicyNumber?: string;
  existingPolicyType?: string;
  existingPolicyAmount?: string;
  newPolicyNumber?: string;
  newCarrierName?: string;
}): Promise<{ id: string; caseNumber: string }> {
  return request("/api/cases", { method: "POST", body: JSON.stringify(body) });
}

// ─── Carriers ────────────────────────────────────────────────────────────────

export interface Carrier {
  id: string;
  name: string;
  faxNumber: string | null;
}

export async function getCarriers(): Promise<Carrier[]> {
  const res = await request<{ data: Carrier[] }>("/api/carriers");
  return res.data ?? [];
}

// ─── Forms ───────────────────────────────────────────────────────────────────

export interface FormSubmission {
  id: string;
  status: string;
  carrierFormName: string;
  carrierName: string;
  carrierFaxNumber: string | null;
  faxStatus: string | null;
  faxNumber: string | null;
  faxedAt: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  submittedAt: string | null;
  createdAt: string;
}

export async function approveCase(id: string): Promise<void> {
  await request(`/api/cases/${id}/approve`, { method: "POST" });
}

export async function rejectCase(id: string, reason: string): Promise<void> {
  await request(`/api/cases/${id}/reject`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

export async function addNote(caseId: string, content: string): Promise<void> {
  await request(`/api/cases/${caseId}/notes`, {
    method: "POST",
    body: JSON.stringify({ content }),
  });
}

export async function approveForm(submissionId: string): Promise<void> {
  await request(`/api/forms/${submissionId}/approve`, { method: "POST" });
}

export async function sendFax(submissionId: string, faxNumber?: string): Promise<void> {
  await request(`/api/forms/${submissionId}/fax`, {
    method: "POST",
    body: JSON.stringify({ faxNumber }),
  });
}
