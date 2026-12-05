import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";

describe("GET /health", () => {
  it("returns 503 with the database disconnected", async () => {
    const response = await request(createApp("http://localhost:3000")).get("/health");

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      error: {
        code: "STORAGE_UNAVAILABLE",
        message: "Serviço indisponível",
        details: []
      }
    });
  });
});
