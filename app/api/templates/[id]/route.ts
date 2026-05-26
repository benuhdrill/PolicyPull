import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser, canManageTemplates, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { z } from "zod";

const UpdateTemplateSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().optional(),
  version: z.string().optional(),
  pdfType: z.enum(["FLAT", "INTERACTIVE"]).optional(),
  pdfTemplateS3Key: z.string().optional(),
  pdfPageCount: z.number().int().positive().optional(),
  templateJson: z.string().optional(),
  isActive: z.boolean().optional(),
});

// GET /api/templates/[id]
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const user = await requireSessionUser();

    const template = await db.carrierForm.findFirst({
      where: {
        id,
        OR: [{ agencyId: user.agencyId }, { agencyId: null }],
      },
      include: {
        carrier: { select: { id: true, name: true, faxNumber: true, logoUrl: true } },
      },
    });

    if (!template) {
      return NextResponse.json({ error: "Template not found" }, { status: 404 });
    }

    return NextResponse.json({ data: template });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Failed to fetch template" }, { status: 500 });
  }
}

// PATCH /api/templates/[id] — Update template (e.g. re-map fields when form changes)
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const user = await requireSessionUser();
    if (!canManageTemplates(user)) {
      return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
    }

    const existing = await db.carrierForm.findFirst({
      where: {
        id,
        OR: [{ agencyId: user.agencyId }, { agencyId: null }],
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Template not found" }, { status: 404 });
    }

    const body = await req.json();
    const parsed = UpdateTemplateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request", details: parsed.error.issues }, { status: 400 });
    }

    const data = parsed.data;

    if (data.templateJson !== undefined) {
      try {
        const fields = JSON.parse(data.templateJson);
        if (!Array.isArray(fields)) throw new Error("must be array");
      } catch {
        return NextResponse.json({ error: "templateJson must be a valid JSON array" }, { status: 400 });
      }
    }

    const updated = await db.carrierForm.update({
      where: { id },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.description !== undefined && { description: data.description }),
        ...(data.version !== undefined && { version: data.version }),
        ...(data.pdfType !== undefined && { pdfType: data.pdfType }),
        ...(data.pdfTemplateS3Key !== undefined && { pdfTemplateS3Key: data.pdfTemplateS3Key }),
        ...(data.pdfPageCount !== undefined && { pdfPageCount: data.pdfPageCount }),
        ...(data.templateJson !== undefined && { templateJson: data.templateJson }),
        ...(data.isActive !== undefined && { isActive: data.isActive }),
      },
      include: {
        carrier: { select: { id: true, name: true, faxNumber: true } },
      },
    });

    await writeAuditLog({
      userId: user.id,
      agencyId: user.agencyId,
      action: "UPDATE",
      entityType: "carrier_form",
      entityId: id,
      changes: data as Record<string, unknown>,
    });

    return NextResponse.json({ data: updated });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    console.error("[Update Template]", err);
    return NextResponse.json({ error: "Failed to update template" }, { status: 500 });
  }
}

// DELETE /api/templates/[id] — Soft-delete (set isActive = false)
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const user = await requireSessionUser();
    if (!canManageTemplates(user)) {
      return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
    }

    const existing = await db.carrierForm.findFirst({
      where: {
        id,
        OR: [{ agencyId: user.agencyId }, { agencyId: null }],
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Template not found" }, { status: 404 });
    }

    await db.carrierForm.update({
      where: { id },
      data: { isActive: false },
    });

    await writeAuditLog({
      userId: user.id,
      agencyId: user.agencyId,
      action: "DELETE",
      entityType: "carrier_form",
      entityId: id,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Failed to delete template" }, { status: 500 });
  }
}
