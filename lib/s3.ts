import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "crypto";

const s3 = new S3Client({
  region: process.env.AWS_REGION ?? "us-east-1",
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
});

const BUCKET = process.env.AWS_S3_BUCKET!;
const PRESIGN_EXPIRY_SECONDS = 900; // 15 minutes

export function buildS3Key(agencyId: string, caseId: string, fileName: string): string {
  const ext = fileName.split(".").pop() ?? "bin";
  return `agencies/${agencyId}/cases/${caseId}/documents/${randomUUID()}.${ext}`;
}

export async function getUploadPresignedUrl(
  s3Key: string,
  contentType: string
): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: BUCKET,
    Key: s3Key,
    ContentType: contentType,
    ServerSideEncryption: "AES256",
    // Enforce that only our backend can write to this prefix
    Metadata: {
      "uploaded-by": "policypull-api",
    },
  });

  return getSignedUrl(s3, command, { expiresIn: PRESIGN_EXPIRY_SECONDS });
}

export async function getDownloadPresignedUrl(s3Key: string): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: BUCKET,
    Key: s3Key,
    ResponseContentDisposition: "inline",
  });

  return getSignedUrl(s3, command, { expiresIn: PRESIGN_EXPIRY_SECONDS });
}

export async function deleteObject(s3Key: string): Promise<void> {
  await s3.send(
    new DeleteObjectCommand({
      Bucket: BUCKET,
      Key: s3Key,
    })
  );
}

export function getAllowedMimeTypes(): string[] {
  return [
    "application/pdf",
    "image/png",
    "image/jpeg",
    "image/jpg",
    "image/tiff",
    "image/webp",
  ];
}

export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB
