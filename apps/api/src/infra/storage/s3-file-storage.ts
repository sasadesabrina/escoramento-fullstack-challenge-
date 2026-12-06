import {
  DeleteObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { AppError } from "../../shared/errors/app-error";
import { FileStorage, UploadFileInput } from "./file-storage.interface";

export interface S3FileStorageOptions {
  endpoint: string;
  publicEndpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
}

export function sanitizeDownloadName(originalName: string): string {
  const sanitized = originalName
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/[\\/]/g, "-")
    .replace(/^[. ]+|[. ]+$/g, "")
    .trim();
  return sanitized || "document";
}

export class S3FileStorage implements FileStorage {
  private readonly bucket: string;
  private readonly internalClient: S3Client;
  private readonly publicClient: S3Client;

  private logStorageError(operation: string, key: string, error: unknown): void {
    console.error("storage_operation_failed", {
      operation,
      bucket: this.bucket,
      key,
      errorName: error instanceof Error ? error.name : "UnknownError",
      errorCode: typeof error === "object" && error !== null && "Code" in error
        ? String(error.Code)
        : undefined,
      httpStatusCode: typeof error === "object" && error !== null && "$metadata" in error
        ? (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode
        : undefined,
      message: error instanceof Error ? error.message : String(error)
    });
  }

  constructor(options: S3FileStorageOptions) {
    this.bucket = options.bucket;
    const credentials = {
      accessKeyId: options.accessKeyId,
      secretAccessKey: options.secretAccessKey
    };
    this.internalClient = new S3Client({
      endpoint: options.endpoint,
      region: options.region,
      credentials,
      forcePathStyle: options.forcePathStyle,
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED"
    });
    this.publicClient = new S3Client({
      endpoint: options.publicEndpoint,
      region: options.region,
      credentials,
      forcePathStyle: options.forcePathStyle,
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED"
    });
  }

  async upload(input: UploadFileInput): Promise<void> {
    try {
      await this.internalClient.send(new PutObjectCommand({
        Bucket: this.bucket,
        Key: input.key,
        Body: input.body,
        ContentType: input.mimeType,
        Metadata: {
          "original-name": sanitizeDownloadName(input.originalName)
        }
      }));
    } catch (error: unknown) {
      this.logStorageError("upload", input.key, error);
      throw new AppError(503, "STORAGE_UNAVAILABLE", "Serviço de armazenamento indisponível");
    }
  }

  async delete(key: string): Promise<void> {
    try {
      await this.internalClient.send(new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key
      }));
    } catch (error: unknown) {
      this.logStorageError("delete", key, error);
      throw new AppError(503, "STORAGE_UNAVAILABLE", "Serviço de armazenamento indisponível");
    }
  }

  async getSignedDownloadUrl(key: string, originalName: string, expiresInSeconds: number): Promise<string> {
    const safeName = sanitizeDownloadName(originalName);
    const asciiName = safeName.replace(/[^\x20-\x7E]/g, "-");
    const utf8Name = encodeURIComponent(safeName).replace(/[!'()*]/g, (character) =>
      `%${character.charCodeAt(0).toString(16).toUpperCase()}`
    );

    try {
      return await getSignedUrl(
        this.publicClient,
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: key,
          ResponseContentDisposition: `attachment; filename="${asciiName}"; filename*=UTF-8''${utf8Name}`
        }),
        { expiresIn: expiresInSeconds }
      );
    } catch (error: unknown) {
      this.logStorageError("getSignedDownloadUrl", key, error);
      throw new AppError(503, "STORAGE_UNAVAILABLE", "Serviço de armazenamento indisponível");
    }
  }

  async exists(key: string): Promise<boolean> {
    try {
      await this.internalClient.send(new HeadObjectCommand({
        Bucket: this.bucket,
        Key: key
      }));
      return true;
    } catch (error: unknown) {
      if (typeof error === "object" && error !== null && "$metadata" in error) {
        const metadata = (error as { $metadata?: { httpStatusCode?: number } }).$metadata;
        if (metadata?.httpStatusCode === 404) {
          return false;
        }
      }
      throw new AppError(503, "STORAGE_UNAVAILABLE", "Serviço de armazenamento indisponível");
    }
  }
}
