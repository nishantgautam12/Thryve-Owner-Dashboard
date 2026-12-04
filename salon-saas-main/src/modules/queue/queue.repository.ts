import mongoose, { type ClientSession } from "mongoose";
import { QueueCounterModel } from "./queue-counter.model.js";

export class QueueRepository {
  async ensureCounter(salonId: string): Promise<void> {
    try {
      await QueueCounterModel.updateOne(
        { salonId },
        { $setOnInsert: { salonId, nextSequence: 0 } },
        { upsert: true },
      ).exec();
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      const exists = await QueueCounterModel.exists({ salonId });
      if (!exists) throw error;
    }
  }

  async nextSequence(salonId: string, session: ClientSession): Promise<number> {
    const counter = await QueueCounterModel.findOneAndUpdate(
      { salonId },
      { $inc: { nextSequence: 1 } },
      { upsert: true, returnDocument: "after", session },
    ).exec();
    if (!counter) throw new Error("Queue counter update did not return a document");
    return counter.nextSequence;
  }
}

function isDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

export function newDatabaseSession() {
  return mongoose.startSession();
}
