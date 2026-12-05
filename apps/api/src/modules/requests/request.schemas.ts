import { z } from "zod";
import { REQUEST_STATUSES } from "./request-status";

const nameSchema = z.string().trim().min(2).max(100);
const emailSchema = z.string().trim().toLowerCase().email().max(254);
const phoneSchema = z.string().trim().refine(
  (value) => /^[+()\-\s0-9]+$/.test(value),
  { message: "Telefone contém caracteres inválidos" }
).refine(
  (value) => {
    const digits = value.replace(/\D/g, "");
    return digits.length >= 10 && digits.length <= 15;
  },
  { message: "Telefone deve conter entre 10 e 15 dígitos" }
);
const descriptionSchema = z.string().trim().min(10).max(2000);

export const createRequestSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  phone: phoneSchema,
  description: descriptionSchema
}).strict();

export const updateRequestSchema = z.object({
  name: nameSchema.optional(),
  email: emailSchema.optional(),
  phone: phoneSchema.optional(),
  description: descriptionSchema.optional()
}).strict().refine(
  (value) => Object.keys(value).length > 0,
  { message: "Informe ao menos um campo para edição" }
);

export const updateRequestStatusSchema = z.object({
  status: z.enum(["UNDER_REVIEW", "APPROVED", "CANCELLED"])
}).strict();

export const listRequestsQuerySchema = z.object({
  status: z.enum(REQUEST_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10)
}).strict();

export type CreateRequestInput = z.infer<typeof createRequestSchema>;
export type UpdateRequestInput = z.infer<typeof updateRequestSchema>;
export type UpdateRequestStatusInput = z.infer<typeof updateRequestStatusSchema>;
export type ListRequestsQuery = z.infer<typeof listRequestsQuerySchema>;
