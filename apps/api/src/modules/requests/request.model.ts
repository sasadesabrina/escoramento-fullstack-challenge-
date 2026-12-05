import mongoose, { Model, Schema } from "mongoose";
import { RequestStatus, REQUEST_STATUSES } from "./request-status";

export interface RequestDocumentData {
  id: string;
  originalName: string;
  mimeType: "application/pdf" | "image/png" | "image/jpeg";
  size: number;
  storageKey: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface RequestData {
  id: string;
  name: string;
  email: string;
  phone: string;
  description: string;
  status: RequestStatus;
  accessTokenHash: string;
  documents: RequestDocumentData[];
  createdAt: Date;
  updatedAt: Date;
}

export type RequestDocumentModel = RequestData;

const documentSchema = new Schema<RequestDocumentData>({
  id: { type: String, required: true },
  originalName: { type: String, required: true, maxlength: 255 },
  mimeType: {
    type: String,
    enum: ["application/pdf", "image/png", "image/jpeg"] as const,
    required: true
  },
  size: { type: Number, required: true, min: 0, max: 10 * 1024 * 1024 },
  storageKey: { type: String, required: true }
}, {
  _id: false,
  timestamps: true
});

const requestSchema = new Schema<RequestData>({
  id: { type: String, required: true, unique: true, index: true },
  name: { type: String, required: true, minlength: 2, maxlength: 100 },
  email: { type: String, required: true, maxlength: 254, lowercase: true },
  phone: { type: String, required: true },
  description: { type: String, required: true, minlength: 10, maxlength: 2000 },
  status: { type: String, enum: REQUEST_STATUSES, default: "PENDING", required: true },
  accessTokenHash: { type: String, required: true },
  documents: { type: [documentSchema], required: true, default: [], maxlength: 5 }
}, {
  strict: true,
  timestamps: true,
  collection: "requests"
});

export const RequestModel: Model<RequestDocumentModel> =
  mongoose.models.Request as Model<RequestDocumentModel> ??
  mongoose.model<RequestDocumentModel>("Request", requestSchema);

export interface PublicDocumentResponse {
  id: string;
  originalName: string;
  mimeType: RequestDocumentData["mimeType"];
  size: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface PublicRequestResponse {
  id: string;
  name: string;
  email: string;
  phone: string;
  description: string;
  status: RequestStatus;
  documents: PublicDocumentResponse[];
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminRequestListItemResponse {
  id: string;
  name: string;
  email: string;
  phone: string;
  description: string;
  status: RequestStatus;
  createdAt: Date;
  updatedAt: Date;
}

function utcDate(value: Date): Date {
  return new Date(value.toISOString());
}

export function toDocumentResponse(document: RequestDocumentData): PublicDocumentResponse {
  return {
    id: document.id,
    originalName: document.originalName,
    mimeType: document.mimeType,
    size: document.size,
    createdAt: utcDate(document.createdAt),
    updatedAt: utcDate(document.updatedAt)
  };
}

export function toPublicRequestResponse(request: RequestData): PublicRequestResponse {
  return {
    id: request.id,
    name: request.name,
    email: request.email,
    phone: request.phone,
    description: request.description,
    status: request.status,
    documents: request.documents.map(toDocumentResponse),
    createdAt: utcDate(request.createdAt),
    updatedAt: utcDate(request.updatedAt)
  };
}

export function toAdminRequestResponse(request: RequestData): PublicRequestResponse {
  return toPublicRequestResponse(request);
}

export function toAdminRequestListItemResponse(request: RequestData): AdminRequestListItemResponse {
  return {
    id: request.id,
    name: request.name,
    email: request.email,
    phone: request.phone,
    description: request.description,
    status: request.status,
    createdAt: utcDate(request.createdAt),
    updatedAt: utcDate(request.updatedAt)
  };
}
