import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import argon2 from "argon2";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { createApp } from "../../src/app.js";
import { createLogger } from "../../src/config/logger.js";
import { UserModel } from "../../src/modules/users/user.model.js";
import { SalonModel } from "../../src/modules/salons/salon.model.js";
import { SalonMembershipModel } from "../../src/modules/memberships/salon-membership.model.js";
import { AuthSessionModel } from "../../src/modules/auth/session.model.js";
import { PasswordResetTokenModel } from "../../src/modules/auth/password-reset-token.model.js";
import { BarberProfileModel } from "../../src/modules/barbers/barber-profile.model.js";
import { SalonServiceModel } from "../../src/modules/services/service.model.js";
import { VisitModel } from "../../src/modules/visits/visit.model.js";
import { QueueCounterModel } from "../../src/modules/queue/queue-counter.model.js";
import { AssignmentModel } from "../../src/modules/queue/assignment.model.js";
import { CustomerModel } from "../../src/modules/customers/customer.model.js";
import { IdempotencyRecordModel } from "../../src/modules/visits/idempotency-record.model.js";
import { AuditEventModel } from "../../src/modules/audit/audit-event.model.js";
import { NotificationModel } from "../../src/modules/notifications/notification.model.js";
import { NotificationService } from "../../src/modules/notifications/notification.service.js";
import { MonitorTokenModel } from "../../src/modules/monitor/monitor-token.model.js";

const ACCESS_SECRET = "operational-test-access-secret-123456";
const REFRESH_SECRET = "operational-test-refresh-secret-123456";
const logger = createLogger("silent");
const PASSWORD = "correct-horse-battery-staple";
const operatingHours = Object.fromEntries(
  ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
    .map((day) => [day, { open: "00:00", close: "23:59", closed: false }]),
);

let replicaSet: MongoMemoryReplSet;
let app: ReturnType<typeof createApp>;

async function createStaff(email: string, role: "OWNER" | "BARBER", salonId: string) {
  const user = await UserModel.create({
    email,
    passwordHash: await argon2.hash(PASSWORD, { type: argon2.argon2id }),
    firstName: "Test",
    lastName: role,
    status: "ACTIVE",
  });
  const membership = await SalonMembershipModel.create({ userId: user._id, salonId, role, status: "ACTIVE" });
  const profile = role === "BARBER"
    ? await BarberProfileModel.create({
      salonId,
      userId: user._id,
      membershipId: membership._id,
      availability: "AVAILABLE",
    })
    : undefined;
  const login = await request(app).post("/api/v1/auth/login").send({ email, password: PASSWORD });
  return {
    user,
    profile,
    token: (login.body.data as { accessToken: string }).accessToken,
  };
}

async function createSalonAndService() {
  const salon = await SalonModel.create({
    name: "Operational Studio",
    slug: "operational-studio",
    timezone: "Asia/Kolkata",
    operatingHours,
    queueIntakeEnabled: true,
  });
  const service = await SalonServiceModel.create({
    salonId: salon._id,
    name: "Classic Cut",
    normalizedName: "classic cut",
    price: 500,
    estimatedDuration: 30,
    category: "Hair",
    active: true,
  });
  return { salon, service };
}

beforeAll(async () => {
  replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replicaSet.getUri());
  await Promise.all([
    UserModel.init(),
    SalonModel.init(),
    SalonMembershipModel.init(),
    AuthSessionModel.init(),
    PasswordResetTokenModel.init(),
    BarberProfileModel.init(),
    SalonServiceModel.init(),
    VisitModel.init(),
    QueueCounterModel.init(),
    AssignmentModel.init(),
    CustomerModel.init(),
    IdempotencyRecordModel.init(),
    AuditEventModel.init(),
    NotificationModel.init(),
    MonitorTokenModel.init(),
  ]);
});

beforeEach(async () => {
  await Promise.all([
    UserModel.deleteMany({}),
    SalonModel.deleteMany({}),
    SalonMembershipModel.deleteMany({}),
    AuthSessionModel.deleteMany({}),
    PasswordResetTokenModel.deleteMany({}),
    BarberProfileModel.deleteMany({}),
    SalonServiceModel.deleteMany({}),
    VisitModel.deleteMany({}),
    QueueCounterModel.deleteMany({}),
    AssignmentModel.deleteMany({}),
    CustomerModel.deleteMany({}),
    IdempotencyRecordModel.deleteMany({}),
    AuditEventModel.deleteMany({}),
    NotificationModel.deleteMany({}),
    MonitorTokenModel.deleteMany({}),
  ]);
  app = createApp(logger, "http://localhost:5173", false, {
    accessSecret: ACCESS_SECRET,
    refreshSecret: REFRESH_SECRET,
  });
});

afterAll(async () => {
  await mongoose.disconnect();
  await replicaSet.stop();
});

