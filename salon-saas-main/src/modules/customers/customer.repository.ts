import type { ClientSession, Types } from "mongoose";
import { CustomerModel, type CustomerDocument } from "./customer.model.js";

export class CustomerRepository {
  findInSalon(salonId: string, customerId: string): Promise<CustomerDocument | null> {
    return CustomerModel.findOne({ _id: customerId, salonId }).select("+phoneNormalized").exec();
  }

  async upsertForVisit(
    salonId: string,
    input: {
      name: string;
      phoneNormalized: string;
      notificationConsent: { webPush: boolean; whatsapp: boolean; sms: boolean; updatedAt?: Date };
    },
    session: ClientSession,
  ): Promise<CustomerDocument> {
    const customer = await CustomerModel.findOneAndUpdate(
      { salonId, phoneNormalized: input.phoneNormalized },
      {
        $setOnInsert: {
          salonId,
          name: input.name,
          phoneNormalized: input.phoneNormalized,
          notificationConsent: input.notificationConsent,
          visitCount: 0,
        },
      },
      { upsert: true, returnDocument: "after", session, setDefaultsOnInsert: true },
    )
      .select("+phoneNormalized")
      .exec();
    if (!customer) {
      throw new Error("Customer upsert did not return a document");
    }
    return customer;
  }

  async incrementCompletedVisit(
    salonId: string,
    customerId: Types.ObjectId,
    completedAt: Date,
    session: ClientSession,
  ): Promise<void> {
    const result = await CustomerModel.updateOne(
      { _id: customerId, salonId },
      {
        $inc: { visitCount: 1 },
        $min: { firstVisitAt: completedAt },
        $max: { lastVisitAt: completedAt },
      },
      { session },
    );
    if (result.matchedCount !== 1) {
      throw new Error("Customer record was not found while updating visit statistics");
    }
  }
}
