import { describe, expect, it } from "vitest";
import {
  RequestData,
  toAdminRequestListItemResponse,
  toAdminRequestResponse,
  toDocumentResponse,
  toPublicRequestResponse
} from "../src/modules/requests/request.model";

const request: RequestData = {
  id: "public-request-id",
  name: "Maria Silva",
  email: "maria@example.com",
  phone: "+55 11 99999-8888",
  description: "Necessidade de equipamentos",
  status: "PENDING",
  accessTokenHash: "secret-token-hash",
  documents: [{
    id: "document-id",
    originalName: "proposta.pdf",
    mimeType: "application/pdf",
    size: 1024,
    storageKey: "private-storage-key",
    createdAt: new Date("2026-12-05T12:00:00.000Z"),
    updatedAt: new Date("2026-12-05T12:00:00.000Z")
  }],
  createdAt: new Date("2026-12-05T12:00:00.000Z"),
  updatedAt: new Date("2026-12-05T12:00:00.000Z")
};

describe("request serializers", () => {
  it("omits accessTokenHash and storageKey from public responses", () => {
    const serialized = JSON.stringify(toPublicRequestResponse(request));
    expect(serialized).not.toContain("accessTokenHash");
    expect(serialized).not.toContain("storageKey");
  });

  it("omits internal fields from admin and document responses", () => {
    expect(JSON.stringify(toAdminRequestResponse(request))).not.toContain("accessTokenHash");
    expect(JSON.stringify(toDocumentResponse(request.documents[0]))).not.toContain("storageKey");
  });

  it("omits documents and internal fields from list items", () => {
    const serialized = JSON.stringify(toAdminRequestListItemResponse(request));
    expect(serialized).not.toContain("documents");
    expect(serialized).not.toContain("accessTokenHash");
  });
});
