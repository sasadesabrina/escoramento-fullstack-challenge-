import { randomUUID } from "node:crypto";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { InMemoryFileStorage } from "../src/infra/storage/in-memory-file-storage";
import { RequestData, RequestDocumentData } from "../src/modules/requests/request.model";
import { RequestStore } from "../src/modules/requests/request-store.interface";

class AdminTestStore implements RequestStore {
  readonly records = new Map<string, RequestData>();
  concurrentStatusUpdate = false;

  async create(value: RequestData): Promise<RequestData> {
    this.records.set(value.id, value);
    return value;
  }

  async findByPublicId(id: string): Promise<RequestData | null> {
    return this.records.get(id) ?? null;
  }

  async findById(id: string): Promise<RequestData | null> {
    return this.records.get(id) ?? null;
  }

  async list(status: RequestData["status"] | undefined, page: number, limit: number) {
    const records = Array.from(this.records.values())
      .filter((item) => status === undefined || item.status === status)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice((page - 1) * limit, page * limit);
    const total = Array.from(this.records.values()).filter((item) => status === undefined || item.status === status).length;
    return { data: records, total };
  }

  async updateEditableFields(id: string, fields: Partial<Pick<RequestData, "name" | "email" | "phone" | "description">>): Promise<RequestData | null> {
    const found = this.records.get(id);
    if (!found || found.status === "APPROVED" || found.status === "CANCELLED") {
      return null;
    }
    const updated = { ...found, ...fields, updatedAt: new Date() };
    this.records.set(id, updated);
    return updated;
  }

  async updateStatus(id: string, currentStatus: RequestData["status"], nextStatus: RequestData["status"]): Promise<RequestData | null> {
    const found = this.records.get(id);
    if (!found || found.status !== currentStatus || this.concurrentStatusUpdate) {
      return null;
    }
    const updated = { ...found, status: nextStatus, updatedAt: new Date() };
    this.records.set(id, updated);
    return updated;
  }

  async createDocument(requestId: string, document: RequestDocumentData): Promise<RequestDocumentData | null> {
    const found = this.records.get(requestId);
    if (!found) return null;
    this.records.set(requestId, { ...found, documents: [...found.documents, document] });
    return document;
  }

  async updateDocument(requestId: string, documentId: string, _oldStorageKey: string, replacement: RequestDocumentData): Promise<RequestDocumentData | null> {
    const found = this.records.get(requestId);
    if (!found) return null;
    const index = found.documents.findIndex((item) => item.id === documentId);
    if (index < 0) return null;
    const documents = [...found.documents]; documents[index] = replacement;
    this.records.set(requestId, { ...found, documents });
    return replacement;
  }

  async deleteDocument(requestId: string, documentId: string): Promise<boolean> {
    const found = this.records.get(requestId);
    if (!found) return false;
    this.records.set(requestId, { ...found, documents: found.documents.filter((item) => item.id !== documentId) });
    return true;
  }

  async getDocument(requestId: string, documentId: string): Promise<RequestDocumentData | null> {
    return this.records.get(requestId)?.documents.find((item) => item.id === documentId) ?? null;
  }

  async listDocuments(requestId: string): Promise<RequestDocumentData[]> {
    return this.records.get(requestId)?.documents ?? [];
  }
}

function makeRequest(status: RequestData["status"] = "PENDING", offsetMinutes = 0): RequestData {
  const now = new Date(Date.now() - offsetMinutes * 60_000);
  const document: RequestDocumentData = {
    id: randomUUID(),
    originalName: "proposta.pdf",
    mimeType: "application/pdf",
    size: 100,
    storageKey: "private-storage-key",
    createdAt: now,
    updatedAt: now
  };

  return {
    id: randomUUID(),
    name: "Maria Silva",
    email: "maria@example.com",
    phone: "+55 11 99999-8888",
    description: "Necessidade de equipamentos para obra",
    status,
    accessTokenHash: "hash",
    documents: [document],
    createdAt: now,
    updatedAt: now
  };
}

function createTestApp(store = new AdminTestStore()) {
  const app = createApp("http://localhost:3000", {
    adminApiKey: "test-admin-key",
    requests: {
      storage: new InMemoryFileStorage(),
      requestStore: store
    }
  });
  return { app, store };
}

const admin = "Bearer test-admin-key";

