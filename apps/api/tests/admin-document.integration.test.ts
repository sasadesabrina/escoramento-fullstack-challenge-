import { randomUUID } from "node:crypto";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { InMemoryFileStorage } from "../src/infra/storage/in-memory-file-storage";
import { RequestData, RequestDocumentData } from "../src/modules/requests/request.model";
import { RequestStore } from "../src/modules/requests/request-store.interface";

class DocumentTestStorage extends InMemoryFileStorage {
  readonly keys = new Set<string>();
  deleteShouldFail = false;

  async upload(input: { key: string; body: Buffer; mimeType: string; originalName: string }): Promise<void> {
    await super.upload(input);
    this.keys.add(input.key);
  }

  async delete(key: string): Promise<void> {
    if (this.deleteShouldFail) {
      throw new Error("simulated storage delete failure");
    }
    await super.delete(key);
    this.keys.delete(key);
  }
}

class DocumentTestStore implements RequestStore {
  readonly records = new Map<string, RequestData>();
  databaseReplaceShouldFail = false;

  async create(value: RequestData): Promise<RequestData> { this.records.set(value.id, value); return value; }
  async findByPublicId(id: string): Promise<RequestData | null> { return this.records.get(id) ?? null; }
  async findById(id: string): Promise<RequestData | null> { return this.records.get(id) ?? null; }
  async list(status: RequestData["status"] | undefined, page: number, limit: number) {
    const all = Array.from(this.records.values()).filter((item) => !status || item.status === status);
    return { data: all.slice((page - 1) * limit, page * limit), total: all.length };
  }
  async updateEditableFields(id: string, fields: Partial<Pick<RequestData, "name" | "email" | "phone" | "description">>): Promise<RequestData | null> {
    const found = this.records.get(id); if (!found) return null;
    const updated = { ...found, ...fields, updatedAt: new Date() }; this.records.set(id, updated); return updated;
  }
  async updateStatus(id: string, currentStatus: RequestData["status"], nextStatus: RequestData["status"]): Promise<RequestData | null> {
    const found = this.records.get(id); if (!found || found.status !== currentStatus) return null;
    const updated = { ...found, status: nextStatus, updatedAt: new Date() }; this.records.set(id, updated); return updated;
  }
  async createDocument(requestId: string, document: RequestDocumentData): Promise<RequestDocumentData | null> {
    const found = this.records.get(requestId); if (!found || found.status === "APPROVED" || found.status === "CANCELLED" || found.documents.length >= 5) return null;
    const updated = { ...found, documents: [...found.documents, document], updatedAt: new Date() }; this.records.set(requestId, updated); return document;
  }
  async updateDocument(requestId: string, documentId: string, oldStorageKey: string, replacement: RequestDocumentData): Promise<RequestDocumentData | null> {
    if (this.databaseReplaceShouldFail) return null;
    const found = this.records.get(requestId); if (!found || found.status === "APPROVED" || found.status === "CANCELLED") return null;
    const index = found.documents.findIndex((item) => item.id === documentId && item.storageKey === oldStorageKey); if (index < 0) return null;
    const documents = [...found.documents]; documents[index] = replacement;
    this.records.set(requestId, { ...found, documents, updatedAt: new Date() }); return replacement;
  }
  async deleteDocument(requestId: string, documentId: string): Promise<boolean> {
    const found = this.records.get(requestId); if (!found || found.status === "APPROVED" || found.status === "CANCELLED") return false;
    if (!found.documents.some((item) => item.id === documentId)) return false;
    this.records.set(requestId, { ...found, documents: found.documents.filter((item) => item.id !== documentId), updatedAt: new Date() }); return true;
  }
  async getDocument(requestId: string, documentId: string): Promise<RequestDocumentData | null> {
    return this.records.get(requestId)?.documents.find((item) => item.id === documentId) ?? null;
  }
  async listDocuments(requestId: string): Promise<RequestDocumentData[]> {
    return this.records.get(requestId)?.documents ?? [];
  }
}

function makeRequest(status: RequestData["status"] = "PENDING", documentCount = 0): RequestData {
  const now = new Date();
  const documents = Array.from({ length: documentCount }, (_, index): RequestDocumentData => ({
    id: `doc-${index}-${randomUUID()}`,
    originalName: `document-${index}.pdf`,
    mimeType: "application/pdf",
    size: 100,
    storageKey: `old-key-${index}-${randomUUID()}`,
    createdAt: now,
    updatedAt: now
  }));
  return {
    id: randomUUID(), name: "Maria Silva", email: "maria@example.com", phone: "+55 11 99999-8888",
    description: "Necessidade de equipamentos para obra", status, accessTokenHash: "hash",
    documents, createdAt: now, updatedAt: now
  };
}

function createTestApp(store = new DocumentTestStore(), storage = new DocumentTestStorage()) {
  const app = createApp("http://localhost:3000", { adminApiKey: "test-admin-key", requests: { requestStore: store, storage } });
  return { app, store, storage };
}

const admin = "Bearer test-admin-key";
const pdf = Buffer.concat([Buffer.from("%PDF-", "binary"), Buffer.from("valid")]);

