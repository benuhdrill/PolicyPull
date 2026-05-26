import { getSessionUser, canManageCase } from "@/lib/auth";
import { db } from "@/lib/db";
import { redirect, notFound } from "next/navigation";
import { Header } from "@/components/layout/Header";
import { CaseStatusBadge } from "@/components/cases/CaseStatusBadge";
import { CaseTimeline } from "@/components/cases/CaseTimeline";
import { DocumentList } from "@/components/documents/DocumentList";
import { FormSubmissionPanel } from "@/components/forms/FormSubmissionPanel";
import { CaseNotes } from "@/components/cases/CaseNotes";
import { formatDate, formatDateTime } from "@/lib/utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { getDownloadPresignedUrl } from "@/lib/s3";
import {
  FileText,
  User,
  Building2,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Upload,
} from "lucide-react";
import { CaseApprovalButton } from "@/components/cases/CaseApprovalButton";

export default async function CaseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const caseRecord = await db.case.findFirst({
    where: { id, agencyId: user.agencyId },
    include: {
      client: true,
      agent: { select: { id: true, firstName: true, lastName: true, email: true } },
      assignedTo: { select: { id: true, firstName: true, lastName: true, email: true } },
      carrier: true,
      documents: {
        where: { isDeleted: false },
        orderBy: { createdAt: "desc" },
      },
      formSubmissions: {
        include: {
          carrierForm: {
            select: {
              name: true,
              carrierId: true,
              carrier: { select: { name: true, faxNumber: true } },
            },
          },
          approvedBy: { select: { firstName: true, lastName: true } },
        },
        orderBy: { createdAt: "desc" },
      },
      notes: {
        include: { author: { select: { firstName: true, lastName: true, avatarUrl: true } } },
        orderBy: { createdAt: "desc" },
      },
      events: { orderBy: { createdAt: "desc" }, take: 30 },
    },
  });

  if (!caseRecord) notFound();

  const canManage = canManageCase(user, caseRecord.agentId);

  // Generate presigned download URLs for documents
  const docsWithUrls = await Promise.all(
    caseRecord.documents.map(async (doc) => ({
      ...doc,
      downloadUrl: await getDownloadPresignedUrl(doc.s3Key),
    }))
  );

  const statusFlow = ["INTAKE", "DOCUMENTS_PENDING", "READY_FOR_REVIEW", "AGENT_APPROVED", "SUBMITTED", "COMPLETE"];
  const currentStep = statusFlow.indexOf(caseRecord.status);

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <Header
        title={`Case ${caseRecord.caseNumber}`}
        subtitle={`${caseRecord.client.firstName} ${caseRecord.client.lastName}`}
      />

      <div className="flex-1 overflow-y-auto">
        {/* Case header bar */}
        <div className="bg-white border-b px-6 py-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 flex-wrap">
              <CaseStatusBadge status={caseRecord.status} />
              {caseRecord.priority >= 2 && (
                <Badge variant="destructive" className="gap-1">
                  <AlertTriangle className="h-3 w-3" /> Urgent
                </Badge>
              )}
              {caseRecord.dueDate && (
                <div className="flex items-center gap-1 text-xs text-gray-500">
                  <Calendar className="h-3.5 w-3.5" />
                  Due {formatDate(caseRecord.dueDate)}
                </div>
              )}
              <div className="flex items-center gap-1 text-xs text-gray-500">
                <User className="h-3.5 w-3.5" />
                {caseRecord.agent.firstName} {caseRecord.agent.lastName}
              </div>
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              {canManage && caseRecord.status === "READY_FOR_REVIEW" && (
                <CaseApprovalButton caseId={caseRecord.id} />
              )}
              {canManage && (
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/dashboard/cases/${caseRecord.id}/edit`}>Edit</Link>
                </Button>
              )}
            </div>
          </div>

          {/* Status progress bar */}
          {!["COMPLETE","REJECTED","ON_HOLD"].includes(caseRecord.status) && (
            <div className="mt-4 flex items-center gap-1">
              {["Intake","Docs","Review","Approved","Submitted","Complete"].map((label, i) => (
                <div key={label} className="flex items-center gap-1 flex-1 min-w-0">
                  <div className={`h-1.5 flex-1 rounded-full transition-colors ${
                    i <= currentStep ? "bg-blue-500" : "bg-gray-100"
                  }`} />
                  {i === currentStep && (
                    <span className="text-[10px] text-blue-600 font-medium whitespace-nowrap hidden sm:block">{label}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Main content tabs */}
        <div className="p-6">
          <Tabs defaultValue="overview" className="space-y-4">
            <TabsList>
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="documents">
                Documents
                <span className="ml-1.5 rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold">
                  {caseRecord.documents.length}
                </span>
              </TabsTrigger>
              <TabsTrigger value="forms">Forms</TabsTrigger>
              <TabsTrigger value="timeline">Timeline</TabsTrigger>
              <TabsTrigger value="notes">Notes</TabsTrigger>
            </TabsList>

            {/* Overview tab */}
            <TabsContent value="overview" className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Client info */}
                <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
                  <h3 className="text-sm font-semibold text-gray-900 mb-4 flex items-center gap-2">
                    <User className="h-4 w-4 text-gray-400" /> Client Information
                  </h3>
                  <dl className="space-y-2">
                    {[
                      ["Name", `${caseRecord.client.firstName} ${caseRecord.client.lastName}`],
                      ["Email", caseRecord.client.email ?? "—"],
                      ["Phone", caseRecord.client.phone ?? "—"],
                      ["Address", [caseRecord.client.addressLine1, caseRecord.client.city, caseRecord.client.state, caseRecord.client.zip].filter(Boolean).join(", ") || "—"],
                      ["SSN Last 4", caseRecord.client.ssnLast4 ? `***-**-${caseRecord.client.ssnLast4}` : "—"],
                    ].map(([label, value]) => (
                      <div key={label} className="flex gap-3 text-sm">
                        <dt className="w-28 flex-shrink-0 text-gray-500">{label}</dt>
                        <dd className="text-gray-900 font-medium">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>

                {/* Policy info */}
                <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
                  <h3 className="text-sm font-semibold text-gray-900 mb-4 flex items-center gap-2">
                    <FileText className="h-4 w-4 text-gray-400" /> Policy Information
                  </h3>
                  <dl className="space-y-2">
                    {[
                      ["Existing Policy #", caseRecord.existingPolicyNumber ?? "—"],
                      ["Policy Type", caseRecord.existingPolicyType ?? "—"],
                      ["Face Amount", caseRecord.existingPolicyAmount ?? "—"],
                      ["Carrier", caseRecord.carrier?.name ?? "—"],
                      ["New Policy #", caseRecord.newPolicyNumber ?? "—"],
                      ["New Carrier", caseRecord.newCarrierName ?? "—"],
                    ].map(([label, value]) => (
                      <div key={label} className="flex gap-3 text-sm">
                        <dt className="w-28 flex-shrink-0 text-gray-500">{label}</dt>
                        <dd className="text-gray-900 font-mono text-xs font-medium">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </div>

              {/* Documents checklist */}
              <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                    <Upload className="h-4 w-4 text-gray-400" /> Required Documents
                  </h3>
                  <Button size="sm" variant="outline" asChild>
                    <Link href={`/dashboard/cases/${caseRecord.id}?tab=documents`}>
                      Upload Documents
                    </Link>
                  </Button>
                </div>
                <div className="space-y-2">
                  {[
                    { type: "POLICY_STATEMENT", label: "Policy Statement" },
                    { type: "VOIDED_CHECK", label: "Voided Check" },
                    { type: "AUTH_FORM", label: "Signed Authorization Form" },
                  ].map(({ type, label }) => {
                    const hasDoc = caseRecord.documents.some((d) => d.type === type && !d.isDeleted);
                    return (
                      <div key={type} className="flex items-center gap-3 text-sm">
                        {hasDoc ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-500 flex-shrink-0" />
                        ) : (
                          <Clock className="h-4 w-4 text-amber-400 flex-shrink-0" />
                        )}
                        <span className={hasDoc ? "text-gray-700" : "text-gray-400"}>{label}</span>
                        {!hasDoc && <span className="text-xs text-amber-600 font-medium">Pending</span>}
                      </div>
                    );
                  })}
                </div>
              </div>
            </TabsContent>

            {/* Documents tab */}
            <TabsContent value="documents">
              <DocumentList
                caseId={caseRecord.id}
                documents={docsWithUrls.map((d) => ({
                  id: d.id,
                  type: d.type,
                  status: d.status,
                  fileName: d.fileName,
                  fileSize: d.fileSize,
                  mimeType: d.mimeType,
                  createdAt: d.createdAt.toISOString(),
                  ocrConfidence: d.ocrConfidence,
                  downloadUrl: d.downloadUrl,
                }))}
                canUpload={canManage}
              />
            </TabsContent>

            {/* Forms tab */}
            <TabsContent value="forms">
              <FormSubmissionPanel
                caseId={caseRecord.id}
                carrierId={caseRecord.carrierId}
                submissions={caseRecord.formSubmissions.map((s) => ({
                  id: s.id,
                  status: s.status,
                  carrierFormName: s.carrierForm.name,
                  carrierId: s.carrierForm.carrierId,
                  carrierName: s.carrierForm.carrier?.name ?? caseRecord.carrier?.name ?? "",
                  carrierFaxNumber: s.carrierForm.carrier?.faxNumber ?? caseRecord.carrier?.faxNumber ?? null,
                  approvedByName: s.approvedBy
                    ? `${s.approvedBy.firstName} ${s.approvedBy.lastName}`
                    : null,
                  approvedAt: s.approvedAt?.toISOString() ?? null,
                  submittedAt: s.submittedAt?.toISOString() ?? null,
                  faxStatus: s.faxStatus ?? null,
                  faxNumber: s.faxNumber ?? null,
                  faxedAt: s.faxedAt?.toISOString() ?? null,
                  createdAt: s.createdAt.toISOString(),
                }))}
                canApprove={canManage}
              />
            </TabsContent>

            {/* Timeline tab */}
            <TabsContent value="timeline">
              <CaseTimeline
                events={caseRecord.events.map((e) => ({
                  id: e.id,
                  eventType: e.eventType,
                  title: e.title,
                  description: e.description,
                  actorId: e.actorId,
                  createdAt: e.createdAt.toISOString(),
                }))}
                createdAt={caseRecord.createdAt.toISOString()}
              />
            </TabsContent>

            {/* Notes tab */}
            <TabsContent value="notes">
              <CaseNotes
                caseId={caseRecord.id}
                notes={caseRecord.notes.map((n) => ({
                  id: n.id,
                  content: n.content,
                  isInternal: n.isInternal,
                  authorName: `${n.author.firstName} ${n.author.lastName}`,
                  authorAvatar: n.author.avatarUrl,
                  createdAt: n.createdAt.toISOString(),
                }))}
                canAdd={true}
              />
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
