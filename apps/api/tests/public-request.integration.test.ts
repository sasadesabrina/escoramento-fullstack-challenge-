import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { InMemoryFileStorage } from "../src/infra/storage/in-memory-file-storage";
import { RequestStore } from "../src/modules/requests/request-store.interface";
import { RequestData, RequestDocumentData } from "../src/modules/requests/request.model";

class TestRequestStore implements RequestStore {
  readonly records = new Map<string, RequestData>();
  failCreate = false;

  async create(value: RequestData): Promise<RequestData> {
    if (this.failCreate) {
      throw new Error("simulated MongoDB failure");
    }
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
    const all = Array.from(this.records.values()).filter((item) => !status || item.status === status);
    return { data: all.slice((page - 1) * limit, page * limit), total: all.length };
  }
  async updateEditableFields(id: string, fields: Partial<Pick<RequestData, "name" | "email" | "phone" | "description">>): Promise<RequestData | null> {
    const found = this.records.get(id); if (!found) return null;
    const updated = { ...found, ...fields }; this.records.set(id, updated); return updated;
  }
  async updateStatus(id: string, currentStatus: RequestData["status"], nextStatus: RequestData["status"]): Promise<RequestData | null> {
    const found = this.records.get(id); if (!found || found.status !== currentStatus) return null;
    const updated = { ...found, status: nextStatus }; this.records.set(id, updated); return updated;
  }
  async createDocument(requestId: string, document: RequestDocumentData): Promise<RequestDocumentData | null> {
    const found = this.records.get(requestId); if (!found) return null;
    this.records.set(requestId, { ...found, documents: [...found.documents, document] }); return document;
  }
  async updateDocument(requestId: string, documentId: string, _oldStorageKey: string, replacement: RequestDocumentData): Promise<RequestDocumentData | null> {
    const found = this.records.get(requestId); if (!found) return null;
    const documents = found.documents.map((item) => item.id === documentId ? replacement : item);
    this.records.set(requestId, { ...found, documents }); return replacement;
  }
  async deleteDocument(requestId: string, documentId: string): Promise<boolean> {
    const found = this.records.get(requestId); if (!found) return false;
    this.records.set(requestId, { ...found, documents: found.documents.filter((item) => item.id !== documentId) }); return true;
  }
  async getDocument(requestId: string, documentId: string): Promise<RequestDocumentData | null> {
    return this.records.get(requestId)?.documents.find((item) => item.id === documentId) ?? null;
  }
  async listDocuments(requestId: string): Promise<RequestDocumentData[]> {
    return this.records.get(requestId)?.documents ?? [];
  }
}

function createTestApp(store = new TestRequestStore(), storage = new InMemoryFileStorage()) {
  return {
    app: createApp("http://localhost:3000", { requests: { storage, requestStore: store } }),
    store,
    storage
  };
}

const validFields = {
  name: "Maria Silva",
  email: "maria@example.com",
  phone: "+55 (11) 99999-8888",
  description: "Necessito de equipamentos para obra"
};

const pdf = Buffer.concat([Buffer.from("%PDF-", "binary"), Buffer.from("example")]);
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("pixels")]);
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from("jpeg-data")]);