describe("T5 admin document integration", () => {
  it("requires admin authentication on every document route", async () => {
    const { app } = createTestApp();
    const id = randomUUID();

    const responses = await Promise.all([
      request(app).post(`/admin/requests/${id}/documents`),
      request(app).put(`/admin/requests/${id}/documents/doc-id`),
      request(app).delete(`/admin/requests/${id}/documents/doc-id`),
      request(app).get(`/admin/requests/${id}/documents/doc-id/download-url`)
    ]);

    for (const response of responses) {
      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("UNAUTHORIZED");
    }
  });

  it("adds valid documents and rejects false file types and finalized requests", async () => {
    const { app, store } = createTestApp();
    const item = makeRequest("PENDING"); store.records.set(item.id, item);

    const created = await request(app).post(`/admin/requests/${item.id}/documents`).set("Authorization", admin).attach("file", pdf, { filename: "document.pdf", contentType: "application/pdf" });
    expect(created.status).toBe(201);
    expect(created.body).not.toHaveProperty("storageKey");

    const fake = await request(app).post(`/admin/requests/${item.id}/documents`).set("Authorization", admin).attach("file", Buffer.from("malware text"), { filename: "fake.pdf", contentType: "application/pdf" });
    expect(fake.status).toBe(415);

    const finalized = makeRequest("APPROVED"); store.records.set(finalized.id, finalized);
    const blocked = await request(app).post(`/admin/requests/${finalized.id}/documents`).set("Authorization", admin).attach("file", pdf, { filename: "document.pdf" });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe("REQUEST_FINALIZED");
  });

  it("blocks the sixth document sequentially and concurrently without orphaned files", async () => {
    const { app, store, storage } = createTestApp();
    const item = makeRequest("PENDING", 5); store.records.set(item.id, item);

    const sequential = await request(app).post(`/admin/requests/${item.id}/documents`).set("Authorization", admin).attach("file", pdf, { filename: "six.pdf" });
    expect(sequential.status).toBe(409);
    expect(sequential.body.error.code).toBe("DOCUMENT_LIMIT_REACHED");

    const available = makeRequest("PENDING", 4); store.records.set(available.id, available);
    const calls = await Promise.all([
      request(app).post(`/admin/requests/${available.id}/documents`).set("Authorization", admin).attach("file", pdf, { filename: "five.pdf" }),
      request(app).post(`/admin/requests/${available.id}/documents`).set("Authorization", admin).attach("file", pdf, { filename: "six.pdf" })
    ]);

    expect(store.records.get(available.id)?.documents).toHaveLength(5);
    expect(calls.filter((response) => response.status === 201)).toHaveLength(1);
    expect(calls.filter((response) => response.status === 409)).toHaveLength(1);
    expect(Array.from(storage.keys)).toHaveLength(1);
  });

  it("replaces a document preserving docId and removes the old storage key", async () => {
    const { app, store, storage } = createTestApp();
    const item = makeRequest("PENDING", 1); store.records.set(item.id, item);
    const oldDocument = item.documents[0];
    if (!oldDocument) throw new Error("test document missing");
    storage.keys.add(oldDocument.storageKey);

    const response = await request(app).put(`/admin/requests/${item.id}/documents/${oldDocument.id}`).set("Authorization", admin).attach("file", pdf, { filename: "replacement.pdf" });
    expect(response.status).toBe(200);
    expect(response.body.id).toBe(oldDocument.id);
    expect(storage.keys.has(oldDocument.storageKey)).toBe(false);
  });

  it("removes the new replacement and preserves the old file when database replacement fails", async () => {
    const { app, store, storage } = createTestApp();
    store.databaseReplaceShouldFail = true;
    const item = makeRequest("PENDING", 1); store.records.set(item.id, item);
    const oldDocument = item.documents[0];
    if (!oldDocument) throw new Error("test document missing");
    storage.keys.add(oldDocument.storageKey);

    const response = await request(app).put(`/admin/requests/${item.id}/documents/${oldDocument.id}`).set("Authorization", admin).attach("file", pdf, { filename: "replacement.pdf" });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("CONCURRENT_UPDATE");
    expect(storage.keys.has(oldDocument.storageKey)).toBe(true);
  });

  it("deletes from MongoDB and storage and remains resilient to storage delete failures", async () => {
    const { app, store, storage } = createTestApp();
    const item = makeRequest("PENDING", 1); store.records.set(item.id, item);
    const document = item.documents[0]; if (!document) throw new Error("test document missing");

    const removed = await request(app).delete(`/admin/requests/${item.id}/documents/${document.id}`).set("Authorization", admin);
    expect(removed.status).toBe(204);
    expect(store.records.get(item.id)?.documents).toHaveLength(0);

    const second = makeRequest("PENDING", 1); store.records.set(second.id, second);
    const secondDocument = second.documents[0]; if (!secondDocument) throw new Error("test document missing");
    storage.deleteShouldFail = true;
    const warned = await request(app).delete(`/admin/requests/${second.id}/documents/${secondDocument.id}`).set("Authorization", admin);
    expect(warned.status).toBe(204);
  });

  it("returns an admin signed URL for documents in finalized requests", async () => {
    const { app, store, storage } = createTestApp();
    const item = makeRequest("APPROVED", 1); store.records.set(item.id, item);
    const document = item.documents[0]; if (!document) throw new Error("test document missing");
    storage.keys.add(document.storageKey);
    await storage.upload({ key: document.storageKey, body: pdf, mimeType: "application/pdf", originalName: document.originalName });

    const response = await request(app).get(`/admin/requests/${item.id}/documents/${document.id}/download-url`).set("Authorization", admin);
    expect(response.status).toBe(200);
    expect(response.body.expiresIn).toBe(60);
    expect(response.body.url).toBeTypeOf("string");
  });
});
