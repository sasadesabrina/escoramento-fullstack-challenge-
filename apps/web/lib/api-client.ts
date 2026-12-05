export type RequestStatus = "PENDING" | "UNDER_REVIEW" | "APPROVED" | "CANCELLED";

export type ApiErrorCode =
  | "VALIDATION_ERROR" | "UNAUTHORIZED" | "NOT_FOUND" | "INVALID_STATUS_TRANSITION"
  | "REQUEST_FINALIZED" | "DOCUMENT_LIMIT_REACHED" | "CONCURRENT_UPDATE"
  | "FILE_TOO_LARGE" | "UNSUPPORTED_FILE_TYPE" | "RATE_LIMITED"
  | "STORAGE_UNAVAILABLE" | "INTERNAL_ERROR";

export interface ApiErrorDetails {
  code: ApiErrorCode | string;
  message: string;
  details?: unknown[];
}

export class ApiError extends Error {
  status: number;
  code: string;
  details: unknown[];

  constructor(status: number, payload?: ApiErrorDetails) {
    super(payload?.message || "Não foi possível concluir a operação.");
    this.name = "ApiError";
    this.status = status;
    this.code = payload?.code || "INTERNAL_ERROR";
    this.details = payload?.details || [];
  }
}

export interface RequestDocument {
  id: string;
  originalName: string;
  mimeType: "application/pdf" | "image/png" | "image/jpeg";
  size: number;
  createdAt: string;
  updatedAt: string;
}

export interface RequestSummary {
  id: string;
  name: string;
  email: string;
  phone: string;
  description: string;
  status: RequestStatus;
  documents: RequestDocument[];
  createdAt: string;
  updatedAt: string;
}

export interface RequestListItem extends Omit<RequestSummary, "documents"> {}

export interface RequestListResponse {
  data: RequestListItem[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

const ERROR_TRANSLATIONS: Record<string, string> = {
  VALIDATION_ERROR: "Revise os dados informados.",
  UNAUTHORIZED: "A chave administrativa é inválida.",
  NOT_FOUND: "Identificador ou token inválidos.",
  INVALID_STATUS_TRANSITION: "Esta transição de status não é permitida.",
  REQUEST_FINALIZED: "A solicitação está encerrada e não pode ser alterada.",
  DOCUMENT_LIMIT_REACHED: "O limite máximo é de 5 documentos.",
  CONCURRENT_UPDATE: "Os dados foram alterados recentemente. Recarregue e tente novamente.",
  FILE_TOO_LARGE: "Um arquivo excede o limite de 10 MB.",
  UNSUPPORTED_FILE_TYPE: "Envie apenas PDF, PNG ou JPEG.",
  RATE_LIMITED: "Limite de tentativas excedido. Aguarde antes de tentar novamente.",
  STORAGE_UNAVAILABLE: "O serviço de armazenamento está temporariamente indisponível.",
  INTERNAL_ERROR: "Ocorreu um erro interno inesperado."
};

export function translateApiError(error: ApiError): string {
  if (error.status === 404) return "Solicitação não encontrada ou dados de acesso inválidos.";
  if (error.status === 429) return "Limite de tentativas excedido. Aguarde antes de tentar novamente.";
  return ERROR_TRANSLATIONS[error.code] || error.message;
}

function apiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001").replace(/\/$/, "");
}

async function parseResponse<T>(response: Response): Promise<T> {
  const text = await response.text();
  const data = text ? JSON.parse(text) as unknown : null;
  if (!response.ok) {
    const payload = (data as { error?: ApiErrorDetails } | null)?.error;
    throw new ApiError(response.status, payload);
  }
  return data as T;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}, adminKey?: string): Promise<T> {
  const headers = new Headers(init.headers);
  if (adminKey) headers.set("Authorization", `Bearer ${adminKey}`);
  const response = await fetch(`${apiBaseUrl()}${path}`, { ...init, headers, cache: "no-store" });
  return parseResponse<T>(response);
}

export async function createRequest(form: FormData): Promise<{ id: string; accessToken: string; status: RequestStatus; createdAt: string }> {
  return apiRequest("/requests", { method: "POST", body: form });
}

export async function getPublicRequest(id: string, accessToken: string): Promise<RequestSummary> {
  return apiRequest(`/public/requests/${encodeURIComponent(id)}`, {
    headers: { "X-Access-Token": accessToken }
  });
}

export async function getPublicDownloadUrl(id: string, accessToken: string, docId: string): Promise<{ url: string; expiresIn: number }> {
  return apiRequest(`/public/requests/${encodeURIComponent(id)}/documents/${encodeURIComponent(docId)}/download-url`, {
    headers: { "X-Access-Token": accessToken }
  });
}

export async function listAdminRequests(adminKey: string, page: number, status?: RequestStatus): Promise<RequestListResponse> {
  const params = new URLSearchParams({ page: String(page), limit: "10" });
  if (status) params.set("status", status);
  return apiRequest(`/admin/requests?${params.toString()}`, {}, adminKey);
}

export async function getAdminRequest(adminKey: string, id: string): Promise<RequestSummary> {
  return apiRequest(`/admin/requests/${encodeURIComponent(id)}`, {}, adminKey);
}

export async function updateAdminRequest(adminKey: string, id: string, fields: Partial<{ name: string; email: string; phone: string; description: string }>): Promise<RequestSummary> {
  return apiRequest(`/admin/requests/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(fields)
  }, adminKey);
}

export async function updateAdminStatus(adminKey: string, id: string, status: "UNDER_REVIEW" | "APPROVED" | "CANCELLED"): Promise<RequestSummary> {
  return apiRequest(`/admin/requests/${encodeURIComponent(id)}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status })
  }, adminKey);
}

export async function addAdminDocument(adminKey: string, id: string, file: File): Promise<RequestDocument> {
  const form = new FormData();
  form.set("file", file);
  return apiRequest(`/admin/requests/${encodeURIComponent(id)}/documents`, { method: "POST", body: form }, adminKey);
}

export async function replaceAdminDocument(adminKey: string, id: string, docId: string, file: File): Promise<RequestDocument> {
  const form = new FormData();
  form.set("file", file);
  return apiRequest(`/admin/requests/${encodeURIComponent(id)}/documents/${encodeURIComponent(docId)}`, { method: "PUT", body: form }, adminKey);
}

export async function removeAdminDocument(adminKey: string, id: string, docId: string): Promise<void> {
  await apiRequest(`/admin/requests/${encodeURIComponent(id)}/documents/${encodeURIComponent(docId)}`, { method: "DELETE" }, adminKey);
}

export async function getAdminDownloadUrl(adminKey: string, id: string, docId: string): Promise<{ url: string; expiresIn: number }> {
  return apiRequest(`/admin/requests/${encodeURIComponent(id)}/documents/${encodeURIComponent(docId)}/download-url`, {}, adminKey);
}
