import { createHmac, randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { AppError } from "../../common/errors/app-error.js";
import { requireActiveSalonMembership } from "../../common/authorization/salon-authorization.js";
import { AuditEventModel } from "../audit/audit-event.model.js";
import { BarberProfileModel } from "../barbers/barber-profile.model.js";
import { CustomerRepository } from "../customers/customer.repository.js";
import { normalizeIndianPhoneNumber } from "../../common/utils/indian-phone.js";
import { SalonMembershipModel } from "../memberships/salon-membership.model.js";
import { SalonModel } from "../salons/salon.model.js";
import { SalonServiceModel } from "../services/service.model.js";
import { UserModel } from "../users/user.model.js";
import { IdempotencyRecordModel } from "../visits/idempotency-record.model.js";
import { VisitModel, type VisitDocument, type VisitSource } from "../visits/visit.model.js";
import { AssignmentService } from "./assignment.service.js";
import { QueueRepository } from "./queue.repository.js";
import { AssignmentModel } from "./assignment.model.js";
import { assertQueueIntakeWindow } from "./operating-hours.service.js";
import {
  WaitingTimeService,
  type WaitingQueueItem,
  type WorkloadBarber,
} from "./waiting-time.service.js";
import {
  createDomainEvent,
  silentEventPublisher,
  type EventPublisher,
} from "../realtime/event-publisher.js";
import { NotificationService } from "../notifications/notification.service.js";

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60_000;

export interface QueueJoinInput {
  customerName: string;
  phone: string;
  serviceIds: string[];
  requestedBarberProfileId?: string;
  notificationConsent?: {
    webPush: boolean;
    whatsapp: boolean;
    sms: boolean;
  };
}

export interface QueueJoinResult {
  visit: ReturnType<typeof toQueueConfirmation>;
  trackingToken: string;
  trackingPath: string;
  idempotentReplay: boolean;
}

export class QueueService {
  private readonly queueRepository = new QueueRepository();
  private readonly customers = new CustomerRepository();
  private readonly waitTime = new WaitingTimeService();
  private readonly notifications = new NotificationService();
  private readonly assignment: AssignmentService;

  constructor(
    private readonly tokenSecret: string,
    private readonly publisher: EventPublisher = silentEventPublisher,
  ) {
    this.assignment = new AssignmentService(publisher);
  }

  async joinPublic(
    salonSlug: string,
    input: QueueJoinInput,
    idempotencyKey: string,
  ): Promise<QueueJoinResult> {
    const salon = await SalonModel.findOne({ slug: salonSlug, status: "ACTIVE" }).exec();
    if (!salon) throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
    return this.createVisit(salon.id, input, idempotencyKey, "QR");
  }

  async createManualWalkIn(
    actorId: string,
    salonId: string,
    input: QueueJoinInput,
    idempotencyKey: string,
  ): Promise<QueueJoinResult> {
    await requireActiveSalonMembership(actorId, salonId, ["OWNER", "BARBER"]);
    return this.createVisit(salonId, input, idempotencyKey, "WALK_IN", actorId);
  }

  async getActiveBarbers(salonId: string) {
    return BarberProfileModel.find({
      salonId,
      availability: { $in: ["AVAILABLE", "BUSY"] },
    })
      .select("availability lastAssignedAt")
      .sort({ lastAssignedAt: 1, _id: 1 })
      .lean()
      .exec();
  }

  async getQueueState(salonId: string) {
    const [waitingCount, active, availableBarbers] = await Promise.all([
      VisitModel.countDocuments({ salonId, status: "WAITING" }),
      VisitModel.find({ salonId, status: { $in: ["ASSIGNED", "IN_PROGRESS"] } })
        .select("tokenNumber status assignedBarberProfileId")
        .sort({ updatedAt: 1 })
        .lean()
        .exec(),
      BarberProfileModel.countDocuments({ salonId, availability: "AVAILABLE" }),
    ]);
    return {
      waitingCount,
      activeCount: active.length,
      availableBarbers,
      nowServing: active.map((visit) => ({
        tokenNumber: visit.tokenNumber,
        status: visit.status,
      })),
    };
  }

  async assignWaitingVisits(salonId: string): Promise<number> {
    const startedAt = new Date();
    const assigned = await this.assignment.assignWaitingVisits(salonId);
    await this.refreshWaitingEstimates(salonId);
    await this.enqueueAssignmentNotifications(salonId, startedAt);
    await this.publishQueueState(salonId);
    return assigned;
  }

  async setBarberAvailability(actorId: string, salonId: string, availability: "AVAILABLE" | "OFFLINE") {
    const startedAt = new Date();
    const profile = await this.assignment.setAvailability(actorId, salonId, availability);
    await this.enqueueAssignmentNotifications(salonId, startedAt);
    await this.publishQueueState(salonId);
    return profile;
  }

  async publishQueueState(salonId: string): Promise<void> {
    this.publisher.publish(createDomainEvent({
      name: "queue:updated",
      salonId,
      visibility: "PUBLIC_MONITOR",
      payload: await this.getQueueState(salonId),
    }));
  }

  async rejoinSkipped(token: string, rawIdempotencyKey: string) {
    if (rawIdempotencyKey.length < 8 || rawIdempotencyKey.length > 128) {
      throw new AppError(400, "INVALID_IDEMPOTENCY_KEY", "A valid Idempotency-Key header is required");
    }
    const trackingTokenHash = this.hash(token);
    const current = await VisitModel.findOne({ trackingTokenHash }).select("+trackingTokenHash").exec();
    if (!current) throw new AppError(404, "TRACKING_NOT_FOUND", "Tracking token is invalid or expired");
    const salonId = current.salonId.toString();
    const keyHash = this.hash(`rejoin:${rawIdempotencyKey}`);
    const requestHash = this.hash(`rejoin:${current.id}`);
    const previous = await IdempotencyRecordModel.findOne({ salonId, keyHash }).exec();
    if (previous) {
      if (previous.requestHash !== requestHash) {
        throw new AppError(409, "IDEMPOTENCY_KEY_REUSED", "This Idempotency-Key was already used for a different request");
      }
      const visit = await VisitModel.findOne({ _id: previous.visitId, salonId }).exec();
      if (!visit) throw new AppError(404, "VISIT_NOT_FOUND", "Visit not found");
      return { visit: toQueueConfirmation(visit), idempotentReplay: true };
    }

    await this.queueRepository.ensureCounter(salonId);
    const session = await mongoose.startSession();
    let updatedVisit: VisitDocument | undefined;
    try {
      await session.withTransaction(async () => {
        const [visit, salon] = await Promise.all([
          VisitModel.findOne({ _id: current._id, salonId, trackingTokenHash, status: "SKIPPED" })
            .session(session)
            .exec(),
          SalonModel.findOne({ _id: salonId, status: "ACTIVE" }).session(session).exec(),
        ]);
        if (!visit || !salon) {
          throw new AppError(409, "VISIT_CANNOT_REJOIN", "This skipped visit cannot rejoin the queue");
        }
        const sequence = await this.queueRepository.nextSequence(salonId, session);
        const waiting = await VisitModel.find({ salonId, status: "WAITING" })
          .select("queuePriority queueSequence requestedBarberProfileId services")
          .session(session)
          .lean()
          .exec();
        const { barbers, activeVisits } = await this.loadWorkload(salonId, session);
        const activeByBarber = new Map(activeVisits.map((item) => [item.assignedBarberProfileId?.toString(), item]));
        const estimate = this.waitTime.estimate(
          barbers.map((profile) => ({
            id: profile.id,
            availability: profile.availability,
            activeVisit: activeByBarber.get(profile.id) ?? null,
          })),
          waiting.map(toWaitingItem),
          {
            queuePriority: 1,
            queueSequence: sequence,
            services: visit.services.map((service) => ({ durationSnapshot: service.durationSnapshot })),
          },
        );
        assertQueueIntakeWindow(salon, estimate.projectedCompletionAt);
        const rejoined = await VisitModel.findOneAndUpdate(
          { _id: visit._id, salonId, status: "SKIPPED", trackingTokenHash },
          {
            $set: {
              status: "WAITING",
              source: "REENTRY",
              queuePriority: 1,
              queueSequence: sequence,
              tokenNumber: sequence,
              estimatedWaitMin: estimate.minMinutes,
              estimatedWaitMax: estimate.maxMinutes,
              estimateUpdatedAt: new Date(),
            },
            $unset: { requestedBarberProfileId: 1, assignedBarberProfileId: 1 },
          },
          { returnDocument: "after", session },
        ).exec();
        if (!rejoined) {
          throw new AppError(409, "VISIT_CANNOT_REJOIN", "This skipped visit cannot rejoin the queue");
        }
        await AuditEventModel.create([{
          salonId,
          action: "VISIT_REJOINED",
          entityType: "Visit",
          entityId: visit._id,
          metadata: { queueSequence: sequence, source: "REENTRY" },
        }], { session });
        await IdempotencyRecordModel.create([{
          salonId,
          keyHash,
          requestHash,
          visitId: visit._id,
          expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS),
        }], { session });
        updatedVisit = rejoined;
      });
    } finally {
      await session.endSession();
    }
    if (!updatedVisit) throw new Error("Re-entry transaction completed without a visit");
    this.publisher.publish(createDomainEvent({
      name: "visit:created",
      salonId,
      visitId: updatedVisit.id,
      visibility: "PRIVATE",
      payload: { visitId: updatedVisit.id, tokenNumber: updatedVisit.tokenNumber, status: "WAITING" },
    }));
    await this.assignWaitingVisits(salonId);
    const latest = await VisitModel.findOne({ _id: updatedVisit._id, salonId }).exec();
    return { visit: toQueueConfirmation(latest ?? updatedVisit), idempotentReplay: false };
  }

  private async createVisit(
    salonId: string,
    input: QueueJoinInput,
    rawIdempotencyKey: string,
    source: VisitSource,
    actorId?: string,
  ): Promise<QueueJoinResult> {
    if (rawIdempotencyKey.length < 8 || rawIdempotencyKey.length > 128) {
      throw new AppError(400, "INVALID_IDEMPOTENCY_KEY", "A valid Idempotency-Key header is required");
    }
    let phoneNormalized: string;
    try {
      phoneNormalized = normalizeIndianPhoneNumber(input.phone);
    } catch (error) {
      if (error instanceof RangeError) {
        throw new AppError(400, "INVALID_PHONE_NUMBER", error.message);
      }
      throw error;
    }
    const serviceIds = [...new Set(input.serviceIds)];
    if (serviceIds.length !== input.serviceIds.length) {
      throw new AppError(400, "DUPLICATE_SERVICE", "A service may only be requested once");
    }
    const idempotencyKeyHash = this.hash(rawIdempotencyKey);
    const requestHash = this.hash(JSON.stringify({
      customerName: input.customerName.trim(),
      phoneNormalized,
      serviceIds,
      requestedBarberProfileId: input.requestedBarberProfileId ?? null,
      notificationConsent: input.notificationConsent ?? { webPush: false, whatsapp: false, sms: false },
      source,
    }));
    await this.queueRepository.ensureCounter(salonId);

    let result: QueueJoinResult | undefined;
    let attempt = 0;
    while (!result && attempt < 2) {
      attempt += 1;
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          result = await this.createOrReplayInTransaction(
            session,
            salonId,
            input,
            phoneNormalized,
            serviceIds,
            source,
            actorId,
            idempotencyKeyHash,
            requestHash,
          );
        });
      } catch (error) {
        if (!isDuplicateKey(error)) throw error;
        const existing = await IdempotencyRecordModel.findOne({
          salonId,
          keyHash: idempotencyKeyHash,
        }).exec();
        if (existing) {
          if (existing.requestHash !== requestHash) {
            throw new AppError(409, "IDEMPOTENCY_KEY_REUSED", "This Idempotency-Key was already used for a different request");
          }
          result = await this.replayExisting(
            salonId,
            existing.visitId.toString(),
            idempotencyKeyHash,
            requestHash,
          );
        } else if (attempt === 2) {
          throw new AppError(409, "QUEUE_ENTRY_CONFLICT", "Queue entry conflicted with another request");
        }
      } finally {
        await session.endSession();
      }
    }
    if (!result) throw new Error("Queue transaction completed without a result");

    await this.notifications.enqueueForVisit(salonId, result.visit.id, "VISIT_CREATED");
    if (!result.idempotentReplay) {
      this.publisher.publish(createDomainEvent({
        name: "visit:created",
        salonId,
        visitId: result.visit.id,
        visibility: "PRIVATE",
        payload: {
          visitId: result.visit.id,
          tokenNumber: result.visit.tokenNumber,
          status: result.visit.status,
        },
      }));
      this.publisher.publish(createDomainEvent({
        name: "queue:updated",
        salonId,
        visibility: "PUBLIC_MONITOR",
        payload: await this.getQueueState(salonId),
      }));
      await this.assignWaitingVisits(salonId);
      const latest = await VisitModel.findOne({ _id: result.visit.id, salonId }).exec();
      if (latest) result.visit = toQueueConfirmation(latest);
    }
    return result;
  }

  private async createOrReplayInTransaction(
    session: mongoose.ClientSession,
    salonId: string,
    input: QueueJoinInput,
    phoneNormalized: string,
    serviceIds: string[],
    source: VisitSource,
    actorId: string | undefined,
    idempotencyKeyHash: string,
    requestHash: string,
  ): Promise<QueueJoinResult> {
    const existing = await IdempotencyRecordModel.findOne({
      salonId,
      keyHash: idempotencyKeyHash,
    }).session(session).exec();
    if (existing) {
      if (existing.requestHash !== requestHash) {
        throw new AppError(409, "IDEMPOTENCY_KEY_REUSED", "This Idempotency-Key was already used for a different request");
      }
      return this.rotateExistingToken(session, salonId, existing.visitId.toString());
    }

    const salon = await SalonModel.findOne({ _id: salonId, status: "ACTIVE" }).session(session).exec();
    if (!salon) throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
    if (actorId) {
      await requireActiveSalonMembership(actorId, salonId, ["OWNER", "BARBER"]);
    }

    const services = await SalonServiceModel.find({
      _id: { $in: serviceIds },
      salonId,
      active: true,
    }).session(session).exec();
    if (services.length !== serviceIds.length || services.length === 0) {
      throw new AppError(400, "INVALID_SERVICES", "Select active services from this salon");
    }
    const orderedServices = serviceIds.map((id) => {
      const service = services.find((item) => item.id === id);
      if (!service) throw new AppError(400, "INVALID_SERVICES", "Select active services from this salon");
      return service;
    });

    let requestedBarberProfileId: string | undefined;
    if (input.requestedBarberProfileId) {
      const profile = await BarberProfileModel.findOne({
        _id: input.requestedBarberProfileId,
        salonId,
        availability: { $in: ["AVAILABLE", "BUSY"] },
      }).session(session).exec();
      if (!profile) {
        throw new AppError(400, "REQUESTED_BARBER_UNAVAILABLE", "The requested barber is not accepting visits");
      }
      const eligibleMembership = await SalonMembershipModel.findOne({
        _id: profile.membershipId,
        salonId,
        userId: profile.userId,
        role: "BARBER",
        status: "ACTIVE",
      }).session(session).exec();
      const eligibleUser = await UserModel.findOne({ _id: profile.userId, status: "ACTIVE" })
        .select("_id")
        .session(session)
        .exec();
      if (!eligibleMembership || !eligibleUser) {
        throw new AppError(400, "REQUESTED_BARBER_UNAVAILABLE", "The requested barber is not accepting visits");
      }
      requestedBarberProfileId = profile.id;
    }

    const sequence = await this.queueRepository.nextSequence(salonId, session);
    const waiting = await VisitModel.find({ salonId, status: "WAITING" })
      .select("queuePriority queueSequence requestedBarberProfileId services")
      .session(session)
      .lean()
      .exec();
    const { barbers, activeVisits } = await this.loadWorkload(salonId, session);
    const activeByBarber = new Map(activeVisits.map((visit) => [visit.assignedBarberProfileId?.toString(), visit]));
    const workloadBarbers: WorkloadBarber[] = barbers.map((profile) => ({
      id: profile.id,
      availability: profile.availability,
      activeVisit: activeByBarber.get(profile.id) ?? null,
    }));
    const queuePriority = source === "WALK_IN" ? 0 : 1;
    const snapshots = orderedServices.map((service) => ({
      serviceId: service._id,
      serviceName: service.name,
      priceSnapshot: service.price,
      durationSnapshot: service.estimatedDuration,
      ...(actorId ? { addedBy: new mongoose.Types.ObjectId(actorId) } : {}),
      addedByType: actorId ? "USER" as const : "CUSTOMER" as const,
      addedAt: new Date(),
      kind: "REQUESTED" as const,
    }));
    const estimate = this.waitTime.estimate(
      workloadBarbers,
      waiting.map((visit) => ({
        id: visit._id.toString(),
        queuePriority: visit.queuePriority,
        queueSequence: visit.queueSequence,
        ...(visit.requestedBarberProfileId
          ? { requestedBarberProfileId: visit.requestedBarberProfileId.toString() }
          : {}),
        services: visit.services.map((service) => ({ durationSnapshot: service.durationSnapshot })),
      })),
      {
        queuePriority,
        queueSequence: sequence,
        ...(requestedBarberProfileId ? { requestedBarberProfileId } : {}),
        services: snapshots.map((service) => ({ durationSnapshot: service.durationSnapshot })),
      },
    );
    assertQueueIntakeWindow(salon, estimate.projectedCompletionAt);

    const notificationConsent = {
      webPush: input.notificationConsent?.webPush ?? false,
      whatsapp: input.notificationConsent?.whatsapp ?? false,
      sms: input.notificationConsent?.sms ?? false,
      ...(input.notificationConsent && Object.values(input.notificationConsent).some(Boolean)
        ? { updatedAt: new Date() }
        : {}),
    };
    const customer = await this.customers.upsertForVisit(
      salonId,
      { name: input.customerName.trim(), phoneNormalized, notificationConsent },
      session,
    );
    const trackingToken = randomBytes(32).toString("base64url");
    const [visit] = await VisitModel.create([{
      salonId,
      customerId: customer._id,
      queueSequence: sequence,
      tokenNumber: sequence,
      source,
      queuePriority,
      trackingTokenHash: this.hash(trackingToken),
      trackingTokenVersion: 1,
      services: snapshots,
      status: "WAITING",
      ...(requestedBarberProfileId
        ? { requestedBarberProfileId: new mongoose.Types.ObjectId(requestedBarberProfileId) }
        : {}),
      serviceTotal: roundPrice(snapshots.reduce((sum, service) => sum + service.priceSnapshot, 0)),
      estimatedWaitMin: estimate.minMinutes,
      estimatedWaitMax: estimate.maxMinutes,
      estimateUpdatedAt: new Date(),
      assignments: [],
      ...(actorId ? { createdBy: new mongoose.Types.ObjectId(actorId) } : {}),
    }], { session });
    if (!visit) throw new Error("Visit creation did not return a document");
    await IdempotencyRecordModel.create([{
      salonId,
      keyHash: idempotencyKeyHash,
      requestHash,
      visitId: visit._id,
      expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS),
    }], { session });
    await AuditEventModel.create([{
      salonId,
      ...(actorId ? { actorId: new mongoose.Types.ObjectId(actorId) } : {}),
      action: "VISIT_CREATED",
      entityType: "Visit",
      entityId: visit._id,
      metadata: { source, serviceCount: snapshots.length, queueSequence: sequence },
    }], { session });
    return {
      visit: toQueueConfirmation(visit),
      trackingToken,
      trackingPath: "/api/v1/public/tracking/status",
      idempotentReplay: false,
    };
  }

  private async replayExisting(
    salonId: string,
    visitId: string,
    keyHash: string,
    requestHash: string,
  ): Promise<QueueJoinResult> {
    const record = await IdempotencyRecordModel.findOne({ salonId, visitId, keyHash }).exec();
    if (!record || record.requestHash !== requestHash) {
      throw new AppError(409, "IDEMPOTENCY_KEY_REUSED", "This Idempotency-Key was already used for a different request");
    }
    const session = await mongoose.startSession();
    let result: QueueJoinResult | undefined;
    try {
      await session.withTransaction(async () => {
        result = await this.rotateExistingToken(session, salonId, visitId);
      });
    } finally {
      await session.endSession();
    }
    if (!result) throw new Error("Idempotent replay transaction completed without a result");
    return result;
  }

  private async rotateExistingToken(
    session: mongoose.ClientSession,
    salonId: string,
    visitId: string,
  ): Promise<QueueJoinResult> {
    const trackingToken = randomBytes(32).toString("base64url");
    const visit = await VisitModel.findOneAndUpdate(
      { _id: visitId, salonId },
      { $set: { trackingTokenHash: this.hash(trackingToken) }, $inc: { trackingTokenVersion: 1 } },
      { returnDocument: "after", session },
    ).exec();
    if (!visit) throw new AppError(404, "VISIT_NOT_FOUND", "Visit not found");
    return {
      visit: toQueueConfirmation(visit),
      trackingToken,
      trackingPath: "/api/v1/public/tracking/status",
      idempotentReplay: true,
    };
  }

  async refreshWaitingEstimates(salonId: string): Promise<void> {
    const waiting = await VisitModel.find({ salonId, status: "WAITING" })
      .sort({ queuePriority: 1, queueSequence: 1 })
      .exec();
    if (waiting.length === 0) return;
    const { barbers, activeVisits } = await this.loadWorkload(salonId);
    const activeByBarber = new Map(activeVisits.map((item) => [item.assignedBarberProfileId?.toString(), item]));
    const workloadBarbers: WorkloadBarber[] = barbers.map((profile) => ({
      id: profile.id,
      availability: profile.availability,
      activeVisit: activeByBarber.get(profile.id) ?? null,
    }));
    const queueItems = waiting.map((visit) => ({
      id: visit.id,
      queuePriority: visit.queuePriority,
      queueSequence: visit.queueSequence,
      ...(visit.requestedBarberProfileId
        ? { requestedBarberProfileId: visit.requestedBarberProfileId.toString() }
        : {}),
      services: visit.services.map((service) => ({ durationSnapshot: service.durationSnapshot })),
    }));
    for (const visit of waiting) {
      try {
        const estimate = this.waitTime.estimate(
          workloadBarbers,
          queueItems.filter((item) => item.id !== visit.id),
          {
            queuePriority: visit.queuePriority,
            queueSequence: visit.queueSequence,
            ...(visit.requestedBarberProfileId
              ? { requestedBarberProfileId: visit.requestedBarberProfileId.toString() }
              : {}),
            services: visit.services.map((service) => ({ durationSnapshot: service.durationSnapshot })),
          },
        );
        const changedSignificantly =
          Math.abs(visit.estimatedWaitMin - estimate.minMinutes) >= 5 ||
          Math.abs(visit.estimatedWaitMax - estimate.maxMinutes) >= 5;
        if (!changedSignificantly) continue;
        const update = await VisitModel.updateOne(
          {
            _id: visit._id,
            salonId,
            status: "WAITING",
            estimatedWaitMin: visit.estimatedWaitMin,
            estimatedWaitMax: visit.estimatedWaitMax,
          },
          {
            $set: {
              estimatedWaitMin: estimate.minMinutes,
              estimatedWaitMax: estimate.maxMinutes,
              estimateUpdatedAt: new Date(),
            },
          },
        );
        if (update.modifiedCount === 1) {
          this.publisher.publish(createDomainEvent({
            name: "waiting:estimate",
            salonId,
            visitId: visit.id,
            visibility: "VISIT_TRACKING",
            payload: {
              visitId: visit.id,
              minMinutes: estimate.minMinutes,
              maxMinutes: estimate.maxMinutes,
              isEstimate: true,
            },
          }));
        }
      } catch (error) {
        if (!(error instanceof AppError) || error.code !== "NO_BARBER_AVAILABLE") throw error;
      }
    }
  }

  private async loadWorkload(salonId: string, session?: mongoose.ClientSession) {
    const memberships = await SalonMembershipModel.find({
      salonId,
      role: "BARBER",
      status: "ACTIVE",
    }).select("_id userId").session(session ?? null).lean().exec();
    const activeUserIds = await UserModel.find({
      _id: { $in: memberships.map((membership) => membership.userId) },
      status: "ACTIVE",
    }).distinct("_id").session(session ?? null).exec();
    const profiles = await BarberProfileModel.find({
      salonId,
      membershipId: { $in: memberships.map((membership) => membership._id) },
      userId: { $in: activeUserIds },
      availability: { $in: ["AVAILABLE", "BUSY"] },
    }).session(session ?? null).exec();
    const activeVisits = await VisitModel.find({
      salonId,
      assignedBarberProfileId: { $in: profiles.map((profile) => profile._id) },
      status: { $in: ["ASSIGNED", "IN_PROGRESS"] },
    }).session(session ?? null).exec();
    return { barbers: profiles, activeVisits };
  }

  private async enqueueAssignmentNotifications(salonId: string, assignedAfter: Date): Promise<void> {
    const assignments = await AssignmentModel.find({
      salonId,
      status: "ACTIVE",
      assignedAt: { $gte: assignedAfter },
    }).select("visitId").lean().exec();
    for (const assignment of assignments) {
      await this.notifications.enqueueForVisit(salonId, assignment.visitId.toString(), "VISIT_ASSIGNED");
    }
  }

  private hash(value: string): string {
    return createHmac("sha256", this.tokenSecret).update(value).digest("hex");
  }
}

