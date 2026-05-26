# PolicyPull — Insurance Replacement & Surrender Automation Platform

## Overview

PolicyPull is an internal SaaS platform for licensed insurance agents and agencies that automates the paperwork workflow for life insurance policy replacements. When an agent replaces a client's existing policy with a new one, surrender/cancellation forms must be sent to the original carrier. PolicyPull streamlines this entire process from client intake through form submission.

**This is NOT a consumer-facing product.** Access is restricted to licensed agents and agency staff with verified accounts.

---

## Tech Stack

| Layer | Technology | Rationale |
|-------|-----------|-----------|
| Frontend | Next.js 14 (App Router) + TypeScript | Industry standard, SSR/SSG, excellent DX |
| UI | Tailwind CSS + shadcn/ui | Clean, professional, accessible components |
| Authentication | Auth0 | Production-grade MFA, RBAC, SSO support |
| Database | PostgreSQL + Prisma ORM | ACID compliance, relational integrity |
| Storage | AWS S3 + SSE-AES256 | Industry standard for regulated document storage |
| OCR | AWS Textract | Accurate extraction from PDFs/images |
| PDF Generation | pdf-lib | Server-side form fill and export |
| Validation | Zod | Runtime type safety at API boundaries |
| Data Fetching | TanStack Query (React Query) | Caching, optimistic updates |
| Forms | React Hook Form + Zod | Performant, validated forms |
| Email | AWS SES | Transactional notifications |
| Encryption | Node.js crypto (AES-256-GCM) | Field-level encryption for PII |

---

## Architecture

```
PolicyPull/
├── prisma/
│   └── schema.prisma          # Database schema
├── src/
│   ├── app/
│   │   ├── (auth)/            # Login, callback routes
│   │   ├── (dashboard)/       # Protected app routes
│   │   │   ├── page.tsx       # Agency dashboard
│   │   │   ├── cases/         # Replacement case management
│   │   │   ├── clients/       # Client records
│   │   │   ├── carriers/      # Carrier directory
│   │   │   ├── templates/     # Form templates (admin)
│   │   │   ├── audit/         # Audit log viewer
│   │   │   └── users/         # User management (admin)
│   │   └── api/               # REST API endpoints
│   ├── components/
│   │   ├── ui/                # shadcn/ui base components
│   │   ├── layout/            # Sidebar, header, shell
│   │   ├── cases/             # Case-specific components
│   │   ├── documents/         # Upload, viewer, OCR
│   │   └── forms/             # Form autofill, preview
│   ├── lib/
│   │   ├── auth.ts            # Auth0 helpers
│   │   ├── db.ts              # Prisma client
│   │   ├── s3.ts              # S3 upload/download/presign
│   │   ├── textract.ts        # OCR extraction
│   │   ├── encryption.ts      # AES-256-GCM field encryption
│   │   ├── audit.ts           # Audit log writer
│   │   └── pdf.ts             # PDF form fill + export
│   └── types/
│       └── index.ts           # Shared TypeScript types
└── SPEC.md
```

---

## Database Schema (Key Entities)

### Core Tables
- **agencies** — Multi-tenant root entity
- **users** — Agents, staff, admins linked to agencies
- **clients** — Encrypted PII: name, DOB, SSN, address, banking
- **cases** — A replacement workflow instance linking client + old policy + new policy
- **documents** — S3-backed file records (policy statements, voided checks, auth forms)
- **carriers** — Insurance carrier directory
- **carrier_forms** — Versioned form templates per carrier
- **form_submissions** — Instance of a filled form for a case
- **audit_logs** — Immutable action log (actor, action, entity, IP, timestamp)
- **case_notes** — Internal notes between agents/staff
- **notifications** — System notifications per user

### Case Status Flow
```
INTAKE → DOCUMENTS_PENDING → READY_FOR_REVIEW → AGENT_APPROVED → SUBMITTED → COMPLETE
                                                              ↓
                                                         REJECTED (back to INTAKE)
```

---

## Security Requirements

### Authentication & Access
- Auth0 with mandatory MFA enrollment for all users
- Role-based access: `SUPER_ADMIN` > `AGENCY_ADMIN` > `AGENT` > `STAFF`
- JWT sessions with 8-hour expiry and inactivity timeout at 30 minutes
- All API routes protected by Auth0 middleware

### Data Encryption
- **In transit**: TLS 1.2+ enforced
- **At rest**: S3 SSE-AES256 for documents
- **Field-level**: AES-256-GCM for SSN, DOB, banking info, policy numbers
- Encryption keys managed via AWS KMS (production) or environment variables (dev)

