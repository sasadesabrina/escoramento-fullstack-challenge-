import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function generateAccessToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashAccessToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function verifyAccessToken(token: string | undefined, storedHash: string): boolean {
  if (!token) {
    return false;
  }

  const receivedHash = Buffer.from(hashAccessToken(token), "utf8");
  const expectedHash = Buffer.from(storedHash, "utf8");

  if (receivedHash.length !== expectedHash.length) {
    return false;
  }

  return timingSafeEqual(receivedHash, expectedHash);
}
