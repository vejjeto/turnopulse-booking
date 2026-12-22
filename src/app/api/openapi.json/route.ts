import { getRequestId } from "@/lib/logger";
import { jsonResponse } from "@/lib/problem-details";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  const spec = {
    openapi: "3.1.0",
    info: {
      title: "TurnoPulse Booking API",
      version: "2.0.0",
      description:
        "Multi-Staff Appointment Booking & Anti-No-Show WhatsApp Reminder SaaS API with atomic slot locking and RFC 7807 error responses.",
    },
    servers: [{ url: "/" }],
    paths: {
      "/api/health": {
        get: {
          summary: "Liveness probe",
          responses: { "200": { description: "Service is alive" } },
        },
      },
      "/api/ready": {
        get: {
          summary: "Readiness probe (SQLite WAL check)",
          responses: {
            "200": { description: "Database ready" },
            "503": { description: "Database unavailable" },
          },
        },
      },
      "/api/metrics": {
        get: {
          summary: "Prometheus metrics exposition",
          responses: {
            "200": { description: "Prometheus text/plain gauges" },
          },
        },
      },
      "/api/business/{slug}": {
        get: {
          summary: "Get business profile, active services, and staff members",
          parameters: [
            {
              name: "slug",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
          responses: {
            "200": { description: "Business catalog payload" },
            "404": { description: "Business not found (RFC 7807)" },
          },
        },
      },
      "/api/slots": {
        get: {
          summary:
            "Compute available time slots for a staff member and service",
          parameters: [
            {
              name: "slug",
              in: "query",
              required: true,
              schema: { type: "string" },
            },
            {
              name: "staffId",
              in: "query",
              required: true,
              schema: { type: "string" },
            },
            {
              name: "serviceId",
              in: "query",
              required: true,
              schema: { type: "string" },
            },
            {
              name: "date",
              in: "query",
              required: true,
              schema: { type: "string", format: "date" },
            },
          ],
          responses: {
            "200": { description: "Computed day slots" },
            "400": { description: "Validation error (RFC 7807)" },
          },
        },
      },
      "/api/appointments": {
        get: {
          summary: "List appointments with optional filters",
          parameters: [
            { name: "slug", in: "query", schema: { type: "string" } },
            { name: "staffId", in: "query", schema: { type: "string" } },
            { name: "status", in: "query", schema: { type: "string" } },
            { name: "date", in: "query", schema: { type: "string" } },
          ],
          responses: { "200": { description: "Appointment list" } },
        },
        post: {
          summary: "Create an appointment atomically (zero double-booking)",
          responses: {
            "201": {
              description: "Created appointment + WhatsApp & ICS links",
            },
            "409": { description: "Slot conflict (RFC 7807)" },
            "429": { description: "Rate limit exceeded (RFC 7807)" },
          },
        },
      },
      "/api/appointments/{id}": {
        patch: {
          summary:
            "Transition appointment status, record deposit, or mark reminder sent",
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
          responses: {
            "200": { description: "Updated appointment" },
            "404": { description: "Appointment not found" },
            "409": { description: "Invalid status transition" },
          },
        },
      },
      "/api/appointments/{id}/ics": {
        get: {
          summary: "Download RFC 5545 .ics calendar file for an appointment",
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
          responses: {
            "200": { description: "text/calendar RFC 5545 payload" },
            "404": { description: "Appointment not found" },
          },
        },
      },
      "/api/analytics": {
        get: {
          summary:
            "Occupancy %, projected revenue cents, deposits, no-show rate, daily series",
          parameters: [
            { name: "slug", in: "query", schema: { type: "string" } },
          ],
          responses: { "200": { description: "Analytics summary" } },
        },
      },
    },
    components: {
      schemas: {
        ProblemDetails: {
          type: "object",
          properties: {
            type: { type: "string" },
            title: { type: "string" },
            status: { type: "integer" },
            detail: { type: "string" },
            code: { type: "string" },
            requestId: { type: "string" },
          },
        },
      },
    },
  };

  return jsonResponse(spec, { requestId });
}
