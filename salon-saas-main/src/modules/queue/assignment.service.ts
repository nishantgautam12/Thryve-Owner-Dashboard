import mongoose from "mongoose";
import { AppError } from "../../common/errors/app-error.js";
import { AuditEventModel } from "../audit/audit-event.model.js";
import {
  BarberProfileModel,
  type BarberProfileDocument,
} from "../barbers/barber-profile.model.js";
import { SalonMembershipModel } from "../memberships/salon-membership.model.js";
import { SalonModel } from "../salons/salon.model.js";
import { requireActiveSalonMembership } from "../../common/authorization/salon-authorization.js";
import { AssignmentModel } from "./assignment.model.js";
import { VisitModel } from "../visits/visit.model.js";
import {
  createDomainEvent,
  silentEventPublisher,
  type EventPublisher,
} from "../realtime/event-publisher.js";

export class AssignmentRace extends Error {
  constructor() {
    super("Assignment changed concurrently");
    this.name = "AssignmentRace";
  }
}

export class AssignmentService {
  constructor(private readonly publisher: EventPublisher = silentEventPublisher) {}

  async assignWaitingVisits(salonId: string): Promise<number> {
    let assignedCount = 0;
    const profiles = await this.getAvailableProfiles(salonId);
    for (const profile of profiles) {
      const event = await this.assignOne(salonId, profile.id);
      if (event) {
        this.publisher.publish(event);
        assignedCount += 1;
      }
    }
    return assignedCount;
  }

  async assignOne(salonId: string, profileId: string) {
    const session = await mongoose.startSession();
    let event: ReturnType<typeof createDomainEvent> | undefined;
    try {
      await session.withTransaction(async () => {
        event = undefined;
        const profile = await BarberProfileModel.findOne({
          _id: profileId,
          salonId,
          availability: "AVAILABLE",
          activeVisitId: { $exists: false },
        }).session(session).exec();
        if (!profile) return;

        const [salon, membership] = await Promise.all([
          SalonModel.findOne({ _id: salonId, status: "ACTIVE" }).select("_id").session(session).exec(),
          SalonMembershipModel.findOne({
            _id: profile.membershipId,
            salonId,
            userId: profile.userId,
            role: "BARBER",
            status: "ACTIVE",
          }).select("_id").session(session).exec(),
        ]);
        if (!salon || !membership) {
          await BarberProfileModel.updateOne(
            { _id: profile._id, availability: "AVAILABLE" },
            { $set: { availability: "OFFLINE" } },
            { session },
          );
          return;
        }

        const visit = await VisitModel.findOne({
          salonId,
          status: "WAITING",
          requestedBarberProfileId: profile._id,
        })
          .sort({ queuePriority: 1, queueSequence: 1, _id: 1 })
          .session(session)
          .exec()
          ?? await VisitModel.findOne({
            salonId,
            status: "WAITING",
            requestedBarberProfileId: { $exists: false },
          })
            .sort({ queuePriority: 1, queueSequence: 1, _id: 1 })
            .session(session)
            .exec();
        if (!visit) return;

        const now = new Date();
        const claimedVisit = await VisitModel.findOneAndUpdate(
          {
            _id: visit._id,
            salonId,
            status: "WAITING",
            assignedBarberProfileId: { $exists: false },
          },
          {
            $set: {
              status: "ASSIGNED",
              assignedBarberProfileId: profile._id,
            },
            $push: {
              assignments: {
                barberProfileId: profile._id,
                assignedAt: now,
                reason: "AUTO",
              },
            },
          },
          { returnDocument: "after", session },
        ).exec();
        if (!claimedVisit) throw new AssignmentRace();

        const claimedProfile = await BarberProfileModel.updateOne(
          {
            _id: profile._id,
            salonId,
            availability: "AVAILABLE",
            activeVisitId: { $exists: false },
          },
          {
            $set: {
              availability: "BUSY",
              activeVisitId: visit._id,
              lastAssignedAt: now,
            },
          },
          { session },
        );
        if (claimedProfile.modifiedCount !== 1) throw new AssignmentRace();

        await AssignmentModel.create([{
          salonId,
          visitId: visit._id,
          barberProfileId: profile._id,
          status: "ACTIVE",
          assignedAt: now,
        }], { session });
        await AuditEventModel.create([{
          salonId,
          actorId: profile.userId,
          action: "VISIT_ASSIGNED",
          entityType: "Visit",
          entityId: visit._id,
          metadata: { barberProfileId: profile.id, assignmentType: "AUTO" },
        }], { session });
        event = createDomainEvent({
          name: "visit:assigned",
          salonId,
          visibility: "PRIVATE",
          visitId: visit.id,
          barberProfileId: profile.id,
          payload: {
            visitId: visit.id,
            tokenNumber: visit.tokenNumber,
            queueSequence: visit.queueSequence,
            barberProfileId: profile.id,
          },
        });
      });
    } catch (error) {
      if (error instanceof AssignmentRace) return undefined;
      if (isDuplicateKey(error)) return undefined;
      if (error instanceof AppError) throw error;
      throw error;
    } finally {
      await session.endSession();
    }
    if (event) {
      this.publisher.publish(createDomainEvent({
        name: "barber:availability",
        salonId,
        visibility: "PRIVATE",
        ...(event.barberProfileId ? { barberProfileId: event.barberProfileId } : {}),
        payload: {
          ...(event.barberProfileId ? { barberProfileId: event.barberProfileId } : {}),
          availability: "BUSY",
        },
      }));
    }
    return event;
  }

