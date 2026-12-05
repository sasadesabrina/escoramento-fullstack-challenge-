import multer, { MulterError } from "multer";
import { NextFunction, Request, Response } from "express";
import { AppError } from "../shared/errors/app-error";

export const MAX_FILE_SIZE = 10 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 5
  }
});

export const filesUploadMiddleware = upload.array("files", 5);
export const documentUploadMiddleware = upload.fields([{ name: "file", maxCount: 1 }]);

export function handleMulterError(error: unknown, _request: Request, _response: Response, next: NextFunction): void {
  if (error instanceof MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      next(new AppError(413, "FILE_TOO_LARGE", "Arquivo excede 10 MB"));
      return;
    }
    next(new AppError(400, "VALIDATION_ERROR", "Quantidade ou campo de arquivos inválido"));
    return;
  }
  next(error);
}
