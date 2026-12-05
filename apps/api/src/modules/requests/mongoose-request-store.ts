import { RequestData, RequestModel } from "./request.model";
import { RequestStore } from "./request-store.interface";

export class MongooseRequestStore implements RequestStore {
  async create(request: RequestData): Promise<RequestData> {
    const created = await RequestModel.create(request);
    return created.toObject() as RequestData;
  }

  async findByPublicId(id: string): Promise<RequestData | null> {
    const found = await RequestModel.findOne({ id }).lean<RequestData>().exec();
    return found;
  }
}
