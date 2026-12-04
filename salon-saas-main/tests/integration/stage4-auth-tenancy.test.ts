import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import argon2 from "argon2";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { createApp } from "../../src/app.js";
import { createLogger } from "../../src/config/logger.js";
import { bootstrapSuperAdmin } from "../../src/modules/users/bootstrap.service.js";
import { UserModel, type AccountStatus, type PlatformRole } from "../../src/modules/users/user.model.js";
import { SalonModel } from "../../src/modules/salons/salon.model.js";
import { SalonMembershipModel, type SalonRole } from "../../src/modules/memberships/salon-membership.model.js";
import { AuthSessionModel } from "../../src/modules/auth/session.model.js";
import { PasswordResetTokenModel } from "../../src/modules/auth/password-reset-token.model.js";
import { PasswordRecoveryService } from "../../src/modules/auth/password-recovery.service.js";

const ACCESS_SECRET = "test-access-secret-that-is-long-enough-123";
const REFRESH_SECRET = "test-refresh-secret-that-is-long-enough-456";
const logger = createLogger("silent");
let replicaSet: MongoMemoryReplSet;
let app: ReturnType<typeof createApp>;

async function createUser(
  email: string,
  options: { status?: AccountStatus; platformRole?: PlatformRole } = {},
) {
  return UserModel.create({
    email,
    passwordHash: await argon2.hash("correct-horse-battery-staple", { type: argon2.argon2id }),
    firstName: "Test",
    lastName: "User",
    status: options.status ?? "ACTIVE",
    ...(options.platformRole ? { platformRole: options.platformRole } : {}),
  });
}

async function createSalon(name = "Northside Studio") {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return SalonModel.create({ name, slug, timezone: "Asia/Kolkata" });
}

async function createMembership(userId: string, salonId: string, role: SalonRole) {
  return SalonMembershipModel.create({ userId, salonId, role, status: "ACTIVE" });
}

async function login(email: string, password = "correct-horse-battery-staple") {
  return request(app).post("/api/v1/auth/login").send({ email, password });
}

async function adminSession() {
  await bootstrapSuperAdmin("root@example.com", "bootstrap-secret-password");
  const response = await login("root@example.com", "bootstrap-secret-password");
  return response.body.data as { accessToken: string; refreshToken: string };
}

async function ownerSession(salonId: string) {
  const user = await createUser("owner@example.com");
  await createMembership(user.id, salonId, "OWNER");
  const response = await login(user.email);
  return { user, tokens: response.body.data as { accessToken: string; refreshToken: string } };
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
  ]);
});

