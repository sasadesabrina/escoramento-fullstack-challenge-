import { FileStorage, UploadFileInput } from "./file-storage.interface";

interface StoredFile {
  body: Buffer;
  mimeType: string;
  originalName: string;
}

export class InMemoryFileStorage implements FileStorage {
  private readonly files = new Map<string, StoredFile>();

  async upload(input: UploadFileInput): Promise<void> {
    this.files.set(input.key, {
      body: Buffer.from(input.body),
      mimeType: input.mimeType,
      originalName: input.originalName
    });
  }

  async delete(key: string): Promise<void> {
    this.files.delete(key);
  }

  async getSignedDownloadUrl(key: string, originalName: string, expiresInSeconds: number): Promise<string> {
    if (!this.files.has(key)) {
      throw new Error("File not found");
    }
    return `memory://download/${encodeURIComponent(key)}?name=${encodeURIComponent(originalName)}&expires=${expiresInSeconds}`;
  }

  async exists(key: string): Promise<boolean> {
    return this.files.has(key);
  }

  getStoredFile(key: string): StoredFile | undefined {
    const file = this.files.get(key);
    return file ? { ...file, body: Buffer.from(file.body) } : undefined;
  }
}
