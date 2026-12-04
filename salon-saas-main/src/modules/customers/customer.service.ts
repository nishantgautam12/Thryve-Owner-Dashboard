import { AppError } from "../../common/errors/app-error.js";
import { normalizeIndianPhoneNumber } from "../../common/utils/indian-phone.js";
import { requireActiveSalonMembership } from "../../common/authorization/salon-authorization.js";
import { CustomerModel } from "./customer.model.js";
import { CustomerRepository } from "./customer.repository.js";
import { VisitModel } from "../visits/visit.model.js";

export interface CustomerSearch {
  query?: string | undefined;
  page: number;
  pageSize: number;
}

export class CustomerService {
  constructor(private readonly customers = new CustomerRepository()) {}

  async listForOwner(actorId: string, salonId: string, search: CustomerSearch) {
    await requireActiveSalonMembership(actorId, salonId, ["OWNER"]);
    const filter: Record<string, unknown> = { salonId };
    if (search.query) {
      const escaped = escapeRegex(search.query.trim());
      const nameFilter = { name: { $regex: escaped, $options: "i" } };
      let normalizedPhone: string | undefined;
      try {
        normalizedPhone = normalizeIndianPhoneNumber(search.query);
      } catch (error) {
        if (!(error instanceof RangeError)) {
          throw error;
        }
      }
      Object.assign(filter, normalizedPhone
        ? { $or: [nameFilter, { phoneNormalized: normalizedPhone }] }
        : nameFilter);
    }
    const [customers, total] = await Promise.all([
      CustomerModel.find(filter)
        .select("+phoneNormalized")
        .sort({ lastVisitAt: -1, createdAt: -1, _id: 1 })
        .skip((search.page - 1) * search.pageSize)
        .limit(search.pageSize)
        .lean()
        .exec(),
      CustomerModel.countDocuments(filter),
    ]);
    return {
      customers: customers.map(toCustomerProfile),
      pagination: { page: search.page, pageSize: search.pageSize, total },
    };
  }

  async getProfile(actorId: string, salonId: string, customerId: string) {
    await requireActiveSalonMembership(actorId, salonId, ["OWNER"]);
    const customer = await this.customers.findInSalon(salonId, customerId);
    if (!customer) {
      throw new AppError(404, "CUSTOMER_NOT_FOUND", "Customer not found");
    }
    return toCustomerProfile(customer);
  }

  async getVisitHistory(actorId: string, salonId: string, customerId: string, page: number, pageSize: number) {
    await requireActiveSalonMembership(actorId, salonId, ["OWNER"]);
    const customer = await CustomerModel.findOne({ _id: customerId, salonId }).select("_id").lean().exec();
    if (!customer) {
      throw new AppError(404, "CUSTOMER_NOT_FOUND", "Customer not found");
    }
    const filter = { salonId, customerId: customer._id };
    const [visits, total] = await Promise.all([
      VisitModel.find(filter)
        .select("-trackingTokenHash")
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean()
        .exec(),
      VisitModel.countDocuments(filter),
    ]);
    return { visits, pagination: { page, pageSize, total } };
  }

  normalizePhone(phone: string): string {
    try {
      return normalizeIndianPhoneNumber(phone);
    } catch (error) {
      if (error instanceof RangeError) {
        throw new AppError(400, "INVALID_PHONE_NUMBER", error.message);
      }
      throw error;
    }
  }
}

export function toCustomerProfile(customer: {
  _id: unknown;
  name: string;
  phoneNormalized: string;
  visitCount: number;
  firstVisitAt?: Date;
  lastVisitAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: String(customer._id),
    name: customer.name,
    phone: customer.phoneNormalized,
    visitCount: customer.visitCount,
    ...(customer.firstVisitAt ? { firstVisitAt: customer.firstVisitAt } : {}),
    ...(customer.lastVisitAt ? { lastVisitAt: customer.lastVisitAt } : {}),
    createdAt: customer.createdAt,
    updatedAt: customer.updatedAt,
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
