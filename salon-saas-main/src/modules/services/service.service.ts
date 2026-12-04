import { AppError } from "../../common/errors/app-error.js";
import { requireActiveSalonMembership } from "../../common/authorization/salon-authorization.js";
import { SalonServiceModel, type SalonServiceDocument } from "./service.model.js";
import { ServiceRepository } from "./service.repository.js";
import { UserModel } from "../users/user.model.js";

export interface ServiceInput {
  name: string;
  description?: string;
  price: number;
  estimatedDuration: number;
  category: string;
}

export interface ServiceSearch {
  query?: string | undefined;
  category?: string | undefined;
  active?: boolean | undefined;
  page: number;
  pageSize: number;
}

export class ServiceService {
  constructor(private readonly services = new ServiceRepository()) {}

  async listPublic(salonId: string) {
    return this.services.listActive(salonId);
  }

  async listForOwner(actorId: string, salonId: string, search: ServiceSearch) {
    await requireActiveSalonMembership(actorId, salonId, ["OWNER"]);
    const filter: Record<string, unknown> = { salonId };
    if (search.active !== undefined) filter.active = search.active;
    if (search.category) filter.category = search.category;
    if (search.query) {
      filter.name = { $regex: escapeRegex(search.query.trim()), $options: "i" };
    }
    const [services, total] = await Promise.all([
      SalonServiceModel.find(filter)
        .sort({ category: 1, name: 1, _id: 1 })
        .skip((search.page - 1) * search.pageSize)
        .limit(search.pageSize)
        .lean()
        .exec(),
      SalonServiceModel.countDocuments(filter),
    ]);
    return { services, pagination: { page: search.page, pageSize: search.pageSize, total } };
  }

  async create(actorId: string, salonId: string, input: ServiceInput): Promise<SalonServiceDocument> {
    await this.requireCatalogManager(actorId, salonId);
    try {
      return await SalonServiceModel.create({
        ...input,
        price: roundPrice(input.price),
        salonId,
        normalizedName: normalizeName(input.name),
      });
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new AppError(409, "SERVICE_ALREADY_EXISTS", "A service with this name already exists");
      }
      throw error;
    }
  }

  async update(
    actorId: string,
    salonId: string,
    serviceId: string,
    input: Partial<ServiceInput> & { active?: boolean },
  ): Promise<SalonServiceDocument> {
    await this.requireCatalogManager(actorId, salonId);
    const update: Record<string, unknown> = { ...input };
    if (input.price !== undefined) update.price = roundPrice(input.price);
    if (input.name) update.normalizedName = normalizeName(input.name);
    let service: SalonServiceDocument | null;
    try {
      service = await SalonServiceModel.findOneAndUpdate(
        { _id: serviceId, salonId },
        { $set: update },
        { returnDocument: "after", runValidators: true },
      ).exec();
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new AppError(409, "SERVICE_ALREADY_EXISTS", "A service with this name already exists");
      }
      throw error;
    }
    if (!service) {
      throw new AppError(404, "SERVICE_NOT_FOUND", "Service not found");
    }
    return service;
  }

  async get(actorId: string, salonId: string, serviceId: string) {
    await this.requireCatalogManager(actorId, salonId);
    const service = await this.services.findById(salonId, serviceId);
    if (!service) {
      throw new AppError(404, "SERVICE_NOT_FOUND", "Service not found");
    }
    return service;
  }

  private async requireCatalogManager(actorId: string, salonId: string): Promise<void> {
    const admin = await UserModel.exists({
      _id: actorId,
      status: "ACTIVE",
      platformRole: "SUPER_ADMIN",
    });
    if (admin) {
      return;
    }
    await requireActiveSalonMembership(actorId, salonId, ["OWNER"]);
  }
}

export function normalizeName(value: string): string {
  return value.trim().toLocaleLowerCase("en-IN");
}

function roundPrice(price: number): number {
  return Math.round((price + Number.EPSILON) * 100) / 100;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}
