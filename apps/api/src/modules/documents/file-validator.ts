import { AppError } from "../../shared/errors/app-error";
import { RequestDocumentData } from "../requests/request.model";

export function sanitizeOriginalName(originalName: string): string {
  const basename = originalName.replace(/[\\/]/g, "-");
  const sanitized = basename
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\.\./g, "-")
    .replace(/^[. ]+|[. ]+$/g, "")
    .trim();
  return (sanitized || "document").slice(0, 255);
}

export function detectMimeType(buffer: Buffer): RequestDocumentData["mimeType"] {
  if (buffer.length >= 5 && buffer.subarray(0, 5).equals(Buffer.from("%PDF-", "binary"))) {
    return "application/pdf";
  }
  const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(pngSignature)) {
    return "image/png";
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  throw new AppError(415, "UNSUPPORTED_FILE_TYPE", "Tipo de arquivo não suportado");
}

export function generateOpaqueStorageKey(extension: "pdf" | "png" | "jpg", randomUuid: () => string): string {
  return `documents/${randomUuid()}.${extension}`;
}
