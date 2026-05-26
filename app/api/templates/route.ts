import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser, canManageTemplates, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { z } from "zod";

const CreateTemplateSchema = z.object({
  carrierId: z.string().min(1),
  name: z.string().min(1).max(200),
  description: z.string().optional(),
  version: z.string().default("1.0"),
  pdfType: z.enum(["FLAT", "INTERACTIVE"]),
  pdfTemplateS3Key: z.string().min(1),
  pdfPageCount: z.number().int().positive().default(1),
  templateJson: z.string().default("[]"),
});

// POST /api/templates — Create a new carrier form template
export async function POST(req: NextRequest) {
  try {
    const user = await requireSessionUser();
    if (!canManageTemplates(user)) {
      return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
    }

    const body = await req.json();
    const parsed = CreateTemplateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request", details: parsed.error.issues }, { status: 400 });
    }

    const data = parsed.data;

    // Verify carrier exists
    const carrier = await db.carrier.findUnique({ where: { id: data.carrierId } });
    if (!carrier) {
      return NextResponse.json({ error: "Carrier not found" }, { status: 404 });
    }

    // Validate templateJson is a valid JSON array
    try {
      const fields = JSON.parse(data.templateJson);
      if (!Array.isArray(fields)) throw new Error("must be an array");
    } catch {
      return NextResponse.json({ error: "templateJson must be a valid JSON array" }, { status: 400 });
    }

    const template = await db.carrierForm.create({
      data: {
        carrierId: data.carrierId,
        agencyId: user.agencyId,
        name: data.name,
        description: data.description ?? `${data.name} - ${data.version}`,
        version: data.version,
        pdfType: data.pdfType,
        pdfTemplateS3Key: data.pdfTemplateS3Key,
        pdfPageCount: data.pdfPageCount,
        templateJson: data.templateJson,
        isActive: true,
      },
      include: { carrier: { select: { name: true } } },
    });

    await writeAuditLog({
      userId: user.id,
      agencyId: user.agencyId,
      action: "CREATE",
      entityType: "carrier_form",
      entityId: template.id,
      changes: { name: data.name, carrierId: data.carrierId, pdfType: data.pdfType },
    });

    return NextResponse.json({ data: template }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    console.error("[Create Template]", err);
    return NextResponse.json({ error: "Failed to create template" }, { status: 500 });
  }
}

// GET /api/templates — List templates for this agency (+ global)
export async function GET(req: NextRequest) {
  try {
    const user = await requireSessionUser();

    const { searchParams } = new URL(req.url);
    const carrierId = searchParams.get("carrierId");
    const activeOnly = searchParams.get("active") !== "false";

    const templates = await db.carrierForm.findMany({
      where: {
        ...(carrierId ? { carrierId } : {}),
        ...(activeOnly ? { isActive: true } : {}),
        OR: [
          { agencyId: user.agencyId },
          { agencyId: null }, // global templates
        ],
      },
      include: {
        carrier: { select: { id: true, name: true, faxNumber: true } },
      },
      orderBy: [{ carrier: { name: "asc" } }, { name: "asc" }],
    });

    return NextResponse.json({ data: templates });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Failed to list templates" }, { status: 500 });
  }
}
