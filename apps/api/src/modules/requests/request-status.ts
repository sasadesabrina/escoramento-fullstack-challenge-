import { AppError } from "../../shared/errors/app-error";

export const REQUEST_STATUSES = ["PENDING", "UNDER_REVIEW", "APPROVED", "CANCELLED"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export function isFinalStatus(status: RequestStatus): boolean {
  return status === "APPROVED" || status === "CANCELLED";
}

export function canTransitionStatus(current: RequestStatus, next: RequestStatus): boolean {
  if (isFinalStatus(current)) {
    return false;
  }
  if (current === next) {
    return false;
  }
  if (current === "PENDING") {
    return next === "UNDER_REVIEW" || next === "CANCELLED";
  }
  return current === "UNDER_REVIEW" && (next === "APPROVED" || next === "CANCELLED");
}

export function assertStatusTransition(current: RequestStatus, next: RequestStatus): void {
  if (isFinalStatus(current)) {
    throw new AppError(409, "REQUEST_FINALIZED", "Solicitação já está finalizada");
  }
  if (!canTransitionStatus(current, next)) {
    throw new AppError(409, "INVALID_STATUS_TRANSITION", "Transição de status inválida");
  }
}

export function assertRequestEditable(status: RequestStatus): void {
  if (isFinalStatus(status)) {
    throw new AppError(409, "REQUEST_FINALIZED", "Solicitação já está finalizada");
  }
}