### Audit Logging
- Every create/read/update/delete on sensitive entities is logged
- Logs are append-only, never modified or deleted
- Fields logged: `user_id`, `agency_id`, `action`, `entity_type`, `entity_id`, `changes`, `ip_address`, `user_agent`, `timestamp`
- Sensitive field values are hashed in audit logs (never stored in plaintext)

### Compliance Controls
- Human approval gate: Forms can NEVER be submitted without explicit `AGENT_APPROVED` status
- Document access requires valid session + agency membership
- S3 presigned URLs expire in 15 minutes
- SOC 2 Type II ready: complete audit trail, access controls, encryption

---

## Core Workflows

### 1. New Replacement Case
1. Agent creates case → selects/creates client
2. System prompts for required documents
3. Agent uploads: policy statement, voided check, signed auth form
4. OCR extraction runs on uploaded documents
5. System pre-fills carrier surrender form with extracted data
6. Agent reviews autofilled form, makes corrections
7. Agent explicitly approves form for submission
8. Form packet exported as PDF
9. Case status updated to SUBMITTED

### 2. Document Upload
1. Agent drags/drops file
2. Client-side file type validation (PDF, PNG, JPG, TIFF)
3. Virus scan hook (ClamAV or AWS Macie)
4. Upload to S3 via presigned URL
5. Metadata record created in `documents` table
6. OCR job queued (Textract)
7. Extracted fields displayed for agent review

### 3. Form Autofill
1. Agent selects carrier
2. System loads carrier-specific form template
3. Extracted OCR data + client record mapped to form fields
4. Agent reviews each field (green = confident, yellow = needs review)
5. Agent corrects any fields
6. Agent signs off
7. PDF generated with filled fields

---

## Roles & Permissions

| Action | SUPER_ADMIN | AGENCY_ADMIN | AGENT | STAFF |
|--------|-------------|--------------|-------|-------|
| Create case | ✓ | ✓ | ✓ | - |
| View all agency cases | ✓ | ✓ | own only | assigned only |
| Approve form submission | ✓ | ✓ | own only | - |
| Manage carrier templates | ✓ | ✓ | - | - |
| View audit logs | ✓ | ✓ | - | - |
| Manage agency users | ✓ | ✓ | - | - |
| Cross-agency access | ✓ | - | - | - |

---

## API Endpoints

```
POST   /api/cases                    Create new case
GET    /api/cases                    List cases (filtered by role)
GET    /api/cases/:id               Get case detail
PATCH  /api/cases/:id               Update case
POST   /api/cases/:id/approve       Approve for submission
POST   /api/cases/:id/reject        Reject case

POST   /api/documents/upload-url    Get presigned S3 upload URL
POST   /api/documents               Register uploaded document
GET    /api/documents/:id/download  Get presigned download URL
POST   /api/documents/:id/ocr       Trigger OCR extraction

GET    /api/carriers                List carriers
GET    /api/carriers/:id/form       Get carrier form template
POST   /api/forms/:caseId/autofill  Generate autofilled form
POST   /api/forms/:caseId/export    Export form packet as PDF

GET    /api/clients                  List clients
POST   /api/clients                  Create client
GET    /api/clients/:id             Get client (decrypts PII with permission check)
PATCH  /api/clients/:id             Update client

GET    /api/audit                   List audit logs (admin only)
GET    /api/users                   List agency users (admin)
POST   /api/users/invite            Invite user to agency
```

---

## Environment Variables

```env
# Auth0
AUTH0_SECRET=
AUTH0_BASE_URL=
AUTH0_ISSUER_BASE_URL=
AUTH0_CLIENT_ID=
AUTH0_CLIENT_SECRET=

# Database
DATABASE_URL=postgresql://...

# AWS
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
AWS_S3_BUCKET=
AWS_KMS_KEY_ID=

# Encryption
ENCRYPTION_KEY=  # 32-byte hex for AES-256 (dev only; use KMS in prod)

# App
NEXT_PUBLIC_APP_URL=
```

---

## MVP Scope

### Phase 1 (This build)
- [x] Auth0 authentication with MFA
- [x] Agency dashboard with case overview
- [x] Client intake form with PII encryption
- [x] Document upload (S3 + drag-and-drop)
- [x] OCR extraction display
- [x] Carrier selection + form templates
- [x] AI-assisted form autofill
- [x] Agent review/approval gate
- [x] PDF packet export
- [x] Audit logging
- [x] Case timeline/history
- [x] Internal notes
- [x] Multi-user agency support with RBAC
- [x] Notification system

### Phase 2 (Future)
- [ ] E-signature integration (DocuSign/HelloSign)
- [ ] Direct carrier API integrations
- [ ] Automated status polling
- [ ] Billing/subscription management
- [ ] White-label for agencies
