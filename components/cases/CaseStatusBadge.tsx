import { Badge } from "@/components/ui/badge";
import { CaseStatus } from "@/types";

const STATUS_CONFIG: Record<CaseStatus, { label: string; variant: "default" | "secondary" | "success" | "warning" | "destructive" | "info" | "purple" | "outline" }> = {
  INTAKE: { label: "Intake", variant: "secondary" },
  DOCUMENTS_PENDING: { label: "Docs Pending", variant: "warning" },
  READY_FOR_REVIEW: { label: "Ready to Review", variant: "info" },
  AGENT_APPROVED: { label: "Approved", variant: "success" },
  SUBMITTED: { label: "Submitted", variant: "purple" },
  COMPLETE: { label: "Complete", variant: "success" },
  REJECTED: { label: "Rejected", variant: "destructive" },
  ON_HOLD: { label: "On Hold", variant: "secondary" },
};

export function CaseStatusBadge({ status }: { status: CaseStatus }) {
  const config = STATUS_CONFIG[status] ?? { label: status, variant: "secondary" as const };
  return <Badge variant={config.variant}>{config.label}</Badge>;
}
