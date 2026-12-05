import { AppError } from "../../shared/errors/app-error";

export const MAX_DOCUMENTS = 5;

export function assertDocumentLimit(currentCount: number, incomingCount: number): void {
  if (!Number.isInteger(currentCount) || !Number.isInteger(incomingCount) || currentCount < 0 || incomingCount < 0) {
    throw new AppError(400, "VALIDATION_ERROR", "Contagem de documentos inválida");
  }
  if (currentCount + incomingCount > MAX_DOCUMENTS) {
    throw new AppError(409, "DOCUMENT_LIMIT_REACHED", "Limite máximo de 5 documentos atingido");
  }
}
