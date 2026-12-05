import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { S3FileStorage } from "../src/infra/storage/s3-file-storage";

const storage = new S3FileStorage({
  endpoint: process.env.S3_ENDPOINT ?? "http://localhost:9000",
  publicEndpoint: process.env.S3_PUBLIC_ENDPOINT ?? "http://localhost:9000",
  region: process.env.S3_REGION ?? "us-east-1",
  bucket: process.env.S3_BUCKET ?? "escoramento-documents",
  accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "change-this-storage-access-key",
  secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "change-this-storage-secret-key",
  forcePathStyle: true
});

describe("S3FileStorage integration", () => {
  it("uploads, signs, downloads exact content, and exposes attachment disposition", async () => {
    const key = `integration-${randomUUID()}.txt`;
    const content = Buffer.from("escoramento-s3-content", "utf8");

    await storage.upload({
      key,
      body: content,
      mimeType: "text/plain",
      originalName: "documento prova.txt"
    });

    expect(await storage.exists(key)).toBe(true);

    const url = await storage.getSignedDownloadUrl(key, "documento prova.txt", 60);
    const response = await fetch(url);

    expect(response.status).toBe(200);
    expect(Buffer.from(await response.arrayBuffer()).equals(content)).toBe(true);
    expect(response.headers.get("content-disposition")).toContain("attachment");

    await storage.delete(key);
  });
});