function toWaitingItem(visit: {
  _id: mongoose.Types.ObjectId;
  queuePriority: number;
  queueSequence: number;
  requestedBarberProfileId?: mongoose.Types.ObjectId;
  services: Array<{ durationSnapshot: number }>;
}): WaitingQueueItem {
  return {
    id: visit._id.toString(),
    queuePriority: visit.queuePriority,
    queueSequence: visit.queueSequence,
    ...(visit.requestedBarberProfileId
      ? { requestedBarberProfileId: visit.requestedBarberProfileId.toString() }
      : {}),
    services: visit.services.map((service) => ({ durationSnapshot: service.durationSnapshot })),
  };
}

export function toQueueConfirmation(visit: VisitDocument) {
  return {
    id: visit.id,
    tokenNumber: visit.tokenNumber,
    queueSequence: visit.queueSequence,
    status: visit.status,
    services: visit.services.map((service) => ({
      name: service.serviceName,
      price: service.priceSnapshot,
      durationMinutes: service.durationSnapshot,
    })),
    serviceTotal: visit.serviceTotal,
    estimatedWait: {
      minMinutes: visit.estimatedWaitMin,
      maxMinutes: visit.estimatedWaitMax,
      isEstimate: true,
    },
    createdAt: visit.createdAt,
  };
}

function isDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

function roundPrice(price: number): number {
  return Math.round((price + Number.EPSILON) * 100) / 100;
}
