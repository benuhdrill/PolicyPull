// Point this at your Next.js backend
// Dev: your computer's local IP (not localhost — phone can't reach localhost)
// Prod: https://yourapp.com
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000";

export const AUTH0_DOMAIN = process.env.EXPO_PUBLIC_AUTH0_DOMAIN ?? "";
export const AUTH0_CLIENT_ID = process.env.EXPO_PUBLIC_AUTH0_CLIENT_ID ?? "";
export const AUTH0_AUDIENCE = process.env.EXPO_PUBLIC_AUTH0_AUDIENCE ?? "";

export const COLORS = {
  brand:     "#2563eb",
  brandDark: "#1d4ed8",
  success:   "#10b981",
  warning:   "#f59e0b",
  danger:    "#ef4444",
  purple:    "#8b5cf6",
  gray50:    "#f9fafb",
  gray100:   "#f3f4f6",
  gray200:   "#e5e7eb",
  gray400:   "#9ca3af",
  gray500:   "#6b7280",
  gray700:   "#374151",
  gray900:   "#111827",
  white:     "#ffffff",
};

export const STATUS_COLORS: Record<string, string> = {
  INTAKE:               "#6b7280",
  DOCUMENTS_PENDING:    "#f59e0b",
  DOCUMENTS_RECEIVED:   "#f59e0b",
  READY_FOR_REVIEW:     "#3b82f6",
  APPROVED:             "#8b5cf6",
  AGENT_APPROVED:       "#8b5cf6",
  SUBMITTED:            "#10b981",
  COMPLETE:             "#10b981",
  REJECTED:             "#ef4444",
  ON_HOLD:              "#f59e0b",
  // Form submission statuses
  DRAFT:                "#6b7280",
  PENDING:              "#f59e0b",
  SIGNED:               "#3b82f6",
  // Document statuses
  PROCESSING:           "#3b82f6",
  PROCESSED:            "#10b981",
  FAILED:               "#ef4444",
};

export const STATUS_LABELS: Record<string, string> = {
  INTAKE:               "Intake",
  DOCUMENTS_PENDING:    "Docs Pending",
  DOCUMENTS_RECEIVED:   "Docs Received",
  READY_FOR_REVIEW:     "Ready for Review",
  APPROVED:             "Approved",
  AGENT_APPROVED:       "Approved",
  SUBMITTED:            "Submitted",
  COMPLETE:             "Complete",
  REJECTED:             "Rejected",
  ON_HOLD:              "On Hold",
  DRAFT:                "Draft",
  PENDING:              "Pending",
  SIGNED:               "Signed",
  PROCESSING:           "Processing",
  PROCESSED:            "Processed",
  FAILED:               "Failed",
};
