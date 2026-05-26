// HIPAA-compliant fax abstraction.
// Supported providers: sfax (HIPAA BAA available), faxplus, console (dev/test).
// Set FAX_PROVIDER env var to select.

export interface FaxResult {
  faxId: string;
  status: "queued" | "sending" | "sent" | "failed";
  message?: string;
  pages?: number;
}

export interface FaxStatusResult {
  faxId: string;
  status: "queued" | "sending" | "sent" | "failed";
  sentAt?: Date;
  pages?: number;
  errorMessage?: string;
}

export interface SendFaxOptions {
  toNumber: string;       // E.164 or 10-digit US, e.g. "+18005551234" or "8005551234"
  subject?: string;
  pdfBytes: Uint8Array;   // The filled PDF to send
  callerIdNumber?: string;
}

interface FaxProvider {
  send(opts: SendFaxOptions): Promise<FaxResult>;
  getStatus(faxId: string): Promise<FaxStatusResult>;
}

// ─── Sfax Provider (HIPAA BAA available) ─────────────────────────────────────
// Docs: https://www.sfaxme.com/developer/
// Auth: HMAC-SHA256 signed requests with API key

class SfaxProvider implements FaxProvider {
  private readonly apiKey: string;
  private readonly username: string;
  private readonly baseUrl = "https://api.sfaxme.com/api";

  constructor() {
    this.apiKey = process.env.SFAX_API_KEY ?? "";
    this.username = process.env.SFAX_USERNAME ?? "";
    if (!this.apiKey || !this.username) {
      throw new Error("SFAX_API_KEY and SFAX_USERNAME are required");
    }
  }

