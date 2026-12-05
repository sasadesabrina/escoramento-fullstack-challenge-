import { describe, expect, it } from "vitest";
import { generateAccessToken, hashAccessToken, verifyAccessToken } from "../src/modules/auth/access-token";

describe("access tokens", () => {
  it("generates a cryptographically random 32-byte token and validates its hash", () => {
    const token = generateAccessToken();
    expect(Buffer.from(token, "base64url").length).toBe(32);

    const hash = hashAccessToken(token);
    expect(verifyAccessToken(token, hash)).toBe(true);
    expect(verifyAccessToken("wrong-token", hash)).toBe(false);
  });

  it("handles missing, short, and mismatched hashes without timingSafeEqual errors", () => {
    expect(verifyAccessToken(undefined, "abc")).toBe(false);
    expect(verifyAccessToken("short", "x")).toBe(false);
  });
});
