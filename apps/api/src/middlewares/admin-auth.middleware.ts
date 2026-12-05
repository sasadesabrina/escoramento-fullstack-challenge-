import { timingSafeEqual } from "node:crypto";
import { NextFunction, Request, Response } from "express";
import { AppError } from "../shared/errors/app-error";

export function createAdminAuthMiddleware(adminApiKey: string) {
  return (request: Request, _response: Response, next: NextFunction): void => {
    const authorization = request.header("Authorization");
    const match = /^Bearer (.+)$/.exec(authorization ?? "");

    if (!match) {
      next(new AppError(401, "UNAUTHORIZED", "Chave administrativa inválida"));
      return;
    }

    const supplied = Buffer.from(match[1] ?? "", "utf8");
    const expected = Buffer.from(adminApiKey, "utf8");

    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
      next(new AppError(401, "UNAUTHORIZED", "Chave administrativa inválida"));
      return;
    }

    next();
  };
}