  async send(opts: SendFaxOptions): Promise<FaxResult> {
    const toNumber = normalizePhoneNumber(opts.toNumber);
    const base64Pdf = Buffer.from(opts.pdfBytes).toString("base64");
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const token = await buildSfaxToken(this.apiKey, timestamp);

    const body = {
      ToFaxNumber: toNumber,
      Subject: opts.subject ?? "PolicyPull — Surrender Form",
      Attachments: [
        {
          FileName: "surrender-form.pdf",
          FileContent: base64Pdf,
          FileType: "pdf",
        },
      ],
    };

    const res = await fetch(`${this.baseUrl}/SendFax`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Token token="${token}", username="${this.username}", timestamp="${timestamp}"`,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new FaxError(`Sfax send failed (${res.status}): ${text}`);
    }

    const json = await res.json();
    if (!json.isSuccess) {
      throw new FaxError(`Sfax error: ${json.message ?? "Unknown error"}`);
    }

    return {
      faxId: json.faxId ?? json.FaxId ?? String(Date.now()),
      status: "queued",
      pages: json.pageCount,
    };
  }

  async getStatus(faxId: string): Promise<FaxStatusResult> {
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const token = await buildSfaxToken(this.apiKey, timestamp);

    const res = await fetch(`${this.baseUrl}/GetFaxStatus?faxId=${faxId}`, {
      headers: {
        Authorization: `Token token="${token}", username="${this.username}", timestamp="${timestamp}"`,
      },
    });

    if (!res.ok) {
      throw new FaxError(`Sfax status check failed (${res.status})`);
    }

    const json = await res.json();
    const rawStatus: string = json.status ?? json.Status ?? "";

    return {
      faxId,
      status: mapSfaxStatus(rawStatus),
      pages: json.pageCount,
      sentAt: json.sentAt ? new Date(json.sentAt) : undefined,
      errorMessage: json.errorMessage,
    };
  }
}

// ─── Fax.Plus Provider ────────────────────────────────────────────────────────
// Docs: https://www.fax.plus/api/

class FaxPlusProvider implements FaxProvider {
  private readonly apiKey: string;
  private readonly accountId: string;
  private readonly baseUrl = "https://restapi.fax.plus/v3";

  constructor() {
    this.apiKey = process.env.FAXPLUS_API_KEY ?? "";
    this.accountId = process.env.FAXPLUS_ACCOUNT_NUMBER ?? "";
    if (!this.apiKey || !this.accountId) {
      throw new Error("FAXPLUS_API_KEY and FAXPLUS_ACCOUNT_NUMBER are required");
    }
  }

  async send(opts: SendFaxOptions): Promise<FaxResult> {
    const toNumber = normalizePhoneNumber(opts.toNumber);
    const base64Pdf = Buffer.from(opts.pdfBytes).toString("base64");

    // Step 1: upload file
    const uploadRes = await fetch(`${this.baseUrl}/accounts/${this.accountId}/files`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-fax-clientid": this.accountId,
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        name: "surrender-form.pdf",
        content: base64Pdf,
        content_type: "application/pdf",
      }),
    });

    if (!uploadRes.ok) {
      throw new FaxError(`Fax.Plus upload failed (${uploadRes.status})`);
    }
    const { id: fileId } = await uploadRes.json();

    // Step 2: send fax
    const sendRes = await fetch(`${this.baseUrl}/accounts/${this.accountId}/outbox`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-fax-clientid": this.accountId,
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        to: [toNumber],
        files: [fileId],
        comment: { tags: ["policypull", "surrender"] },
      }),
    });

    if (!sendRes.ok) {
      throw new FaxError(`Fax.Plus send failed (${sendRes.status})`);
    }

    const json = await sendRes.json();
    return {
      faxId: json.id ?? String(Date.now()),
      status: "queued",
    };
  }

  async getStatus(faxId: string): Promise<FaxStatusResult> {
    const res = await fetch(`${this.baseUrl}/accounts/${this.accountId}/outbox/${faxId}`, {
      headers: {
        "x-fax-clientid": this.accountId,
        Authorization: `Bearer ${this.apiKey}`,
      },
    });

    if (!res.ok) {
      throw new FaxError(`Fax.Plus status check failed (${res.status})`);
    }

    const json = await res.json();
    const rawStatus: string = json.status ?? "";

    return {
      faxId,
      status: mapFaxPlusStatus(rawStatus),
      pages: json.pages,
      sentAt: json.submit_time ? new Date(json.submit_time * 1000) : undefined,
    };
  }
}

// ─── Console Provider (dev/test — logs instead of sending) ───────────────────

class ConsoleFaxProvider implements FaxProvider {
  async send(opts: SendFaxOptions): Promise<FaxResult> {
    const faxId = `dev-fax-${Date.now()}`;
    console.log(
      `[FAX DEV] Would send ${opts.pdfBytes.length} byte PDF to ${opts.toNumber}`,
      { subject: opts.subject, faxId }
    );
    return { faxId, status: "sent", pages: 1, message: "Console provider: fax logged, not sent" };
  }

  async getStatus(faxId: string): Promise<FaxStatusResult> {
    return { faxId, status: "sent" };
  }
}

// ─── Factory ──────────────────────────────────────────────────────────────────

function getProvider(): FaxProvider {
  const provider = (process.env.FAX_PROVIDER ?? "console").toLowerCase();
  switch (provider) {
    case "sfax":
      return new SfaxProvider();
    case "faxplus":
      return new FaxPlusProvider();
    default:
      return new ConsoleFaxProvider();
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

export async function sendFax(opts: SendFaxOptions): Promise<FaxResult> {
  const provider = getProvider();
  return provider.send(opts);
}

export async function getFaxStatus(faxId: string): Promise<FaxStatusResult> {
  const provider = getProvider();
  return provider.getStatus(faxId);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

export class FaxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FaxError";
  }
}

function normalizePhoneNumber(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return raw; // pass through if already E.164 or unknown format
}

async function buildSfaxToken(apiKey: string, timestamp: string): Promise<string> {
  const { createHmac } = await import("crypto");
  return createHmac("sha256", apiKey).update(timestamp).digest("hex");
}

function mapSfaxStatus(raw: string): FaxStatusResult["status"] {
  const s = raw.toLowerCase();
  if (s === "success" || s === "sent") return "sent";
  if (s === "failed" || s === "error") return "failed";
  if (s === "sending" || s === "inprogress") return "sending";
  return "queued";
}

function mapFaxPlusStatus(raw: string): FaxStatusResult["status"] {
  const s = raw.toLowerCase();
  if (s === "success" || s === "sent") return "sent";
  if (s === "failed" || s === "error" || s === "cancelled") return "failed";
  if (s === "sending") return "sending";
  return "queued";
}
