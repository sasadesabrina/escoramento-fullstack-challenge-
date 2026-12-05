import { randomUUID } from "node:crypto";
import { NextFunction, Request, Response, Router } from "express";
import { createAdminAuthMiddleware } from "../../middlewares/admin-auth.middleware";
import { documentUploadMiddleware, MAX_FILE_SIZE } from "../../middlewares/upload.middleware";
import { AppError } from "../../shared/errors/app-error";
import { FileStorage } from "../../infra/storage/file-storage.interface";
import { RequestStore } from "../requests/request-store.interface";
import { RequestDocumentData, toDocumentResponse } from "../requests/request.model";
import { detectMimeType, generateOpaqueStorageKey, sanitizeOriginalName } from "./file-validator";

export interface AdminDocumentRoutesDependencies {
  requestStore: RequestStore;
  storage: FileStorage;
  adminApiKey: string;
}

function notFound(): AppError {
  return new AppError(404, "NOT_FOUND", "Solicitação ou documento não encontrado");
}

function isPublicIdValid(id: string): boolean {
  return /^[A-Za-z0-9_-]{16,128}$/.test(id);
}

function getUploadedFile(request: Request): Express.Multer.File | undefined {
  if (!request.files || Array.isArray(request.files)) {
    return undefined;
  }
  const files = request.files.file;
  return files?.[0];
}

