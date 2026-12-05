import { describe, expect, it } from "vitest";
import { AppError } from "../src/shared/errors/app-error";
import {
  assertStatusTransition,
  REQUEST_STATUSES,
  RequestStatus
} from "../src/modules/requests/request-status";

describe("status transition machine", () => {
  for (const current of REQUEST_STATUSES) {
    for (const next of REQUEST_STATUSES) {
      it(`${current} -> ${next}`, () => {
        let expectedCode: "INVALID_STATUS_TRANSITION" | "REQUEST_FINALIZED" | undefined;

        if (current === "APPROVED" || current === "CANCELLED") {
          expectedCode = "REQUEST_FINALIZED";
        } else if (current === "PENDING") {
          if (next !== "UNDER_REVIEW" && next !== "CANCELLED") {
            expectedCode = "INVALID_STATUS_TRANSITION";
          } else if (current === next) {
            expectedCode = "INVALID_STATUS_TRANSITION";
          }
        } else if (current === "UNDER_REVIEW") {
          if (next !== "APPROVED" && next !== "CANCELLED") {
            expectedCode = "INVALID_STATUS_TRANSITION";
          } else if (current === next) {
            expectedCode = "INVALID_STATUS_TRANSITION";
          }
        }

        if (expectedCode === undefined) {
          expect(() => assertStatusTransition(current as RequestStatus, next)).not.toThrow();
          return;
        }

        try {
          assertStatusTransition(current as RequestStatus, next);
          throw new Error("Expected transition to throw");
        } catch (error) {
          expect(error).toBeInstanceOf(AppError);
          expect((error as AppError).status).toBe(409);
          expect((error as AppError).code).toBe(expectedCode);
        }
      });
    }
  }
});