beforeEach(async () => {
  await Promise.all([
    UserModel.deleteMany({}),
    SalonModel.deleteMany({}),
    SalonMembershipModel.deleteMany({}),
    AuthSessionModel.deleteMany({}),
    PasswordResetTokenModel.deleteMany({}),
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

describe("Stage 4 authentication and tenant authorization", () => {
  it("1. logs in and returns tokens without exposing password hashes", async () => {
    const user = await createUser("login@example.com");
    const response = await login(user.email);
    expect(response.status).toBe(200);
    expect(response.body.data.accessToken).toBeTruthy();
    expect(response.body.data.refreshToken).toBeTruthy();
    expect(response.body.data.tokenType).toBe("Bearer");
    expect(JSON.stringify(response.body)).not.toContain("passwordHash");
    const session = await AuthSessionModel.findOne({ userId: user._id }).select("+refreshTokenHash").exec();
    expect(session?.refreshTokenHash).not.toBe(response.body.data.refreshToken);
  });

  it("2. rejects an invalid password generically", async () => {
    await createUser("wrong-password@example.com");
    const response = await login("wrong-password@example.com", "incorrect");
    expect(response.status).toBe(401);
    expect(response.body.error.message).toBe("Email or password is incorrect");
  });

  it("3. rejects unknown users with the same generic response", async () => {
    const response = await login("missing@example.com");
    expect(response.status).toBe(401);
    expect(response.body.error.message).toBe("Email or password is incorrect");
  });

  it("3a. omits submitted secrets from validation error details", async () => {
    const response = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "not-an-email", password: "secret-not-for-response" });
    expect(response.status).toBe(400);
    expect(JSON.stringify(response.body)).not.toContain("secret-not-for-response");
  });

  it("4. rejects inactive users without disclosing their status", async () => {
    await createUser("inactive@example.com", { status: "INACTIVE" });
    const response = await login("inactive@example.com");
    expect(response.status).toBe(401);
    expect(response.body.error.message).toBe("Email or password is incorrect");
  });

  it("5. rejects expired access tokens", async () => {
    const user = await createUser("expired-access@example.com");
    const session = await AuthSessionModel.create({
      userId: user._id,
      refreshTokenHash: "a".repeat(64),
      expiresAt: new Date(Date.now() + 60_000),
    });
    const expiredToken = jwt.sign({ sid: session.id }, ACCESS_SECRET, {
      algorithm: "HS256",
      subject: user.id,
      audience: "salon-saas-api",
      issuer: "salon-saas",
      expiresIn: -1,
    });
    const response = await request(app).get("/api/v1/auth/me").set("Authorization", `Bearer ${expiredToken}`);
    expect(response.status).toBe(401);
  });

  it("5a. rejects an access token after its server-side session expires", async () => {
    const user = await createUser("expired-session@example.com");
    const session = await AuthSessionModel.create({
      userId: user._id,
      refreshTokenHash: "b".repeat(64),
      expiresAt: new Date(Date.now() - 1_000),
    });
    const token = jwt.sign({ sid: session.id }, ACCESS_SECRET, {
      algorithm: "HS256",
      subject: user.id,
      audience: "salon-saas-api",
      issuer: "salon-saas",
      expiresIn: "5m",
    });
    const response = await request(app).get("/api/v1/auth/me").set("Authorization", `Bearer ${token}`);
    expect(response.status).toBe(401);
  });

  it("6. rotates refresh tokens and never returns the old token", async () => {
    await createUser("rotate@example.com");
    const initial = await login("rotate@example.com");
    const refreshed = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: initial.body.data.refreshToken });
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.refreshToken).not.toBe(initial.body.data.refreshToken);
  });

  it("7. detects refresh-token reuse and revokes the token family", async () => {
    await createUser("reuse@example.com");
    const initial = await login("reuse@example.com");
    const refreshed = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: initial.body.data.refreshToken });
    const replay = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: initial.body.data.refreshToken });
    expect(refreshed.status).toBe(200);
    expect(replay.status).toBe(401);
    const protectedResponse = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${refreshed.body.data.accessToken}`);
    expect(protectedResponse.status).toBe(401);
  });

  it("8. revokes the current session on logout", async () => {
    await createUser("logout@example.com");
    const tokens = (await login("logout@example.com")).body.data as { accessToken: string };
    const logout = await request(app).post("/api/v1/auth/logout").set("Authorization", `Bearer ${tokens.accessToken}`);
    const me = await request(app).get("/api/v1/auth/me").set("Authorization", `Bearer ${tokens.accessToken}`);
    expect(logout.status).toBe(200);
    expect(me.status).toBe(401);
  });

  it("9. revokes all sessions on logout-all", async () => {
    await createUser("logout-all@example.com");
    const first = (await login("logout-all@example.com")).body.data as { accessToken: string };
    const second = (await login("logout-all@example.com")).body.data as { accessToken: string };
    const logout = await request(app)
      .post("/api/v1/auth/logout-all")
      .set("Authorization", `Bearer ${first.accessToken}`);
    const me = await request(app).get("/api/v1/auth/me").set("Authorization", `Bearer ${second.accessToken}`);
    expect(logout.status).toBe(200);
    expect(me.status).toBe(401);
  });

  it("10. changes password and invalidates every session", async () => {
    await createUser("change-password@example.com");
    const tokens = (await login("change-password@example.com")).body.data as { accessToken: string };
    const changed = await request(app)
      .post("/api/v1/auth/change-password")
      .set("Authorization", `Bearer ${tokens.accessToken}`)
      .send({ currentPassword: "correct-horse-battery-staple", newPassword: "another-strong-password" });
    expect(changed.status).toBe(200);
    expect((await request(app).get("/api/v1/auth/me").set("Authorization", `Bearer ${tokens.accessToken}`)).status).toBe(401);
    expect((await login("change-password@example.com", "another-strong-password")).status).toBe(200);
  });

  it("11. bootstraps exactly one Argon2id Super Admin", async () => {
    await bootstrapSuperAdmin("FIRST@EXAMPLE.COM", "bootstrap-secret-password");
    const admin = await UserModel.findOne({ email: "first@example.com" }).select("+passwordHash").exec();
    expect(admin?.platformRole).toBe("SUPER_ADMIN");
    expect(await argon2.verify(admin!.passwordHash, "bootstrap-secret-password")).toBe(true);
    await expect(bootstrapSuperAdmin("second@example.com", "another-bootstrap-secret")).rejects.toMatchObject({
      code: "BOOTSTRAP_ALREADY_COMPLETED",
    });
  });

  it("11b. prevents concurrent duplicate Super Admin bootstrap accounts", async () => {
    const results = await Promise.allSettled([
      bootstrapSuperAdmin("bootstrap-a@example.com", "bootstrap-secret-password"),
      bootstrapSuperAdmin("bootstrap-b@example.com", "bootstrap-secret-password"),
    ]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(await UserModel.countDocuments({ platformRole: "SUPER_ADMIN" })).toBe(1);
  });

  it("11a. supports provider-independent password recovery with one-time hashed tokens", async () => {
    const user = await createUser("recovery@example.com");
    await login(user.email);
    let deliveryToken = "";
    const recovery = new PasswordRecoveryService(REFRESH_SECRET, {
      async sendPasswordReset(input) {
        deliveryToken = input.token;
      },
    });
    await recovery.requestReset(user.email);
    const stored = await PasswordResetTokenModel.findOne({ userId: user._id })
      .select("+tokenHash")
      .exec();
    expect(deliveryToken).toBeTruthy();
    expect(stored?.tokenHash).not.toBe(deliveryToken);
    await recovery.resetPassword(deliveryToken, "recovered-strong-password");
    expect(await AuthSessionModel.countDocuments({ userId: user._id, revokedAt: { $exists: true } })).toBe(1);
    expect((await login(user.email, "recovered-strong-password")).status).toBe(200);
    await expect(recovery.resetPassword(deliveryToken, "another-new-password")).rejects.toMatchObject({
      code: "PASSWORD_RESET_TOKEN_INVALID",
    });
  });

  it("12. creates salons with the initial Asia/Kolkata timezone", async () => {
    const admin = await adminSession();
    const response = await request(app)
      .post("/api/v1/admin/salons")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ name: "Central Salon", contactEmail: "contact@example.com" });
    expect(response.status).toBe(201);
    expect(response.body.data.salon.slug).toBe("central-salon");
    expect(response.body.data.salon.timezone).toBe("Asia/Kolkata");
  });

  it("13. prevents duplicate generated salon slugs", async () => {
    const admin = await adminSession();
    const first = await request(app)
      .post("/api/v1/admin/salons")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ name: "Same Name" });
    const second = await request(app)
      .post("/api/v1/admin/salons")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ name: "Same---Name" });
    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
  });

  it("14. normalizes and prevents duplicate email addresses", async () => {
    const admin = await adminSession();
    const salon = await createSalon();
    const first = await request(app)
      .post(`/api/v1/admin/salons/${salon.id}/users`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ email: "New@Example.com", password: "password-for-member", firstName: "New", lastName: "Member", role: "OWNER" });
    const second = await request(app)
      .post(`/api/v1/admin/salons/${salon.id}/users`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ email: "new@example.com", password: "password-for-member", firstName: "Other", lastName: "Member", role: "BARBER" });
    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
  });

  it("15. creates an initial owner and membership atomically", async () => {
    const admin = await adminSession();
    const salon = await createSalon();
    const response = await request(app)
      .post(`/api/v1/admin/salons/${salon.id}/users`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ email: "initial-owner@example.com", password: "password-for-owner", firstName: "Initial", lastName: "Owner", role: "OWNER" });
    expect(response.status).toBe(201);
    expect(await SalonMembershipModel.countDocuments({ salonId: salon._id, role: "OWNER" })).toBe(1);
    expect(response.body.data.user.passwordHash).toBeUndefined();
  });

  it("16. prevents duplicate user and salon memberships", async () => {
    const admin = await adminSession();
    const salon = await createSalon();
    const user = await createUser("existing-barber@example.com");
    const membership = await request(app)
      .post(`/api/v1/admin/salons/${salon.id}/memberships`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ userId: user.id, role: "BARBER" });
    const duplicate = await request(app)
      .post(`/api/v1/admin/salons/${salon.id}/memberships`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ userId: user.id, role: "BARBER" });
    expect(membership.status).toBe(201);
    expect(duplicate.status).toBe(409);
    await expect(createMembership(user.id, salon.id, "BARBER")).rejects.toMatchObject({ code: 11000 });
  });

  it("17. permits owners to update only their authorized salon", async () => {
    const salon = await createSalon();
    const { tokens } = await ownerSession(salon.id);
    const response = await request(app)
      .patch(`/api/v1/salons/${salon.id}`)
      .set("Authorization", `Bearer ${tokens.accessToken}`)
      .send({ name: "Owner Updated Salon" });
    expect(response.status).toBe(200);
    expect(response.body.data.salon.name).toBe("Owner Updated Salon");
  });

  it("18. prevents barbers from owner-level capabilities", async () => {
    const salon = await createSalon();
    const barber = await createUser("barber@example.com");
    await createMembership(barber.id, salon.id, "BARBER");
    const tokens = (await login(barber.email)).body.data as { accessToken: string };
    const update = await request(app)
      .patch(`/api/v1/salons/${salon.id}`)
      .set("Authorization", `Bearer ${tokens.accessToken}`)
      .send({ name: "Barber Attempt" });
    const memberships = await request(app)
      .get(`/api/v1/salons/${salon.id}/memberships`)
      .set("Authorization", `Bearer ${tokens.accessToken}`);
    expect(update.status).toBe(403);
    expect(memberships.status).toBe(403);
  });

  it("19. blocks cross-tenant access for guessed salon IDs", async () => {
    const permittedSalon = await createSalon("Permitted Studio");
    const otherSalon = await createSalon("Other Studio");
    const { tokens } = await ownerSession(permittedSalon.id);
    const response = await request(app)
      .get(`/api/v1/salons/${otherSalon.id}`)
      .set("Authorization", `Bearer ${tokens.accessToken}`);
    expect(response.status).toBe(404);
  });

  it("20. rejects client-submitted role escalation for salon owners", async () => {
    const salon = await createSalon();
    const { tokens } = await ownerSession(salon.id);
    const response = await request(app)
      .post(`/api/v1/salons/${salon.id}/memberships/attach`)
      .set("Authorization", `Bearer ${tokens.accessToken}`)
      .send({ userId: new mongoose.Types.ObjectId().toString(), role: "OWNER" });
    expect(response.status).toBe(403);
  });

  it("21. denies non-admin users access to Super Admin APIs", async () => {
    const salon = await createSalon();
    const { tokens } = await ownerSession(salon.id);
    const response = await request(app)
      .post("/api/v1/admin/salons")
      .set("Authorization", `Bearer ${tokens.accessToken}`)
      .send({ name: "Unauthorized Salon" });
    expect(response.status).toBe(403);
    expect(await SalonModel.countDocuments()).toBe(1);
  });

  it("22. handles concurrent refresh requests by revoking the reused family", async () => {
    await createUser("concurrent-refresh@example.com");
    const initial = (await login("concurrent-refresh@example.com")).body.data as { refreshToken: string };
    const refreshRequest = () => request(app).post("/api/v1/auth/refresh").send({ refreshToken: initial.refreshToken });
    const responses = await Promise.all([refreshRequest(), refreshRequest()]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 401]);
    const winningAccessToken = responses.find((response) => response.status === 200)!.body.data.accessToken as string;
    const me = await request(app).get("/api/v1/auth/me").set("Authorization", `Bearer ${winningAccessToken}`);
    expect(me.status).toBe(401);
  });

  it("23. rejects protected requests after the account is deactivated", async () => {
    const user = await createUser("deactivated@example.com");
    const tokens = (await login(user.email)).body.data as { accessToken: string };
    await UserModel.updateOne({ _id: user._id }, { $set: { status: "SUSPENDED" } });
    const response = await request(app).get("/api/v1/auth/me").set("Authorization", `Bearer ${tokens.accessToken}`);
    expect(response.status).toBe(401);
  });

  it("24. rejects inactive salon memberships on tenant-scoped requests", async () => {
    const salon = await createSalon();
    const user = await createUser("inactive-membership@example.com");
    const membership = await createMembership(user.id, salon.id, "OWNER");
    await SalonMembershipModel.updateOne({ _id: membership._id }, { $set: { status: "SUSPENDED" } });
    const tokens = (await login(user.email)).body.data as { accessToken: string };
    const response = await request(app)
      .get(`/api/v1/salons/${salon.id}`)
      .set("Authorization", `Bearer ${tokens.accessToken}`);
    expect(response.status).toBe(404);
  });

  it("25. rate-limits repeated login attempts", async () => {
    const attempts = await Promise.all(
      Array.from({ length: 9 }, () => request(app).post("/api/v1/auth/login").send({
        email: "throttled@example.com",
        password: "wrong-password",
      })),
    );
    expect(attempts.filter((response) => response.status === 429)).toHaveLength(1);
  });

  it("26. lets an owner manage only barber memberships in that salon", async () => {
    const salonA = await createSalon("Membership Salon A");
    const salonB = await createSalon("Membership Salon B");
    const { tokens } = await ownerSession(salonA.id);
    const barberA = await createUser("membership-barber-a@example.com");
    const barberB = await createUser("membership-barber-b@example.com");
    const membershipA = await createMembership(barberA.id, salonA.id, "BARBER");
    const membershipB = await createMembership(barberB.id, salonB.id, "BARBER");

    const updated = await request(app)
      .patch(`/api/v1/salons/${salonA.id}/memberships/${membershipA.id}`)
      .set("Authorization", `Bearer ${tokens.accessToken}`)
      .send({ status: "SUSPENDED" });
    const crossTenant = await request(app)
      .patch(`/api/v1/salons/${salonA.id}/memberships/${membershipB.id}`)
      .set("Authorization", `Bearer ${tokens.accessToken}`)
      .send({ status: "INACTIVE" });
    expect(updated.status).toBe(200);
    expect(updated.body.data.membership.status).toBe("SUSPENDED");
    expect(crossTenant.status).toBe(404);
  });
});
