import { describe, expect, it } from "vitest";
import { InMemoryFileStorage } from "../src/infra/storage/in-memory-file-storage";

describe("InMemoryFileStorage", () => {
  it("stores, finds, signs, and deletes a file", async () => {
    const storage = new InMemoryFileStorage();
    const body = Buffer.from("test-content");

    await storage.upload({ key: "document-1", body, mimeType: "application/pdf", originalName: "document.pdf" });

    expect(await storage.exists("document-1")).toBe(true);
    expect(storage.getStoredFile("document-1")?.body.equals(body)).toBe(true);

    const url = await storage.getSignedDownloadUrl("document-1", "document.pdf", 60);
    expect(url).toContain("expires=60");

    await storage.delete("document-1");
    expect(await storage.exists("document-1")).toBe(false);
  });
});
