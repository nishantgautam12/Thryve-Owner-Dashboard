import type { ClientSession, Types } from "mongoose";
import { normalizeEmail } from "../../common/utils/normalize-email.js";
import { UserModel, type UserDocument } from "./user.model.js";

export class UserRepository {
  findByEmail(email: string): Promise<UserDocument | null> {
    return UserModel.findOne({ email: normalizeEmail(email) }).select("+passwordHash").exec();
  }

  findById(id: string | Types.ObjectId): Promise<UserDocument | null> {
    return UserModel.findById(id).exec();
  }

  findByIdWithPassword(id: string | Types.ObjectId): Promise<UserDocument | null> {
    return UserModel.findById(id).select("+passwordHash").exec();
  }

  async create(
    data: Pick<UserDocument, "email" | "passwordHash" | "firstName" | "lastName"> &
      Partial<Pick<UserDocument, "phone" | "status" | "platformRole">>,
    session?: ClientSession,
  ): Promise<UserDocument> {
    const options = session ? { session } : {};
    const [user] = await UserModel.create(
      [{ ...data, email: normalizeEmail(data.email) }],
      options,
    );
    if (!user) {
      throw new Error("User creation did not return a document");
    }
    return user;
  }
}
