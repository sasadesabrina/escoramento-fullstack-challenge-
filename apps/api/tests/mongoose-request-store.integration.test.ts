import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { connectDatabase, disconnectDatabase } from "../src/infra/database/mongoose";
import { InMemoryFileStorage } from "../src/infra/storage/in-memory-file-storage";
import { MongooseRequestStore } from "../src/modules/requests/mongoose-request-store";
import {
  RequestData,
  RequestDocumentData,
  RequestModel,
  toAdminRequestListItemResponse,
  toAdminRequestResponse,
  toPublicRequestResponse
} from "../src/modules/requests/request.model";

const store = new MongooseRequestStore();
const createdRequestIds: string[] = [];
const adminApiKey = "mongoose-integration-admin-key";
let databaseConnected = false;

function makeDocument(index: number): RequestDocumentData {
  const now = new Date();
  return {
    id: `document-${index}-${randomUUID()}`,
    originalName: `document-${index}.pdf`,
    mimeType: "application/pdf",
    size: 128,
    storageKey: `private/${randomUUID()}.pdf`,
    createdAt: now,
    updatedAt: now
  };
}

function makeRequest(documents: RequestDocumentData[] = []): RequestData {
  const now = new Date();
  const value: RequestData = {
    id: randomUUID(),
    name: "Maria Silva",
    email: "maria@example.com",
    phone: "+55 11 99999-8888",
    description: "Necessidade de equipamentos para obra",
    status: "PENDING",
    accessTokenHash: `sha256-${randomUUID()}`,
    documents,
    createdAt: now,
    updatedAt: now
  };
  createdRequestIds.push(value.id);
  return value;
}

beforeAll(async () => {
  await connectDatabase(process.env.MONGODB_URI ?? "mongodb://localhost:27017/escoramento");
  databaseConnected = true;
});

afterEach(async () => {
  if (databaseConnected && createdRequestIds.length > 0) {
    await RequestModel.deleteMany({ id: { $in: createdRequestIds } });
    createdRequestIds.length = 0;
  }
});

afterAll(async () => {
  if (databaseConnected) {
    await disconnectDatabase();
    databaseConnected = false;
  }
});

describe("MongooseRequestStore integration", () => {
  it("persists requests while serializers omit sensitive fields", async () => {
    const input = makeRequest([makeDocument(0)]);
    await store.create(input);

    const persisted = await store.findByPublicId(input.id);
    expect(persisted).toMatchObject({
      id: input.id,
      accessTokenHash: input.accessTokenHash,
      documents: [{ id: input.documents[0]?.id, storageKey: input.documents[0]?.storageKey }]
    });
    if (!persisted) throw new Error("request was not persisted");

    const publicResponse = toPublicRequestResponse(persisted);
    const adminResponse = toAdminRequestResponse(persisted);
    const adminListItem = toAdminRequestListItemResponse(persisted);
    for (const serialized of [publicResponse, adminResponse, adminListItem]) {
      expect(serialized).not.toHaveProperty("accessTokenHash");
      expect(JSON.stringify(serialized)).not.toContain("storageKey");
    }
    expect(publicResponse.documents[0]).not.toHaveProperty("storageKey");
  });

  it("updates status atomically and reports a stale concurrent update", async () => {
    const input = makeRequest();
    await store.create(input);

    const updates = await Promise.all([
      store.updateStatus(input.id, "PENDING", "UNDER_REVIEW"),
      store.updateStatus(input.id, "PENDING", "CANCELLED")
    ]);
    expect(updates.filter((result) => result !== null)).toHaveLength(1);
    expect(updates.filter((result) => result === null)).toHaveLength(1);
    const afterRace = await store.findById(input.id);
    expect(["UNDER_REVIEW", "CANCELLED"]).toContain(afterRace?.status);

    const staleInput = makeRequest();
    await store.create(staleInput);
    const updateStatus = store.updateStatus.bind(store);
    store.updateStatus = async (id, currentStatus, nextStatus) => {
      await updateStatus(id, currentStatus, "UNDER_REVIEW");
      return updateStatus(id, currentStatus, nextStatus);
    };

    try {
      const app = createApp("http://localhost:3000", {
        adminApiKey,
        requests: { requestStore: store, storage: new InMemoryFileStorage() }
      });
      const response = await request(app)
        .patch(`/admin/requests/${staleInput.id}/status`)
        .set("Authorization", `Bearer ${adminApiKey}`)
        .send({ status: "CANCELLED" });

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe("CONCURRENT_UPDATE");
    } finally {
      store.updateStatus = updateStatus;
    }
  });

  it("atomically accepts at most five simultaneous documents", async () => {
    const input = makeRequest();
    await store.create(input);

    const results = await Promise.all(
      Array.from({ length: 6 }, (_, index) => store.createDocument(input.id, makeDocument(index)))
    );
    expect(results.filter((result) => result !== null)).toHaveLength(5);
    expect(results.filter((result) => result === null)).toHaveLength(1);
    expect(await store.listDocuments(input.id)).toHaveLength(5);

    const app = createApp("http://localhost:3000", {
      adminApiKey,
      requests: { requestStore: store, storage: new InMemoryFileStorage() }
    });
    const response = await request(app)
      .post(`/admin/requests/${input.id}/documents`)
      .set("Authorization", `Bearer ${adminApiKey}`)
      .attach("file", Buffer.from("%PDF-valid"), { filename: "sixth.pdf", contentType: "application/pdf" });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("DOCUMENT_LIMIT_REACHED");
  });

  it("replaces a document atomically while preserving its docId", async () => {
    const original = makeDocument(0);
    const input = makeRequest([original]);
    await store.create(input);
    const replacement: RequestDocumentData = {
      ...original,
      originalName: "replacement.pdf",
      storageKey: `private/${randomUUID()}.pdf`,
      updatedAt: new Date()
    };

    const updated = await store.updateDocument(input.id, original.id, original.storageKey, replacement);
    expect(updated).toMatchObject({ id: original.id, storageKey: replacement.storageKey });

    const persisted = await store.findById(input.id);
    expect(persisted?.documents).toHaveLength(1);
    expect(persisted?.documents[0]).toMatchObject({ id: original.id, storageKey: replacement.storageKey });
    expect(await store.updateDocument(input.id, original.id, original.storageKey, replacement)).toBeNull();
  });
});