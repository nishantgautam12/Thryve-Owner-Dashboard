import type { ClientSession } from "mongoose";
import { SalonServiceModel, type SalonServiceDocument } from "./service.model.js";

export class ServiceRepository {
  listActive(salonId: string, ids?: string[], session?: ClientSession) {
    const filter: Record<string, unknown> = { salonId, active: true };
    if (ids) {
      filter._id = { $in: ids };
    }
    return SalonServiceModel.find(filter).session(session ?? null).sort({ category: 1, name: 1 }).exec();
  }

  findById(salonId: string, serviceId: string): Promise<SalonServiceDocument | null> {
    return SalonServiceModel.findOne({ _id: serviceId, salonId }).exec();
  }
}