export function createAdminDocumentRouter(dependencies: AdminDocumentRoutesDependencies): Router {
  const router = Router();
  router.use(createAdminAuthMiddleware(dependencies.adminApiKey));

  router.post("/admin/requests/:id/documents", documentUploadMiddleware, async (request: Request, response: Response, next: NextFunction) => {
    try {
      const id = typeof request.params.id === "string" ? request.params.id : "";
      if (!isPublicIdValid(id)) throw notFound();

      const file = getUploadedFile(request);
      if (!file) throw new AppError(400, "VALIDATION_ERROR", "Informe exatamente um arquivo");

      const found = await dependencies.requestStore.findById(id);
      if (!found) throw notFound();
      if (found.status === "APPROVED" || found.status === "CANCELLED") {
        throw new AppError(409, "REQUEST_FINALIZED", "Solicitação já está finalizada");
      }
      if (found.documents.length >= 5) {
        throw new AppError(409, "DOCUMENT_LIMIT_REACHED", "Limite máximo de 5 documentos atingido");
      }
      if (file.size > MAX_FILE_SIZE) throw new AppError(413, "FILE_TOO_LARGE", "Arquivo excede 10 MB");

      const mimeType = detectMimeType(file.buffer);
      const originalName = sanitizeOriginalName(file.originalname);
      const extension = mimeType === "application/pdf" ? "pdf" : mimeType === "image/png" ? "png" : "jpg";
      const now = new Date();
      const document: RequestDocumentData = {
        id: randomUUID(),
        originalName,
        mimeType,
        size: file.size,
        storageKey: generateOpaqueStorageKey(extension, randomUUID),
        createdAt: now,
        updatedAt: now
      };

      await dependencies.storage.upload({ key: document.storageKey, body: file.buffer, mimeType, originalName });

      try {
        const created = await dependencies.requestStore.createDocument(id, document);
        if (!created) {
          await dependencies.storage.delete(document.storageKey);
          const latest = await dependencies.requestStore.findById(id);
          if (latest?.status === "APPROVED" || latest?.status === "CANCELLED") {
            throw new AppError(409, "REQUEST_FINALIZED", "Solicitação já está finalizada");
          }
          if (latest && latest.documents.length >= 5) {
            throw new AppError(409, "DOCUMENT_LIMIT_REACHED", "Limite máximo de 5 documentos atingido");
          }
          throw new AppError(409, "CONCURRENT_UPDATE", "Solicitação foi alterada concorrentemente");
        }
        response.status(201).json(toDocumentResponse(created));
      } catch (error) {
        await dependencies.storage.delete(document.storageKey).catch(() => undefined);
        throw error;
      }
    } catch (error) {
      next(error);
    }
  });

  router.put("/admin/requests/:id/documents/:docId", documentUploadMiddleware, async (request: Request, response: Response, next: NextFunction) => {
    try {
      const id = typeof request.params.id === "string" ? request.params.id : "";
      const docId = typeof request.params.docId === "string" ? request.params.docId : "";
      if (!isPublicIdValid(id)) throw notFound();

      const file = getUploadedFile(request);
      if (!file) throw new AppError(400, "VALIDATION_ERROR", "Informe exatamente um arquivo");

      const found = await dependencies.requestStore.findById(id);
      if (!found) throw notFound();
      if (found.status === "APPROVED" || found.status === "CANCELLED") {
        throw new AppError(409, "REQUEST_FINALIZED", "Solicitação já está finalizada");
      }

      const existing = found.documents.find((item) => item.id === docId);
      if (!existing) throw notFound();
      if (file.size > MAX_FILE_SIZE) throw new AppError(413, "FILE_TOO_LARGE", "Arquivo excede 10 MB");

      const mimeType = detectMimeType(file.buffer);
      const originalName = sanitizeOriginalName(file.originalname);
      const extension = mimeType === "application/pdf" ? "pdf" : mimeType === "image/png" ? "png" : "jpg";
      const now = new Date();
      const replacement: RequestDocumentData = {
        id: docId,
        originalName,
        mimeType,
        size: file.size,
        storageKey: generateOpaqueStorageKey(extension, randomUUID),
        createdAt: existing.createdAt,
        updatedAt: now
      };

      await dependencies.storage.upload({ key: replacement.storageKey, body: file.buffer, mimeType, originalName });

      try {
        const updated = await dependencies.requestStore.updateDocument(id, docId, existing.storageKey, replacement);
        if (!updated) {
          await dependencies.storage.delete(replacement.storageKey).catch(() => undefined);
          const latest = await dependencies.requestStore.findById(id);
          if (latest?.status === "APPROVED" || latest?.status === "CANCELLED") {
            throw new AppError(409, "REQUEST_FINALIZED", "Solicitação já está finalizada");
          }
          throw new AppError(409, "CONCURRENT_UPDATE", "Solicitação foi alterada concorrentemente");
        }

        try {
          await dependencies.storage.delete(existing.storageKey);
        } catch (error) {
          console.warn("orphaned_storage_key", { storageKey: existing.storageKey, requestId: id, documentId: docId, error: error instanceof Error ? error.message : "unknown" });
        }
        response.status(200).json(toDocumentResponse(updated));
      } catch (error) {
        await dependencies.storage.delete(replacement.storageKey).catch(() => undefined);
        throw error;
      }
    } catch (error) {
      next(error);
    }
  });

  router.delete("/admin/requests/:id/documents/:docId", async (request: Request, response: Response, next: NextFunction) => {
    try {
      const id = typeof request.params.id === "string" ? request.params.id : "";
      const docId = typeof request.params.docId === "string" ? request.params.docId : "";
      if (!isPublicIdValid(id)) throw notFound();

      const found = await dependencies.requestStore.findById(id);
      if (!found) throw notFound();
      if (found.status === "APPROVED" || found.status === "CANCELLED") {
        throw new AppError(409, "REQUEST_FINALIZED", "Solicitação já está finalizada");
      }

      const existing = found.documents.find((item) => item.id === docId);
      if (!existing) throw notFound();

      const deleted = await dependencies.requestStore.deleteDocument(id, docId);
      if (!deleted) throw new AppError(409, "CONCURRENT_UPDATE", "Solicitação foi alterada concorrentemente");

      try {
        await dependencies.storage.delete(existing.storageKey);
      } catch (error) {
        console.warn("orphaned_storage_key", { storageKey: existing.storageKey, requestId: id, documentId: docId, error: error instanceof Error ? error.message : "unknown" });
      }
      response.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  router.get("/admin/requests/:id/documents/:docId/download-url", async (request: Request, response: Response, next: NextFunction) => {
    try {
      const id = typeof request.params.id === "string" ? request.params.id : "";
      const docId = typeof request.params.docId === "string" ? request.params.docId : "";
      if (!isPublicIdValid(id)) throw notFound();

      const found = await dependencies.requestStore.findById(id);
      if (!found) throw notFound();
      const existing = found.documents.find((item) => item.id === docId);
      if (!existing) throw notFound();

      const url = await dependencies.storage.getSignedDownloadUrl(existing.storageKey, existing.originalName, 60);
      response.status(200).json({ url, expiresIn: 60 });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
