import { VisitModel, type VisitDocument } from "./visit.model.js";

export class VisitRepository {
  findInSalon(salonId: string, visitId: string): Promise<VisitDocument | null> {
    return VisitModel.findOne({ _id: visitId, salonId }).exec();
  }

  listInSalon(salonId: string, filter: Record<string, unknown>, page: number, pageSize: number) {
    const query = { salonId, ...filter };
    return Promise.all([
      VisitModel.find(query)
        .sort({ queuePriority: 1, queueSequence: 1, createdAt: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .exec(),
      VisitModel.countDocuments(query),
    ]);
  }
}