describe("T4 admin request integration", () => {
  it("rejects missing, malformed, and incorrect Authorization headers", async () => {
    const { app } = createTestApp();

    for (const headers of [{}, { Authorization: "Basic key" }, { Authorization: "Bearer wrong" }]) {
      const response = await request(app).get("/admin/requests").set(headers);
      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("UNAUTHORIZED");
    }
  });

  it("lists paginated filtered requests newest first without documents", async () => {
    const { app, store } = createTestApp();
    store.records.set("older", makeRequest("PENDING", 20));
    const newer = makeRequest("PENDING", 5);
    store.records.set(newer.id, newer);

    const response = await request(app)
      .get("/admin/requests?status=PENDING&page=1&limit=1")
      .set("Authorization", admin);

    expect(response.status).toBe(200);
    expect(response.body.page).toBe(1);
    expect(response.body.limit).toBe(1);
    expect(response.body.total).toBe(2);
    expect(response.body.totalPages).toBe(2);
    expect(response.body.data[0].id).toBe(newer.id);
    expect(response.body.data[0]).not.toHaveProperty("documents");
  });

  it("gets details with documents but no storageKey, or 404 for missing IDs", async () => {
    const { app, store } = createTestApp();
    const item = makeRequest();
    store.records.set(item.id, item);

    const response = await request(app).get(`/admin/requests/${item.id}`).set("Authorization", admin);
    expect(response.status).toBe(200);
    expect(response.body.documents).toHaveLength(1);
    expect(JSON.stringify(response.body)).not.toContain("storageKey");

    const missing = await request(app).get(`/admin/requests/${randomUUID()}`).set("Authorization", admin);
    expect(missing.status).toBe(404);
  });

  it("updates editable fields in PENDING and UNDER_REVIEW", async () => {
    const { app, store } = createTestApp();

    for (const status of ["PENDING", "UNDER_REVIEW"] as const) {
      const item = makeRequest(status);
      store.records.set(item.id, item);
      const response = await request(app)
        .patch(`/admin/requests/${item.id}`)
        .set("Authorization", admin)
        .send({ name: "Nome Atualizado" });
      expect(response.status).toBe(200);
      expect(response.body.name).toBe("Nome Atualizado");
    }

    const empty = await request(app).patch(`/admin/requests/${randomUUID()}`).set("Authorization", admin).send({});
    expect(empty.status).toBe(400);
  });

  it("rejects editing finalized requests", async () => {
    const { app, store } = createTestApp();

    for (const status of ["APPROVED", "CANCELLED"] as const) {
      const item = makeRequest(status);
      store.records.set(item.id, item);
      const response = await request(app)
        .patch(`/admin/requests/${item.id}`)
        .set("Authorization", admin)
        .send({ description: "Nova descrição válida da solicitação" });
      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe("REQUEST_FINALIZED");
    }
  });

  it("supports valid status transitions and rejects prohibited transitions", async () => {
    const { app, store } = createTestApp();

    const pending = makeRequest("PENDING");
    store.records.set(pending.id, pending);

    const toReview = await request(app).patch(`/admin/requests/${pending.id}/status`).set("Authorization", admin).send({ status: "UNDER_REVIEW" });
    expect(toReview.status).toBe(200);

    const toApproved = await request(app).patch(`/admin/requests/${pending.id}/status`).set("Authorization", admin).send({ status: "APPROVED" });
    expect(toApproved.status).toBe(200);

    const approved = await request(app).patch(`/admin/requests/${pending.id}/status`).set("Authorization", admin).send({ status: "PENDING" });
    expect(approved.status).toBe(409);
    expect(approved.body.error.code).toBe("REQUEST_FINALIZED");

    const direct = makeRequest("PENDING");
    store.records.set(direct.id, direct);
    const directApproved = await request(app).patch(`/admin/requests/${direct.id}/status`).set("Authorization", admin).send({ status: "APPROVED" });
    expect(directApproved.status).toBe(409);
    expect(directApproved.body.error.code).toBe("INVALID_STATUS_TRANSITION");

    const same = makeRequest("UNDER_REVIEW");
    store.records.set(same.id, same);
    const sameStatus = await request(app).patch(`/admin/requests/${same.id}/status`).set("Authorization", admin).send({ status: "UNDER_REVIEW" });
    expect(sameStatus.status).toBe(409);
    expect(sameStatus.body.error.code).toBe("INVALID_STATUS_TRANSITION");

    for (const status of ["APPROVED", "CANCELLED"] as const) {
      const item = makeRequest(status);
      store.records.set(item.id, item);
      const response = await request(app).patch(`/admin/requests/${item.id}/status`).set("Authorization", admin).send({ status: "PENDING" });
      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe("REQUEST_FINALIZED");
    }
  });

  it("returns REQUEST_FINALIZED for finalized status targets and CONCURRENT_UPDATE on lost atomic updates", async () => {
    const { app, store } = createTestApp();

    const approved = makeRequest("APPROVED");
    store.records.set(approved.id, approved);
    const approvedResponse = await request(app).patch(`/admin/requests/${approved.id}/status`).set("Authorization", admin).send({ status: "CANCELLED" });
    expect(approvedResponse.status).toBe(409);
    expect(approvedResponse.body.error.code).toBe("REQUEST_FINALIZED");

    const pending = makeRequest("PENDING");
    store.records.set(pending.id, pending);
    store.concurrentStatusUpdate = true;
    const concurrent = await request(app).patch(`/admin/requests/${pending.id}/status`).set("Authorization", admin).send({ status: "UNDER_REVIEW" });
    expect(concurrent.status).toBe(409);
    expect(concurrent.body.error.code).toBe("CONCURRENT_UPDATE");
  });
});
