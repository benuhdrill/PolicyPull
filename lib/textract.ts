import {
  TextractClient,
  AnalyzeDocumentCommand,
  Block,
  BlockType,
} from "@aws-sdk/client-textract";

const textract = new TextractClient({
  region: process.env.AWS_REGION ?? "us-east-1",
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
});

export interface OcrField {
  key: string;
  value: string;
  confidence: number; // 0–100
}

export interface OcrResult {
  rawText: string;
  fields: OcrField[];
  averageConfidence: number;
}

export async function extractDocumentData(
  s3Bucket: string,
  s3Key: string
): Promise<OcrResult> {
  const command = new AnalyzeDocumentCommand({
    Document: {
      S3Object: {
        Bucket: s3Bucket,
        Name: s3Key,
      },
    },
    FeatureTypes: ["FORMS", "TABLES"],
  });

  const response = await textract.send(command);
  const blocks: Block[] = response.Blocks ?? [];

  return parseBlocks(blocks);
}

function parseBlocks(blocks: Block[]): OcrResult {
  const keyMap = new Map<string, Block>();
  const valueMap = new Map<string, Block>();
  const kvRelations = new Map<string, string>();

  // Index all blocks
  for (const block of blocks) {
    if (block.BlockType === BlockType.KEY_VALUE_SET) {
      if (block.EntityTypes?.includes("KEY")) {
        keyMap.set(block.Id!, block);
      } else {
        valueMap.set(block.Id!, block);
      }
    }
  }

  // Build key→value relationships
  for (const [keyId, keyBlock] of Array.from(keyMap)) {
    for (const rel of keyBlock.Relationships ?? []) {
      if (rel.Type === "VALUE") {
        for (const valId of rel.Ids ?? []) {
          kvRelations.set(keyId, valId);
        }
      }
    }
  }

  const fields: OcrField[] = [];
  for (const [keyId, valId] of Array.from(kvRelations)) {
    const keyBlock = keyMap.get(keyId);
    const valBlock = valueMap.get(valId);
    if (!keyBlock || !valBlock) continue;

    const key = getTextFromBlock(keyBlock, blocks);
    const value = getTextFromBlock(valBlock, blocks);
    if (!key) continue;

    const confidence = Math.min(
      keyBlock.Confidence ?? 0,
      valBlock.Confidence ?? 0
    );

    fields.push({ key: key.trim(), value: value.trim(), confidence });
  }

  // Build raw text from LINE blocks
  const rawText = blocks
    .filter((b) => b.BlockType === "LINE")
    .map((b) => b.Text ?? "")
    .join("\n");

  const averageConfidence =
    fields.length > 0
      ? fields.reduce((sum, f) => sum + f.confidence, 0) / fields.length
      : 0;

  return { rawText, fields, averageConfidence };
}

function getTextFromBlock(block: Block, allBlocks: Block[]): string {
  if (block.Text) return block.Text;

  const childIds = block.Relationships?.find((r) => r.Type === "CHILD")?.Ids ?? [];
  return childIds
    .map((id) => allBlocks.find((b) => b.Id === id)?.Text ?? "")
    .join(" ");
}

// Map OCR fields to standardized policy document fields
export function mapOcrToClientFields(fields: OcrField[]): Record<string, string> {
  const fieldMap: Record<string, string> = {};

  for (const { key, value } of fields) {
    const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/g, "");

    if (/policyno|policynumber|policynum/.test(normalizedKey)) {
      fieldMap["existingPolicyNumber"] = value;
    } else if (/insuredname|nameofinsured|policyholder/.test(normalizedKey)) {
      fieldMap["clientName"] = value;
    } else if (/dateofbirth|dob|birthdate/.test(normalizedKey)) {
      fieldMap["dateOfBirth"] = value;
    } else if (/ssn|socialsecurity|taxpayer/.test(normalizedKey)) {
      fieldMap["ssn"] = value;
    } else if (/address|streetaddress/.test(normalizedKey)) {
      fieldMap["address"] = value;
    } else if (/policyamt|faceamount|deathbenefit/.test(normalizedKey)) {
      fieldMap["policyAmount"] = value;
    } else if (/carriername|insuranceco|company/.test(normalizedKey)) {
      fieldMap["carrierName"] = value;
    }
  }

  return fieldMap;
}