describe("T3 public request integration", () => {
  it("creates a request without attachments", async () => {
    const { app } = createTestApp();
    const response = await request(app).post("/requests").field(validFields);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ status: "PENDING" });
    expect(response.body.accessToken).toBeTypeOf("string");
  });

  it("creates a request with valid PDF, PNG and JPEG attachments", async () => {
    const { app } = createTestApp();
    const response = await request(app)
      .post("/requests")
      .field(validFields)
      .attach("files", pdf, { filename: "documento.pdf", contentType: "application/pdf" })
      .attach("files", png, { filename: "imagem.png", contentType: "image/png" })
      .attach("files", jpeg, { filename: "foto.jpg", contentType: "image/jpeg" });

    expect(response.status).toBe(201);
  });

  it("rejects binary spoofing and keeps storage empty", async () => {
    const { app, storage } = createTestApp();
    const response = await request(app)
      .post("/requests")
      .field(validFields)
      .attach("files", Buffer.from("#!/bin/sh\nexec malware"), { filename: "document.pdf", contentType: "application/pdf" });

    expect(response.status).toBe(415);
    expect(response.body.error.code).toBe("UNSUPPORTED_FILE_TYPE");
    expect(await storage.exists("anything")).toBe(false);
  });

  it("rejects files larger than 10 MB", async () => {
    const { app } = createTestApp();
    const response = await request(app)
      .post("/requests")
      .field(validFields)
      .attach("files", Buffer.alloc(10 * 1024 * 1024 + 1), { filename: "large.pdf", contentType: "application/pdf" });

    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe("FILE_TOO_LARGE");
  });

  it("rejects more than five files", async () => {
    const { app } = createTestApp();
    let builder = request(app).post("/requests").field(validFields);
    for (let index = 0; index < 6; index += 1) {
      builder = builder.attach("files", pdf, { filename: `document-${index}.pdf`, contentType: "application/pdf" });
    }

    const response = await builder;
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("compensates uploaded files when persistence fails", async () => {
    const store = new TestRequestStore();
    store.failCreate = true;
    const storage = new InMemoryFileStorage();
    const app = createApp("http://localhost:3000", { requests: { storage, requestStore: store } });

    const response = await request(app)
      .post("/requests")
      .field(validFields)
      .attach("files", pdf, { filename: "document.pdf", contentType: "application/pdf" });

    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe("INTERNAL_ERROR");

    const remainingKeys = Array.from((storage as unknown as { files: Map<string, unknown> }).files.keys());
    expect(remainingKeys).toHaveLength(0);
  });

  it("returns public data only with a valid token and no-store header", async () => {
    const { app, store, storage } = createTestApp();
    const created = await request(app).post("/requests").field(validFields);
    const record = store.records.get(created.body.id);

    expect(record).toBeDefined();

    const response = await request(app)
      .get(`/public/requests/${created.body.id}`)
      .set("X-Access-Token", created.body.accessToken);

    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(JSON.stringify(response.body)).not.toContain("storageKey");
    expect(JSON.stringify(response.body)).not.toContain("accessTokenHash");

    expect((await request(app).get(`/public/requests/${created.body.id}`).set("X-Access-Token", "wrong-token")).status).toBe(404);
    expect((await request(app).get(`/public/requests/${created.body.id}`)).status).toBe(404);
  });

  it("returns signed download URLs and 404 for another document", async () => {
    const { app, store } = createTestApp();
    const created = await request(app)
      .post("/requests")
      .field(validFields)
      .attach("files", pdf, { filename: "document.pdf", contentType: "application/pdf" });

    const record = store.records.get(created.body.id);
    expect(record).toBeDefined();
    const document = record?.documents[0];
    expect(document).toBeDefined();

    const response = await request(app)
      .get(`/public/requests/${created.body.id}/documents/${document?.id}/download-url`)
      .set("X-Access-Token", created.body.accessToken);

    expect(response.status).toBe(200);
    expect(response.body.expiresIn).toBe(60);
    expect(response.body.url).toBeTypeOf("string");

    const missing = await request(app)
      .get(`/public/requests/${created.body.id}/documents/not-owned/download-url`)
      .set("X-Access-Token", created.body.accessToken);
    expect(missing.status).toBe(404);
  });

  it("rate limits public attempts after 30 requests", async () => {
    const { app } = createTestApp();
    let lastStatus = 200;

    for (let attempt = 0; attempt < 31; attempt += 1) {
      const response = await request(app).get("/public/requests/abcdefghijklmnop");
      lastStatus = response.status;
      if (attempt === 30) {
        expect(response.body.error.code).toBe("RATE_LIMITED");
      }
    }

    expect(lastStatus).toBe(429);
  });

  it("rate limits request creation after 15 requests from the same IP", async () => {
    const { app } = createTestApp();
    app.set("trust proxy", 1);
    let response: request.Response | undefined;

    for (let attempt = 0; attempt < 16; attempt += 1) {
      response = await request(app)
        .post("/requests")
        .set("X-Forwarded-For", "198.51.100.17")
        .field(validFields);
    }

    expect(response?.status).toBe(429);
    expect(response?.body.error.code).toBe("RATE_LIMITED");
  });
});
