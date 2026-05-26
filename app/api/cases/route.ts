import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { encryptIfPresent } from "@/lib/encryption";
import { generateCaseNumber } from "@/lib/utils";
import { z } from "zod";
import { AuthError } from "@/lib/auth";

const createCaseSchema = z.object({
  clientId: z.string().optional(),
  newClient: z.object({
    firstName: z.string().min(1),
    lastName: z.string().min(1),
    email: z.string().email().optional(),
    phone: z.string().optional(),
    dateOfBirth: z.string().min(1),
    ssn: z.string().optional(),
    ssnLast4: z.string().length(4).optional(),
    addressLine1: z.string().optional(),
    addressLine2: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    zip: z.string().optional(),
  }).optional(),
  carrierId: z.string().optional(),
  existingPolicyNumber: z.string().optional(),
  existingPolicyType: z.string().optional(),
  existingPolicyAmount: z.string().optional(),
  newPolicyNumber: z.string().optional(),
  newCarrierName: z.string().optional(),
  dueDate: z.string().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireSessionUser();

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const page = parseInt(searchParams.get("page") ?? "1");
    const pageSize = 25;

    const cases = await db.case.findMany({
      where: {
        agencyId: user.agencyId,
        ...(user.role === "AGENT" ? { agentId: user.id } : {}),
        ...(status ? { status: status as any } : {}),
      },
      orderBy: { updatedAt: "desc" },
      take: pageSize,
      skip: (page - 1) * pageSize,
      include: {
        client: { select: { firstName: true, lastName: true } },
        carrier: { select: { name: true } },
        agent: { select: { firstName: true, lastName: true } },
        _count: { select: { documents: true } },
      },
    });

    await writeAuditLog({
      userId: user.id,
      agencyId: user.agencyId,
      action: "READ",
      entityType: "case_list",
    });

    return NextResponse.json({ data: cases });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireSessionUser();
    const body = createCaseSchema.parse(await req.json());

    let clientId = body.clientId;

    // Create new client if provided
    if (!clientId && body.newClient) {
      const nc = body.newClient;
      const newClient = await db.client.create({
        data: {
          agencyId: user.agencyId,
          firstName: nc.firstName,
          lastName: nc.lastName,
          email: nc.email,
          phone: nc.phone,
          dobEncrypted: encryptIfPresent(nc.dateOfBirth)!,
          ssnEncrypted: encryptIfPresent(nc.ssn),
          ssnLast4: nc.ssnLast4,
          addressLine1: nc.addressLine1,
          city: nc.city,
          state: nc.state,
          zip: nc.zip,
        },
      });
      clientId = newClient.id;

      await writeAuditLog({
        userId: user.id,
        agencyId: user.agencyId,
        action: "CREATE",
        entityType: "client",
        entityId: newClient.id,
      });
    }

    if (!clientId) {
      return NextResponse.json({ error: "clientId or newClient is required" }, { status: 400 });
    }

    const caseNumber = generateCaseNumber();

    const newCase = await db.case.create({
      data: {
        caseNumber,
        agencyId: user.agencyId,
        clientId,
        agentId: user.id,
        carrierId: body.carrierId,
        existingPolicyNumber: body.existingPolicyNumber,
        existingPolicyType: body.existingPolicyType,
        existingPolicyAmount: body.existingPolicyAmount,
        newPolicyNumber: body.newPolicyNumber,
        newCarrierName: body.newCarrierName,
        dueDate: body.dueDate ? new Date(body.dueDate) : undefined,
        status: "INTAKE",
      },
    });

    // Log initial case event
    await db.caseEvent.create({
      data: {
        caseId: newCase.id,
        actorId: user.id,
        eventType: "case_created",
        title: "Case created",
        description: `Replacement case ${caseNumber} opened by ${user.firstName} ${user.lastName}`,
      },
    });

    await writeAuditLog({
      userId: user.id,
      agencyId: user.agencyId,
      action: "CREATE",
      entityType: "case",
      entityId: newCase.id,
      changes: { caseNumber, clientId },
    });

    return NextResponse.json({ id: newCase.id, caseNumber }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Validation failed", details: err.errors }, { status: 400 });
    }
    console.error("[POST /api/cases]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
