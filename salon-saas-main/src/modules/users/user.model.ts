import { Schema, model, type HydratedDocument } from "mongoose";

export type AccountStatus = "ACTIVE" | "INACTIVE" | "SUSPENDED";
export type PlatformRole = "SUPER_ADMIN";

export interface User {
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  phone?: string;
  status: AccountStatus;
  platformRole?: PlatformRole;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDocument = HydratedDocument<User>;

const userSchema = new Schema<User>(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    firstName: { type: String, required: true, trim: true, maxlength: 100 },
    lastName: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, trim: true, maxlength: 30 },
    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE", "SUSPENDED"],
      default: "ACTIVE",
      required: true,
    },
    platformRole: { type: String, enum: ["SUPER_ADMIN"] },
  },
  { timestamps: true, versionKey: false },
);

userSchema.index({ email: 1 }, { unique: true, name: "users_email_unique" });
userSchema.index(
  { platformRole: 1 },
  {
    unique: true,
    partialFilterExpression: { platformRole: "SUPER_ADMIN" },
    name: "users_single_super_admin",
  },
);

export const UserModel = model<User>("User", userSchema);

export interface PublicUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  status: AccountStatus;
  platformRole?: PlatformRole;
  createdAt: Date;
  updatedAt: Date;
}

export function toPublicUser(user: UserDocument): PublicUser {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    ...(user.phone ? { phone: user.phone } : {}),
    status: user.status,
    ...(user.platformRole ? { platformRole: user.platformRole } : {}),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}
