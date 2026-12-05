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

  async findById(id: string): Promise<RequestData | null> {
    return RequestModel.findOne({ id }).lean<RequestData>().exec();
  }

  async list(status: RequestData["status"] | undefined, page: number, limit: number) {
    const filter = status ? { status } : {};
    const [data, total] = await Promise.all([
      RequestModel.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean<RequestData[]>().exec(),
      RequestModel.countDocuments(filter).exec()
    ]);
    return { data, total };
  }

  async updateEditableFields(id: string, fields: Partial<Pick<RequestData, "name" | "email" | "phone" | "description">>): Promise<RequestData | null> {
    return RequestModel.findOneAndUpdate(
      { id, status: { $in: ["PENDING", "UNDER_REVIEW"] } },
      { $set: { ...fields, updatedAt: new Date() } },
      { returnDocument: "after", runValidators: true }
    ).lean<RequestData>().exec();
  }

  async updateStatus(id: string, currentStatus: RequestData["status"], nextStatus: RequestData["status"]): Promise<RequestData | null> {
    return RequestModel.findOneAndUpdate(
      { id, status: currentStatus },
      { $set: { status: nextStatus, updatedAt: new Date() } },
      { returnDocument: "after", runValidators: true }
    ).lean<RequestData>().exec();
  }
}
