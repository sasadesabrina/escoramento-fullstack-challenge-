import { describe, expect, it } from "vitest";
import {
  createRequestSchema,
  listRequestsQuerySchema,
  updateRequestSchema,
  updateRequestStatusSchema
} from "../src/modules/requests/request.schemas";

const validRequest = {
  name: "  Maria Silva  ",
  email: "  MARIA@EXAMPLE.COM ",
  phone: "+55 (11) 99999-8888",
  description: "Preciso de equipamentos para uma obra"
};

describe("request Zod schemas", () => {
  it("trims and normalizes valid creation fields", () => {
    const parsed = createRequestSchema.parse(validRequest);
    expect(parsed.name).toBe("Maria Silva");
    expect(parsed.email).toBe("maria@example.com");
  });

  it("rejects name and description length limits", () => {
    expect(createRequestSchema.safeParse({ ...validRequest, name: "A" }).success).toBe(false);
    expect(createRequestSchema.safeParse({ ...validRequest, description: "curta" }).success).toBe(false);
  });

  it("rejects invalid phone digit counts and characters", () => {
    expect(createRequestSchema.safeParse({ ...validRequest, phone: "123456789" }).success).toBe(false);
    expect(createRequestSchema.safeParse({ ...validRequest, phone: "+55 (11) 99999-8888x" }).success).toBe(false);
  });

  it("rejects status and unknown creation fields", () => {
    expect(createRequestSchema.safeParse({ ...validRequest, status: "PENDING" }).success).toBe(false);
    expect(createRequestSchema.safeParse({ ...validRequest, unknown: true }).success).toBe(false);
  });

  it("requires at least one valid update field", () => {
    expect(updateRequestSchema.safeParse({}).success).toBe(false);
    expect(updateRequestSchema.safeParse({ name: "João" }).success).toBe(true);
    expect(updateRequestSchema.safeParse({ unknown: true }).success).toBe(false);
  });

  it("accepts only target status values", () => {
    expect(updateRequestStatusSchema.safeParse({ status: "UNDER_REVIEW" }).success).toBe(true);
    expect(updateRequestStatusSchema.safeParse({ status: "PENDING" }).success).toBe(false);
  });

  it("applies pagination defaults and limits", () => {
    expect(listRequestsQuerySchema.parse({})).toEqual({ page: 1, limit: 10 });
    expect(listRequestsQuerySchema.parse({ status: "PENDING", page: "2", limit: "25" })).toEqual({ status: "PENDING", page: 2, limit: 25 });
    expect(listRequestsQuerySchema.safeParse({ limit: 101 }).success).toBe(false);
  });
});
