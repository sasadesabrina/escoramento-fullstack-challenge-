import { randomUUID } from "node:crypto";
import { NextFunction, Request, Response, Router } from "express";
import { ZodError } from "zod";
import { verifyAccessToken, generateAccessToken, hashAccessToken } from "../auth/access-token";
import { AppError } from "../../shared/errors/app-error";
import { FileStorage } from "../../infra/storage/file-storage.interface";
import { detectMimeType, generateOpaqueStorageKey, sanitizeOriginalName } from "../documents/file-validator";
import { MAX_FILE_SIZE, filesUploadMiddleware } from "../../middlewares/upload.middleware";
import { createRequestRateLimit, publicNoStoreMiddleware, publicRateLimit } from "../../middlewares/public.middleware";
import { createRequestSchema } from "./request.schemas";
import { RequestData, RequestDocumentData, toPublicRequestResponse } from "./request.model";
import { RequestStore } from "./request-store.interface";

export interface RequestRoutesDependencies {
  storage: FileStorage;
  requestStore: RequestStore;
}

function toValidationError(error: ZodError): AppError {
  return new AppError(400, "VALIDATION_ERROR", "Dados de solicitação inválidos", error.issues.map((issue) => ({
    field: issue.path.join("."),
    message: issue.message
  })));
}

function publicIdIsValid(id: string): boolean {
  return /^[A-Za-z0-9_-]{16,128}$/.test(id);
}

function notFound(): AppError {
  return new AppError(404, "NOT_FOUND", "Solicitação não encontrada");
}

export function createRequestRouter(dependencies: RequestRoutesDependencies): Router {
  const router = Router();
  router.post("/requests", createRequestRateLimit, filesUploadMiddleware, async (request: Request, response: Response, next: NextFunction) => {
    try {
      const result = createRequestSchema.safeParse(request.body);
      if (!result.success) {
        throw toValidationError(result.error);
      }

      const files = (request.files as Express.Multer.File[] | undefined) ?? [];
      if (files.length > 5) {
        throw new AppError(400, "VALIDATION_ERROR", "Máximo de 5 arquivos permitido");
      }

      const documents: RequestDocumentData[] = [];
      for (const file of files) {
        if (file.size > MAX_FILE_SIZE) {
          throw new AppError(413, "FILE_TOO_LARGE", "Arquivo excede 10 MB");
        }
        const mimeType = detectMimeType(file.buffer);
        const originalName = sanitizeOriginalName(file.originalname);
        const extension = mimeType === "application/pdf" ? "pdf" : mimeType === "image/png" ? "png" : "jpg";
        const storageKey = generateOpaqueStorageKey(extension, randomUUID);
        documents.push({
          id: randomUUID(),
          originalName,
          mimeType,
          size: file.size,
          storageKey,
          createdAt: new Date(),
          updatedAt: new Date()
        });
      }

      const accessToken = generateAccessToken();
      const id = randomUUID();
      const now = new Date();
      const requestData: RequestData = {
        id,
        ...result.data,
        status: "PENDING",
        accessTokenHash: hashAccessToken(accessToken),
        documents,
        createdAt: now,
        updatedAt: now
      };

      const uploadedKeys: string[] = [];
      try {
        for (let index = 0; index < files.length; index += 1) {
          const file = files[index];
          const document = documents[index];
          if (!file || !document) {
            throw new AppError(500, "INTERNAL_ERROR", "Erro ao preparar arquivo");
          }
          await dependencies.storage.upload({
            key: document.storageKey,
            body: file.buffer,
            mimeType: document.mimeType,
            originalName: document.originalName
          });
          uploadedKeys.push(document.storageKey);
        }
        await dependencies.requestStore.create(requestData);
      } catch (error) {
        for (const key of uploadedKeys) {
          try {
            await dependencies.storage.delete(key);
          } catch {
            // Best-effort compensation: storage errors must not expose internal details.
          }
        }
        throw error;
      }

      response.status(201).json({
        id,
        accessToken,
        status: "PENDING",
        createdAt: now
      });
    } catch (error) {
      next(error);
    }
  });

  router.use("/public", publicNoStoreMiddleware, publicRateLimit);

  router.get("/public/requests/:id", async (request: Request, response: Response, next: NextFunction) => {
    try {
      const id = typeof request.params.id === "string" ? request.params.id : "";
      const token = request.header("X-Access-Token") ?? undefined;
      if (!publicIdIsValid(id) || !token) {
        throw notFound();
      }

      const found = await dependencies.requestStore.findByPublicId(id);
      if (!found || !verifyAccessToken(token, found.accessTokenHash)) {
        throw notFound();
      }

      response.status(200).json(toPublicRequestResponse(found));
    } catch (error) {
      next(error);
    }
  });

  router.get("/public/requests/:id/documents/:docId/download-url", async (request: Request, response: Response, next: NextFunction) => {
    try {
      const id = typeof request.params.id === "string" ? request.params.id : "";
      const docId = typeof request.params.docId === "string" ? request.params.docId : "";
      const token = request.header("X-Access-Token") ?? undefined;
      if (!publicIdIsValid(id) || !token) {
        throw notFound();
      }

      const found = await dependencies.requestStore.findByPublicId(id);
      if (!found || !verifyAccessToken(token, found.accessTokenHash)) {
        throw notFound();
      }

      const document = found.documents.find((item) => item.id === docId);
      if (!document) {
        throw notFound();
      }

      const url = await dependencies.storage.getSignedDownloadUrl(document.storageKey, document.originalName, 60);
      response.status(200).json({ url, expiresIn: 60 });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
