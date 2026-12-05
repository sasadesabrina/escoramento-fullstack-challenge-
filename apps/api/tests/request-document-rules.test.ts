import { describe, expect, it } from "vitest";
import { assertDocumentLimit } from "../src/modules/documents/document.rules";
import { AppError } from "../src/shared/errors/app-error";
import { assertRequestEditable, isFinalStatus } from "../src/modules/requests/request-status";

describe("request edit and document rules", () => {
  it("blocks editing finalized requests", () => {
    expect(isFinalStatus("APPROVED")).toBe(true);
    expect(isFinalStatus("CANCELLED")).toBe(true);

    try {
      assertRequestEditable("APPROVED");
      throw new Error("Expected finalized request edit to throw");
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe("REQUEST_FINALIZED");
    }
  });

  it("allows up to five documents and blocks the sixth", () => {
    expect(() => assertDocumentLimit(4, 1)).not.toThrow();

    try {
      assertDocumentLimit(5, 1);
      throw new Error("Expected document limit to throw");
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe("DOCUMENT_LIMIT_REACHED");
    }
  });
});
