import { RequestData } from "./request.model";

export interface RequestStore {
  create(request: RequestData): Promise<RequestData>;
  findByPublicId(id: string): Promise<RequestData | null>;
}
