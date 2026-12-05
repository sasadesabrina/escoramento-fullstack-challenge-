import { RequestData, RequestDocumentData } from "./request.model";

export interface RequestListResult {
  data: RequestData[];
  total: number;
}

export interface RequestStore {
  create(request: RequestData): Promise<RequestData>;
  findByPublicId(id: string): Promise<RequestData | null>;
  findById(id: string): Promise<RequestData | null>;
  list(status: RequestData["status"] | undefined, page: number, limit: number): Promise<RequestListResult>;
  updateEditableFields(id: string, fields: Partial<Pick<RequestData, "name" | "email" | "phone" | "description">>): Promise<RequestData | null>;
  updateStatus(id: string, currentStatus: RequestData["status"], nextStatus: RequestData["status"]): Promise<RequestData | null>;
  // T5 document operations
  createDocument(requestId: string, document: RequestDocumentData): Promise<RequestDocumentData | null>;
  updateDocument(requestId: string, documentId: string, oldStorageKey: string, replacement: RequestDocumentData): Promise<RequestDocumentData | null>;
  deleteDocument(requestId: string, documentId: string): Promise<boolean>;
  getDocument(requestId: string, documentId: string): Promise<RequestDocumentData | null>;
  listDocuments(requestId: string): Promise<RequestDocumentData[]>;
}
