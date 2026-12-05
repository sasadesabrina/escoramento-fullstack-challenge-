export interface UploadFileInput {
  key: string;
  body: Buffer;
  mimeType: string;
  originalName: string;
}

export interface FileStorage {
  upload(input: UploadFileInput): Promise<void>;
  delete(key: string): Promise<void>;
  getSignedDownloadUrl(key: string, originalName: string, expiresInSeconds: number): Promise<string>;
  exists(key: string): Promise<boolean>;
}
