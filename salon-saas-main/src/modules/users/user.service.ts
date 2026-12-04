import argon2 from "argon2";
import { AppError } from "../../common/errors/app-error.js";
import { normalizeEmail } from "../../common/utils/normalize-email.js";
import { UserRepository } from "./user.repository.js";
import { toPublicUser, type PublicUser } from "./user.model.js";

export interface CreateUserInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
}

export class UserService {
  constructor(private readonly users = new UserRepository()) {}

  async create(input: CreateUserInput): Promise<PublicUser> {
    try {
      const user = await this.users.create({
        email: normalizeEmail(input.email),
        passwordHash: await argon2.hash(input.password, { type: argon2.argon2id }),
        firstName: input.firstName,
        lastName: input.lastName,
        ...(input.phone ? { phone: input.phone } : {}),
      });
      return toPublicUser(user);
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new AppError(409, "EMAIL_ALREADY_EXISTS", "An account with this email already exists");
      }
      throw error;
    }
  }
}

export function isDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}
