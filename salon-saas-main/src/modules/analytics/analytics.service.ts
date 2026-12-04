import { AppError } from "../../common/errors/app-error.js";
import { requireActiveSalonMembership } from "../../common/authorization/salon-authorization.js";
import { SalonModel } from "../salons/salon.model.js";
import { QueueService } from "../queue/queue.service.js";
import { VisitModel } from "../visits/visit.model.js";
import { BarberProfileModel } from "../barbers/barber-profile.model.js";
import { zonedLocalTimeToUtc } from "../queue/operating-hours.service.js";

interface DateParts {
  year: number;
  month: number;
  day: number;
}

export class AnalyticsService {
  constructor(private readonly queue: QueueService) {}

  async dashboard(actorId: string, salonId: string) {
    await requireActiveSalonMembership(actorId, salonId, ["OWNER"]);
    const salon = await SalonModel.findOne({ _id: salonId, status: "ACTIVE" })
      .select("timezone")
      .exec();
    if (!salon) throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
    const today = localDateParts(new Date(), salon.timezone);
    const bounds = dateBounds(today, salon.timezone);
    const [queue, completedVisits, serviceValue, availableBarbers] = await Promise.all([
      this.queue.getQueueState(salonId),
      VisitModel.countDocuments({
        salonId,
        status: "COMPLETED",
        completedAt: { $gte: bounds.start, $lt: bounds.end },
      }),
      VisitModel.aggregate<{ total: number }>([
        {
          $match: {
            salonId: salon._id,
            status: "COMPLETED",
            completedAt: { $gte: bounds.start, $lt: bounds.end },
          },
        },
        { $group: { _id: null, total: { $sum: "$serviceTotal" } } },
      ]),
      BarberProfileModel.countDocuments({ salonId, availability: "AVAILABLE" }),
    ]);
    return {
      date: formatDate(today),
      queue,
      completedVisitsToday: completedVisits,
      completedServiceValueToday: serviceValue[0]?.total ?? 0,
      availableBarbers,
      valueDisclaimer: "Completed service value; this is not payment confirmation.",
    };
  }

  async analytics(actorId: string, salonId: string, from: string, to: string) {
    await requireActiveSalonMembership(actorId, salonId, ["OWNER"]);
    const salon = await SalonModel.findOne({ _id: salonId, status: "ACTIVE" })
      .select("timezone")
      .exec();
    if (!salon) throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
    const fromDate = parseDate(from);
    const toDate = parseDate(to);
    if (toDate.getTime() - fromDate.getTime() > 89 * 24 * 60 * 60 * 1_000) {
      throw new AppError(400, "ANALYTICS_RANGE_TOO_LARGE", "Analytics range cannot exceed 90 days");
    }
    const start = dateBounds(parts(fromDate), salon.timezone).start;
    const end = dateBounds(addDays(parts(toDate), 1), salon.timezone).start;
    const [summary, daily, topServices] = await Promise.all([
      VisitModel.aggregate<{ completedVisits: number; completedServiceValue: number }>([
        { $match: { salonId: salon._id, status: "COMPLETED", completedAt: { $gte: start, $lt: end } } },
        {
          $group: {
            _id: null,
            completedVisits: { $sum: 1 },
            completedServiceValue: { $sum: "$serviceTotal" },
          },
        },
      ]),
      VisitModel.aggregate<{
        date: string;
        completedVisits: number;
        completedServiceValue: number;
      }>([
        { $match: { salonId: salon._id, status: "COMPLETED", completedAt: { $gte: start, $lt: end } } },
        {
          $group: {
            _id: {
              $dateToString: { format: "%Y-%m-%d", date: "$completedAt", timezone: salon.timezone },
            },
            completedVisits: { $sum: 1 },
            completedServiceValue: { $sum: "$serviceTotal" },
          },
        },
        { $sort: { _id: 1 } },
        { $project: { _id: 0, date: "$_id", completedVisits: 1, completedServiceValue: 1 } },
      ]),
      VisitModel.aggregate<{
        serviceName: string;
        visitCount: number;
        serviceValue: number;
      }>([
        { $match: { salonId: salon._id, status: "COMPLETED", completedAt: { $gte: start, $lt: end } } },
        { $unwind: "$services" },
        {
          $group: {
            _id: "$services.serviceName",
            visitCount: { $sum: 1 },
            serviceValue: { $sum: "$services.priceSnapshot" },
          },
        },
        { $sort: { visitCount: -1, _id: 1 } },
        { $limit: 10 },
        { $project: { _id: 0, serviceName: "$_id", visitCount: 1, serviceValue: 1 } },
      ]),
    ]);
    return {
      from,
      to,
      completedVisits: summary[0]?.completedVisits ?? 0,
      completedServiceValue: summary[0]?.completedServiceValue ?? 0,
      daily,
      topServices,
      valueDisclaimer: "Completed service value; this is not payment confirmation.",
    };
  }
}

function parseDate(value: string): Date {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new AppError(400, "INVALID_ANALYTICS_DATE", "A valid YYYY-MM-DD date is required");
  }
  return date;
}

function localDateParts(now: Date, timezone: string): DateParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return {
    year: Number(values.get("year")),
    month: Number(values.get("month")),
    day: Number(values.get("day")),
  };
}

function dateBounds(date: DateParts, timezone: string) {
  const next = addDays(date, 1);
  return {
    start: zonedLocalTimeToUtc(date, 0, 0, timezone),
    end: zonedLocalTimeToUtc(next, 0, 0, timezone),
  };
}

function parts(date: Date): DateParts {
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

function addDays(date: DateParts, days: number): DateParts {
  const result = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return { year: result.getUTCFullYear(), month: result.getUTCMonth() + 1, day: result.getUTCDate() };
}

function formatDate(date: DateParts): string {
  return `${date.year.toString().padStart(4, "0")}-${date.month.toString().padStart(2, "0")}-${date.day.toString().padStart(2, "0")}`;
}
