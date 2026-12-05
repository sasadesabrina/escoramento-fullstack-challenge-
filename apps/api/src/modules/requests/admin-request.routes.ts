import { NextFunction, Request, Response, Router } from "express";
import { ZodError } from "zod";
import { createAdminAuthMiddleware } from "../../middlewares/admin-auth.middleware";
import { AppError } from "../../shared/errors/app-error";
import { assertRequestEditable, assertStatusTransition } from "./request-status";
import { listRequestsQuerySchema, updateRequestSchema, updateRequestStatusSchema } from "./request.schemas";
import { toAdminRequestListItemResponse, toAdminRequestResponse } from "./request.model";
import { RequestStore } from "./request-store.interface";

export interface AdminRequestRoutesDependencies {
  requestStore: RequestStore;
  adminApiKey: string;
}

function validationError(error: ZodError): AppError {
  return new AppError(400, "VALIDATION_ERROR", "Parâmetros inválidos", error.issues.map((issue) => ({
    field: issue.path.join("."),
    message: issue.message
  })));
}

export function createAdminRequestRouter(dependencies: AdminRequestRoutesDependencies): Router {
  const router = Router();
  router.use(createAdminAuthMiddleware(dependencies.adminApiKey));

  router.get("/admin/requests", async (request: Request, response: Response, next: NextFunction) => {
    try {
      const parsed = listRequestsQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        throw validationError(parsed.error);
      }

      const { status, page, limit } = parsed.data;
      const result = await dependencies.requestStore.list(status, page, limit);
      const totalPages = Math.ceil(result.total / limit);

      response.status(200).json({
        data: result.data.map(toAdminRequestListItemResponse),
        page,
        limit,
        total: result.total,
        totalPages
      });
    } catch (error) {
      next(error);
    }
  });

  router.get("/admin/requests/:id", async (request: Request, response: Response, next: NextFunction) => {
    try {
      const id = typeof request.params.id === "string" ? request.params.id : "";
      if (!/^[A-Za-z0-9_-]{16,128}$/.test(id)) {
        throw new AppError(404, "NOT_FOUND", "Solicitação não encontrada");
      }

      const found = await dependencies.requestStore.findById(id);
      if (!found) {
        throw new AppError(404, "NOT_FOUND", "Solicitação não encontrada");
      }
      response.status(200).json(toAdminRequestResponse(found));
    } catch (error) {
      next(error);
    }
  });

  router.patch("/admin/requests/:id", async (request: Request, response: Response, next: NextFunction) => {
    try {
      const id = typeof request.params.id === "string" ? request.params.id : "";
      if (!/^[A-Za-z0-9_-]{16,128}$/.test(id)) {
        throw new AppError(404, "NOT_FOUND", "Solicitação não encontrada");
      }

      const parsed = updateRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        throw validationError(parsed.error);
      }

      const found = await dependencies.requestStore.findById(id);
      if (!found) {
        throw new AppError(404, "NOT_FOUND", "Solicitação não encontrada");
      }

      assertRequestEditable(found.status);
      const updated = await dependencies.requestStore.updateEditableFields(id, parsed.data);
      if (!updated) {
        throw new AppError(409, "CONCURRENT_UPDATE", "Solicitação foi alterada concorrentemente");
      }
      response.status(200).json(toAdminRequestResponse(updated));
    } catch (error) {
      next(error);
    }
  });

  router.patch("/admin/requests/:id/status", async (request: Request, response: Response, next: NextFunction) => {
    try {
      const id = typeof request.params.id === "string" ? request.params.id : "";
      if (!/^[A-Za-z0-9_-]{16,128}$/.test(id)) {
        throw new AppError(404, "NOT_FOUND", "Solicitação não encontrada");
      }

      const found = await dependencies.requestStore.findById(id);
      if (!found) {
        throw new AppError(404, "NOT_FOUND", "Solicitação não encontrada");
      }

      if (typeof request.body === "object" && request.body !== null && (request.body as { status?: unknown }).status === "PENDING") {
        assertStatusTransition(found.status, "PENDING");
      }

      const parsed = updateRequestStatusSchema.safeParse(request.body);
      if (!parsed.success) {
        throw validationError(parsed.error);
      }

      assertStatusTransition(found.status, parsed.data.status);
      const updated = await dependencies.requestStore.updateStatus(id, found.status, parsed.data.status);
      if (!updated) {
        throw new AppError(409, "CONCURRENT_UPDATE", "Solicitação foi alterada concorrentemente");
      }
      response.status(200).json(toAdminRequestResponse(updated));
    } catch (error) {
      next(error);
    }
  });

  return router;
}