  async setAvailability(actorId: string, salonId: string, availability: "AVAILABLE" | "OFFLINE") {
    await requireActiveSalonMembership(actorId, salonId, ["BARBER"]);
    const [membership, profile] = await Promise.all([
      SalonMembershipModel.findOne({
        userId: actorId,
        salonId,
        role: "BARBER",
        status: "ACTIVE",
      }).select("_id").exec(),
      BarberProfileModel.findOne({ userId: actorId, salonId }).exec(),
    ]);
    if (!membership || !profile) {
      throw new AppError(404, "BARBER_PROFILE_NOT_FOUND", "Active barber profile not found");
    }
    if (profile.activeVisitId) {
      throw new AppError(409, "BARBER_HAS_ACTIVE_VISIT", "Finish the active visit before changing availability");
    }
    const session = await mongoose.startSession();
    let updated: BarberProfileDocument | undefined;
    try {
      await session.withTransaction(async () => {
        const updatedProfile = await BarberProfileModel.findOneAndUpdate(
          {
            _id: profile._id,
            salonId,
            membershipId: membership._id,
            activeVisitId: { $exists: false },
            availability: { $ne: "BUSY" },
          },
          {
            $set: {
              availability,
              ...(availability === "AVAILABLE" ? { lastAvailableAt: new Date() } : {}),
            },
          },
          { returnDocument: "after", runValidators: true, session },
        ).exec();
        if (!updatedProfile) {
          throw new AppError(409, "BARBER_AVAILABILITY_CONFLICT", "Barber availability changed concurrently");
        }
        await AuditEventModel.create([{
          salonId,
          actorId,
          action: "BARBER_AVAILABILITY_CHANGED",
          entityType: "BarberProfile",
          entityId: updatedProfile._id,
          metadata: { availability },
        }], { session });
        updated = updatedProfile;
      });
    } finally {
      await session.endSession();
    }
    if (!updated) throw new Error("Availability transaction completed without a profile");
    this.publisher.publish(createDomainEvent({
      name: "barber:availability",
      salonId,
      visibility: "PRIVATE",
      barberProfileId: updated.id,
      payload: { barberProfileId: updated.id, availability: updated.availability },
    }));
    if (availability === "AVAILABLE") {
      await this.assignWaitingVisits(salonId);
    }
    return updated;
  }

  private getAvailableProfiles(salonId: string) {
    return BarberProfileModel.find({
      salonId,
      availability: "AVAILABLE",
      activeVisitId: { $exists: false },
    })
      .sort({ lastAssignedAt: 1, _id: 1 })
      .exec();
  }
}

function isDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}
