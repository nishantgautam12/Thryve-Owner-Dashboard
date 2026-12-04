export const openApiDocument = {
  openapi: "3.1.0",
  info: {
    title: "Salon SaaS API",
    version: "1.0.0",
    description: "Authentication, platform administration, and salon tenant endpoints.",
  },
  servers: [{ url: "/api/v1" }],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
    },
    schemas: {
      TokenPair: {
        type: "object",
        required: ["accessToken", "refreshToken", "tokenType", "expiresIn"],
        properties: {
          accessToken: { type: "string" },
          refreshToken: { type: "string", description: "Opaque token; store securely and rotate on refresh." },
          tokenType: { type: "string", const: "Bearer" },
          expiresIn: { type: "integer", description: "Access token lifetime in seconds." },
        },
      },
      SalonUserInput: {
        type: "object",
        required: ["email", "password", "firstName", "lastName", "role"],
        properties: {
          email: { type: "string", format: "email" },
          password: { type: "string", minLength: 12 },
          firstName: { type: "string" },
          lastName: { type: "string" },
          phone: { type: "string" },
          role: { type: "string", enum: ["OWNER", "BARBER"] },
        },
        additionalProperties: false,
      },
      CreateSalon: {
        type: "object",
        required: ["name"],
        properties: {
          name: { type: "string" },
          timezone: { type: "string", default: "Asia/Kolkata" },
          contactEmail: { type: "string", format: "email" },
          phone: { type: "string" },
          address: { type: "object" },
          operatingHours: { type: "object" },
          queueIntakeEnabled: { type: "boolean", default: true },
        },
        additionalProperties: false,
      },
      UpdateSalon: {
        type: "object",
        properties: {
          name: { type: "string" },
          timezone: { type: "string" },
          contactEmail: { type: "string", format: "email" },
          phone: { type: "string" },
          address: { type: "object" },
          operatingHours: { type: "object" },
          queueIntakeEnabled: { type: "boolean" },
          status: { type: "string", enum: ["ACTIVE", "SUSPENDED"] },
        },
        additionalProperties: false,
      },
      SalonProfileUpdate: {
        type: "object",
        properties: {
          name: { type: "string" },
          timezone: { type: "string" },
          contactEmail: { type: "string", format: "email" },
          phone: { type: "string" },
          address: { type: "object" },
          operatingHours: { type: "object" },
          queueIntakeEnabled: { type: "boolean" },
        },
        additionalProperties: false,
      },
      TenantBarberInput: {
        type: "object",
        required: ["email", "password", "firstName", "lastName"],
        properties: {
          email: { type: "string", format: "email" },
          password: { type: "string", minLength: 12 },
          firstName: { type: "string" },
          lastName: { type: "string" },
          phone: { type: "string" },
        },
        additionalProperties: false,
      },
      QueueVisitInput: {
        type: "object",
        required: ["customerName", "phone", "serviceIds"],
        properties: {
          customerName: { type: "string", minLength: 1, maxLength: 120 },
          phone: { type: "string", minLength: 8, maxLength: 24 },
          serviceIds: { type: "array", minItems: 1, maxItems: 10, items: { type: "string", pattern: "^[a-fA-F0-9]{24}$" } },
          requestedBarberProfileId: { type: "string", pattern: "^[a-fA-F0-9]{24}$" },
          notificationConsent: {
            type: "object",
            properties: {
              webPush: { type: "boolean", default: false },
              whatsapp: { type: "boolean", default: false },
              sms: { type: "boolean", default: false },
            },
            additionalProperties: false,
          },
        },
        additionalProperties: false,
      },
      TrackingTokenInput: {
        type: "object",
        required: ["token"],
        properties: { token: { type: "string", minLength: 32, maxLength: 256 } },
        additionalProperties: false,
      },
      DateRange: {
        type: "object",
        required: ["from", "to"],
        properties: {
          from: { type: "string", format: "date" },
          to: { type: "string", format: "date" },
        },
      },
    },
  },
  paths: {
    "/health/live": {
      get: {
        operationId: "healthLive",
        summary: "Check process liveness",
        responses: { "200": { description: "Process is alive" } },
      },
    },
    "/health/ready": {
      get: {
        operationId: "healthReady",
        summary: "Check database readiness",
        responses: { "200": { description: "Database is ready" }, "503": { description: "Database is unavailable" } },
      },
    },
    "/openapi.json": {
      get: {
        operationId: "getOpenApiDocument",
        summary: "Get the OpenAPI 3.1 document",
        responses: { "200": { description: "OpenAPI document" } },
      },
    },
    "/auth/login": {
      post: {
        operationId: "login",
        summary: "Authenticate with email and password",
        requestBody: {
          required: true,
          content: { "application/json": { schema: { type: "object", required: ["email", "password"] } } },
        },
        responses: { "200": { description: "Access and refresh tokens" }, "401": { description: "Invalid credentials" }, "429": { description: "Rate limit exceeded" } },
      },
    },
    "/auth/refresh": {
      post: {
        operationId: "refreshSession",
        summary: "Rotate the refresh token",
        requestBody: {
          required: true,
          content: { "application/json": { schema: { type: "object", required: ["refreshToken"] } } },
        },
        responses: { "200": { description: "Rotated token pair" }, "401": { description: "Invalid, expired, or reused token" }, "429": { description: "Rate limit exceeded" } },
      },
    },
    "/auth/logout": {
      post: {
        operationId: "logout",
        summary: "Revoke the current session",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Session revoked" }, "401": { description: "Unauthenticated" } },
      },
    },
    "/auth/logout-all": {
      post: {
        operationId: "logoutAll",
        summary: "Revoke every session for the current user",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Sessions revoked" }, "401": { description: "Unauthenticated" } },
      },
    },
    "/auth/me": {
      get: {
        operationId: "currentUser",
        summary: "Get the authenticated profile",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Current user without password credentials" }, "401": { description: "Unauthenticated" } },
      },
    },
    "/auth/change-password": {
      post: {
        operationId: "changePassword",
        summary: "Change password and revoke all sessions",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { type: "object", required: ["currentPassword", "newPassword"] } } },
        },
        responses: { "200": { description: "Password changed" }, "400": { description: "Current password is incorrect" }, "401": { description: "Unauthenticated" } },
      },
    },
    "/admin/salons": {
      post: {
        operationId: "createSalon",
        summary: "Create a salon (Super Admin)",
        security: [{ bearerAuth: [] }],
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/CreateSalon" } } } },
        responses: { "201": { description: "Salon created" }, "403": { description: "Super Admin required" }, "409": { description: "Public slug already exists" } },
      },
      get: {
        operationId: "listSalons",
        summary: "List salons (Super Admin)",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Salon list" }, "403": { description: "Super Admin required" } },
      },
    },
    "/admin/salons/{salonId}": {
      parameters: [{ name: "salonId", in: "path", required: true, schema: { type: "string" } }],
      get: {
        operationId: "getAdminSalon",
        summary: "Get a salon (Super Admin)",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Salon profile" }, "404": { description: "Salon not found" } },
      },
      patch: {
        operationId: "updateAdminSalon",
        summary: "Update salon profile or activation status (Super Admin)",
        security: [{ bearerAuth: [] }],
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/UpdateSalon" } } } },
        responses: { "200": { description: "Updated salon" }, "403": { description: "Super Admin required" }, "404": { description: "Salon not found" } },
      },
    },
    "/admin/salons/{salonId}/users": {
      post: {
        operationId: "createSalonUser",
        summary: "Create a salon user and membership atomically (Super Admin)",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "salonId", in: "path", required: true, schema: { type: "string" } }],
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/SalonUserInput" } } } },
        responses: { "201": { description: "User and membership created" }, "403": { description: "Super Admin required" }, "409": { description: "Email or membership already exists" } },
      },
    },
    "/admin/salons/{salonId}/memberships": {
      post: {
        operationId: "attachExistingSalonUser",
        summary: "Add an existing active user to a salon (Super Admin)",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "salonId", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["userId", "role"],
                properties: {
                  userId: { type: "string" },
                  role: { type: "string", enum: ["OWNER", "BARBER"] },
                },
                additionalProperties: false,
              },
            },
          },
        },
        responses: { "201": { description: "Membership created" }, "403": { description: "Super Admin required" }, "409": { description: "Membership already exists" } },
      },
    },
    "/salons/{salonId}": {
      parameters: [{ name: "salonId", in: "path", required: true, schema: { type: "string" } }],
      get: {
        operationId: "getSalonProfile",
        summary: "Get a profile for an active salon membership",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Salon profile" }, "404": { description: "Salon or active membership not found" } },
      },
      patch: {
        operationId: "updateSalonProfile",
        summary: "Update profile for salon owners",
        security: [{ bearerAuth: [] }],
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/SalonProfileUpdate" } } } },
        responses: { "200": { description: "Updated salon" }, "403": { description: "Owner role required" } },
      },
    },
    "/salons/{salonId}/memberships": {
      parameters: [{ name: "salonId", in: "path", required: true, schema: { type: "string" } }],
      get: {
        operationId: "listSalonMemberships",
        summary: "List memberships for salon owners",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Salon memberships" }, "403": { description: "Owner role required" } },
      },
      post: {
        operationId: "createSalonBarber",
        summary: "Create a barber account and membership for this salon",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/TenantBarberInput" } } },
        },
        responses: { "201": { description: "Barber and membership created" }, "403": { description: "Owner role required" }, "409": { description: "Email already exists" } },
      },
    },
    "/salons/{salonId}/memberships/attach": {
      post: {
        operationId: "attachExistingBarber",
        summary: "Add an existing active user as a barber to this salon",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "salonId", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["userId", "role"],
                properties: {
                  userId: { type: "string" },
                  role: { type: "string", const: "BARBER" },
                },
                additionalProperties: false,
              },
            },
          },
        },
        responses: { "201": { description: "Membership created" }, "403": { description: "Owner role required" }, "409": { description: "Membership already exists" } },
      },
    },
    "/salons/{salonId}/memberships/{membershipId}": {
      parameters: [
        { name: "salonId", in: "path", required: true, schema: { type: "string" } },
        { name: "membershipId", in: "path", required: true, schema: { type: "string" } },
      ],
      patch: {
        operationId: "updateBarberMembershipStatus",
        summary: "Activate, deactivate, or suspend a barber in this salon",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["status"],
                properties: { status: { type: "string", enum: ["ACTIVE", "INACTIVE", "SUSPENDED"] } },
                additionalProperties: false,
              },
            },
          },
        },
        responses: { "200": { description: "Membership status updated" }, "403": { description: "Owner role required" }, "404": { description: "Barber membership not found in this salon" } },
      },
    },
    "/admin/salons/{salonId}/monitor-tokens": {
      post: {
        operationId: "createMonitorToken",
        summary: "Create a one-time display monitor credential (Super Admin)",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "salonId", in: "path", required: true, schema: { type: "string" } }],
        responses: { "201": { description: "Monitor token returned once" }, "403": { description: "Super Admin required" } },
      },
    },
    "/admin/salons/{salonId}/monitor-tokens/{tokenId}": {
      delete: {
        operationId: "revokeMonitorToken",
        summary: "Revoke a monitor credential",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "salonId", in: "path", required: true, schema: { type: "string" } },
          { name: "tokenId", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: { "200": { description: "Monitor token revoked" }, "403": { description: "Super Admin required" }, "404": { description: "Token not found" } },
      },
    },
    "/public/salons/{slug}": {
      get: {
        operationId: "getPublicSalon",
        summary: "Get public salon profile",
        parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Public salon profile" }, "404": { description: "Salon not found" } },
      },
    },
    "/public/salons/{slug}/services": {
      get: {
        operationId: "listPublicSalonServices",
        summary: "List active services and prices",
        parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Active public service catalog" }, "404": { description: "Salon not found" } },
      },
    },
    "/public/salons/{slug}/queue": {
      get: {
        operationId: "getPublicQueueAvailability",
        summary: "Get privacy-safe queue availability",
        parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Queue availability without customer identities" }, "404": { description: "Salon not found" } },
      },
    },
    "/public/salons/{slug}/visits": {
      post: {
        operationId: "joinPublicQueue",
        summary: "Join the salon queue using its public QR link",
        parameters: [
          { name: "slug", in: "path", required: true, schema: { type: "string" } },
          { name: "Idempotency-Key", in: "header", required: true, schema: { type: "string", minLength: 8, maxLength: 128 } },
        ],
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/QueueVisitInput" } } } },
        responses: { "201": { description: "Queue entry and one-time tracking token" }, "409": { description: "Queue closed, cutoff reached, or idempotency conflict" }, "429": { description: "Rate limit exceeded" } },
      },
    },
    "/public/tracking/status": {
      post: {
        operationId: "trackVisit",
        summary: "Get privacy-limited visit status",
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/TrackingTokenInput" } } } },
        responses: { "200": { description: "Visit status and estimated wait without customer PII" }, "404": { description: "Invalid or revoked tracking token" } },
      },
    },
    "/public/tracking/rejoin": {
      post: {
        operationId: "rejoinSkippedVisit",
        summary: "Rejoin the queue after being marked absent",
        parameters: [{ name: "Idempotency-Key", in: "header", required: true, schema: { type: "string" } }],
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/TrackingTokenInput" } } } },
        responses: { "200": { description: "Queue re-entry" }, "409": { description: "Visit cannot rejoin or idempotency conflict" } },
      },
    },
    "/public/monitor/{slug}": {
      get: {
        operationId: "getPublicMonitor",
        summary: "Get safe monitor state using a dedicated credential",
        parameters: [
          { name: "slug", in: "path", required: true, schema: { type: "string" } },
          { name: "X-Monitor-Token", in: "header", required: true, schema: { type: "string" } },
        ],
        responses: { "200": { description: "Privacy-safe public queue state" }, "401": { description: "Invalid or expired monitor token" } },
      },
    },
    "/salons/{salonId}/queue": {
      get: {
        operationId: "getStaffQueue",
        summary: "Get queue state for an active salon member",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "salonId", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Salon queue state" }, "404": { description: "Salon membership not found" } },
      },
    },
    "/salons/{salonId}/walk-ins": {
      post: {
        operationId: "createWalkIn",
        summary: "Create a priority walk-in entry",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "salonId", in: "path", required: true, schema: { type: "string" } },
          { name: "Idempotency-Key", in: "header", required: true, schema: { type: "string" } },
        ],
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/QueueVisitInput" } } } },
        responses: { "201": { description: "Walk-in entry" }, "403": { description: "Salon membership required" } },
      },
    },
    "/salons/{salonId}/visits": {
      get: {
        operationId: "listStaffVisits",
        summary: "List salon visits within role visibility",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "salonId", in: "path", required: true, schema: { type: "string" } },
          { name: "status", in: "query", schema: { type: "string", enum: ["WAITING", "ASSIGNED", "IN_PROGRESS", "COMPLETED", "SKIPPED"] } },
          { name: "page", in: "query", schema: { type: "integer", minimum: 1 } },
          { name: "pageSize", in: "query", schema: { type: "integer", minimum: 1, maximum: 100 } },
        ],
        responses: { "200": { description: "Paginated visits" }, "403": { description: "Salon role not authorized" } },
      },
    },
    "/salons/{salonId}/visits/{visitId}": {
      get: {
        operationId: "getStaffVisit",
        summary: "Get a tenant-scoped visit visible to the current role",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "salonId", in: "path", required: true, schema: { type: "string" } },
          { name: "visitId", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: { "200": { description: "Visit detail" }, "404": { description: "Visit not found in this salon" } },
      },
    },
    "/salons/{salonId}/visits/{visitId}/skip": {
      post: {
        operationId: "skipVisit",
        summary: "Mark an eligible waiting or assigned visit absent",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "salonId", in: "path", required: true, schema: { type: "string" } },
          { name: "visitId", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: { "200": { description: "Visit marked skipped" }, "403": { description: "Assigned barber or owner required" } },
      },
    },
    "/salons/{salonId}/visits/{visitId}/tracking-token": {
      post: {
        operationId: "rotateVisitTrackingToken",
        summary: "Rotate the public tracking credential",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "salonId", in: "path", required: true, schema: { type: "string" } },
          { name: "visitId", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: { "200": { description: "New one-time tracking token" }, "403": { description: "Owner role required" } },
      },
    },
    "/salons/{salonId}/barber/availability": {
      patch: {
        operationId: "setBarberAvailability",
        summary: "Set the authenticated barber available or offline",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "salonId", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { type: "object", required: ["availability"], properties: { availability: { type: "string", enum: ["AVAILABLE", "OFFLINE"] } }, additionalProperties: false } } },
        },
        responses: { "200": { description: "Updated barber availability" }, "403": { description: "Barber role required" } },
      },
    },
    "/salons/{salonId}/visits/{visitId}/start": {
      post: {
        operationId: "startVisit",
        summary: "Start the assigned service",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "salonId", in: "path", required: true, schema: { type: "string" } },
          { name: "visitId", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: { "200": { description: "Service started" }, "403": { description: "Assigned barber required" }, "409": { description: "Invalid visit transition" } },
      },
    },
    "/salons/{salonId}/visits/{visitId}/services": {
      post: {
        operationId: "addVisitService",
        summary: "Add an active catalog service to an assigned visit",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "salonId", in: "path", required: true, schema: { type: "string" } },
          { name: "visitId", in: "path", required: true, schema: { type: "string" } },
        ],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["serviceId"], properties: { serviceId: { type: "string" } }, additionalProperties: false } } } },
        responses: { "200": { description: "Updated visit with price snapshot" }, "403": { description: "Assigned barber required" }, "404": { description: "Service not found in salon" } },
      },
    },
    "/salons/{salonId}/visits/{visitId}/complete": {
      post: {
        operationId: "completeVisit",
        summary: "Complete service (not payment confirmation)",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "salonId", in: "path", required: true, schema: { type: "string" } },
          { name: "visitId", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: { "200": { description: "Visit completed and barber released" }, "403": { description: "Assigned barber required" }, "409": { description: "Invalid visit transition" } },
      },
    },
    "/salons/{salonId}/owner/dashboard": {
      get: {
        operationId: "getOwnerDashboard",
        summary: "Get salon-local queue and daily service metrics",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "salonId", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Owner dashboard" }, "403": { description: "Owner role required" } },
      },
    },
    "/salons/{salonId}/owner/analytics": {
      get: {
        operationId: "getOwnerAnalytics",
        summary: "Get completed service metrics for up to 90 salon-local days",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "salonId", in: "path", required: true, schema: { type: "string" } },
          { name: "from", in: "query", required: true, schema: { type: "string", format: "date" } },
          { name: "to", in: "query", required: true, schema: { type: "string", format: "date" } },
        ],
        responses: { "200": { description: "Analytics; service value does not imply payment" }, "400": { description: "Invalid or too-large date range" }, "403": { description: "Owner role required" } },
      },
    },
    "/salons/{salonId}/services": {
      get: {
        operationId: "listSalonServices",
        summary: "List salon services for an owner",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "salonId", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Paginated salon service catalog" }, "403": { description: "Owner role required" } },
      },
      post: {
        operationId: "createSalonService",
        summary: "Create a salon service",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "salonId", in: "path", required: true, schema: { type: "string" } }],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["name", "price", "estimatedDuration", "category"] } } } },
        responses: { "201": { description: "Service created" }, "409": { description: "Duplicate service name" } },
      },
    },
    "/salons/{salonId}/services/{serviceId}": {
      get: {
        operationId: "getSalonService",
        summary: "Get a service within the authenticated salon",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "salonId", in: "path", required: true, schema: { type: "string" } },
          { name: "serviceId", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: { "200": { description: "Salon service" }, "404": { description: "Service not found in salon" } },
      },
      patch: {
        operationId: "updateSalonService",
        summary: "Update service details and active status",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "salonId", in: "path", required: true, schema: { type: "string" } },
          { name: "serviceId", in: "path", required: true, schema: { type: "string" } },
        ],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object" } } } },
        responses: { "200": { description: "Service updated" }, "404": { description: "Service not found in salon" } },
      },
    },
    "/salons/{salonId}/customers": {
      get: {
        operationId: "listSalonCustomers",
        summary: "Search salon-local customer profiles",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "salonId", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Paginated customers" }, "403": { description: "Owner role required" } },
      },
    },
    "/salons/{salonId}/customers/{customerId}": {
      get: {
        operationId: "getSalonCustomer",
        summary: "Get a customer profile within the salon",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "salonId", in: "path", required: true, schema: { type: "string" } },
          { name: "customerId", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: { "200": { description: "Customer profile" }, "404": { description: "Customer not found in salon" } },
      },
    },
    "/salons/{salonId}/customers/{customerId}/visits": {
      get: {
        operationId: "getSalonCustomerVisits",
        summary: "Get paginated salon-local visit history",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "salonId", in: "path", required: true, schema: { type: "string" } },
          { name: "customerId", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: { "200": { description: "Customer visit history" }, "404": { description: "Customer not found in salon" } },
      },
    },
  },
} as const;