describe("Operational queue and tenant APIs", () => {
  it("accepts a public queue entry, assigns it, and rotates tracking credentials on replay", async () => {
    const { salon, service } = await createSalonAndService();
    const barber = await createStaff("barber@ops.example", "BARBER", salon.id);
    const body = {
      customerName: "Customer One",
      phone: "+919876543210",
      serviceIds: [service.id],
      notificationConsent: { webPush: false, whatsapp: false, sms: true },
    };
    const first = await request(app)
      .post(`/api/v1/public/salons/${salon.slug}/visits`)
      .set("Idempotency-Key", "queue-entry-0001")
      .send(body);
    expect(first.status).toBe(201);
    expect(first.body.data.visit.status).toBe("ASSIGNED");
    expect(first.body.data.trackingToken).toBeTruthy();

    const replay = await request(app)
      .post(`/api/v1/public/salons/${salon.slug}/visits`)
      .set("Idempotency-Key", "queue-entry-0001")
      .send(body);
    expect(replay.status).toBe(201);
    expect(replay.body.data.idempotentReplay).toBe(true);
    expect(replay.body.data.trackingToken).not.toBe(first.body.data.trackingToken);

    const oldTracking = await request(app)
      .post("/api/v1/public/tracking/status")
      .send({ token: first.body.data.trackingToken });
    const currentTracking = await request(app)
      .post("/api/v1/public/tracking/status")
      .send({ token: replay.body.data.trackingToken });
    expect(oldTracking.status).toBe(404);
    expect(currentTracking.status).toBe(200);
    expect(JSON.stringify(currentTracking.body)).not.toContain("Customer One");
    expect(JSON.stringify(currentTracking.body)).not.toContain("+919876543210");
    const notifications = await NotificationModel.find({ salonId: salon._id }).lean().exec();
    expect(notifications).toHaveLength(2);
    expect(notifications.every((item) => item.status === "QUEUED")).toBe(true);
    expect(JSON.stringify(notifications)).not.toContain("+919876543210");
    const notificationService = new NotificationService({
      async send(delivery) {
        expect(delivery.channel).toBe("SMS");
        expect(delivery.phone).toBe("+919876543210");
        return { providerReference: `provider-${delivery.visitId}` };
      },
    });
    expect(await notificationService.dispatchPending(salon.id)).toBe(2);
    const accepted = await NotificationModel.findOne({ salonId: salon._id, status: "ACCEPTED" }).exec();
    expect(accepted).toBeTruthy();
    await notificationService.recordReceipt(salon.id, accepted!.id, {
      status: "DELIVERED",
      providerReference: `provider-${accepted!.visitId.toString()}`,
    });
    expect(await NotificationModel.countDocuments({ salonId: salon._id, status: "DELIVERED" })).toBe(1);

    const visit = await VisitModel.findOne({ salonId: salon._id }).exec();
    expect(visit?.assignedBarberProfileId?.toString()).toBe(barber.profile?.id);
  });

  it("prevents a member of one salon from reading another salon's queue", async () => {
    const { salon: firstSalon } = await createSalonAndService();
    const owner = await createStaff("owner@first.example", "OWNER", firstSalon.id);
    const otherSalon = await SalonModel.create({
      name: "Other Studio",
      slug: "other-studio",
      timezone: "Asia/Kolkata",
      operatingHours,
    });
    const response = await request(app)
      .get(`/api/v1/salons/${otherSalon.id}/queue`)
      .set("Authorization", `Bearer ${owner.token}`);
    expect(response.status).toBe(404);
  });

  it("limits owner dashboard and analytics to owners and the verified salon", async () => {
    const { salon } = await createSalonAndService();
    const owner = await createStaff("owner@dashboard.example", "OWNER", salon.id);
    const barber = await createStaff("barber@dashboard.example", "BARBER", salon.id);
    const ownerResponse = await request(app)
      .get(`/api/v1/salons/${salon.id}/owner/dashboard`)
      .set("Authorization", `Bearer ${owner.token}`);
    const barberResponse = await request(app)
      .get(`/api/v1/salons/${salon.id}/owner/dashboard`)
      .set("Authorization", `Bearer ${barber.token}`);
    expect(ownerResponse.status).toBe(200);
    expect(ownerResponse.body.data.dashboard.completedServiceValueToday).toBe(0);
    expect(barberResponse.status).toBe(403);
  });

  it("restricts monitor token issuance to Super Admin and supports revocation", async () => {
    const { salon } = await createSalonAndService();
    const owner = await createStaff("owner@monitor.example", "OWNER", salon.id);
    const ownerAttempt = await request(app)
      .post(`/api/v1/admin/salons/${salon.id}/monitor-tokens`)
      .set("Authorization", `Bearer ${owner.token}`);
    expect(ownerAttempt.status).toBe(403);

    await UserModel.create({
      email: "platform-admin@monitor.example",
      passwordHash: await argon2.hash(PASSWORD, { type: argon2.argon2id }),
      firstName: "Platform",
      lastName: "Admin",
      status: "ACTIVE",
      platformRole: "SUPER_ADMIN",
    });
    const login = await request(app).post("/api/v1/auth/login").send({
      email: "platform-admin@monitor.example",
      password: PASSWORD,
    });
    const accessToken = (login.body.data as { accessToken: string }).accessToken;
    const created = await request(app)
      .post(`/api/v1/admin/salons/${salon.id}/monitor-tokens`)
      .set("Authorization", `Bearer ${accessToken}`);
    expect(created.status).toBe(201);
    const token = created.body.data as { id: string; token: string };
    const stored = await MonitorTokenModel.findById(token.id).select("+tokenHash").exec();
    expect(stored?.tokenHash).not.toBe(token.token);

    const view = await request(app)
      .get(`/api/v1/public/monitor/${salon.slug}`)
      .set("X-Monitor-Token", token.token);
    expect(view.status).toBe(200);
    const revoked = await request(app)
      .delete(`/api/v1/admin/salons/${salon.id}/monitor-tokens/${token.id}`)
      .set("Authorization", `Bearer ${accessToken}`);
    expect(revoked.status).toBe(200);
    const rejected = await request(app)
      .get(`/api/v1/public/monitor/${salon.slug}`)
      .set("X-Monitor-Token", token.token);
    expect(rejected.status).toBe(401);
  });
});
