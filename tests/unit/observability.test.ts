import { GET as getAnalytics } from "@/app/api/analytics/route";
import { GET as getAppointmentIcs } from "@/app/api/appointments/[id]/ics/route";
import { GET as getHealth } from "@/app/api/health/route";
import { GET as getMetrics } from "@/app/api/metrics/route";
import { GET as getOpenApi } from "@/app/api/openapi.json/route";
import { GET as getReady } from "@/app/api/ready/route";
import { closeDb, getSqlite } from "@/db";
import { seedDatabase } from "@/db/seed";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

describe("observability, ICS download & analytics endpoints", () => {
  beforeEach(() => {
    process.env.DATABASE_URL = ":memory:";
    closeDb();
    seedDatabase(getSqlite());
  });

  afterEach(() => {
    closeDb();
  });

  it("serves /api/health and /api/ready with x-request-id", async () => {
    const healthRes = await getHealth(
      new Request("http://localhost:3011/api/health", {
        headers: { "x-request-id": "req-health-1" },
      }),
    );
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get("x-request-id")).toBe("req-health-1");
    const healthBody = await healthRes.json();
    expect(healthBody.status).toBe("ok");
    expect(healthBody.service).toBe("turnopulse-booking");

    const readyRes = await getReady(
      new Request("http://localhost:3011/api/ready"),
    );
    expect(readyRes.status).toBe(200);
    const readyBody = await readyRes.json();
    expect(readyBody.status).toBe("ready");
    expect(readyBody.database).toBe("sqlite");
  });

  it("exposes Prometheus metrics with required turnopulse gauges", async () => {
    const res = await getMetrics(
      new Request("http://localhost:3011/api/metrics"),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/plain");
    const body = await res.text();
    expect(body).toContain("turnopulse_db_ready 1");
    expect(body).toContain("turnopulse_appointments_total 14");
    expect(body).toMatch(/turnopulse_confirmed_total \d+/);
    expect(body).toContain("turnopulse_noshow_total 1");
  });

  it("publishes OpenAPI 3.1.0 document and serves .ics downloads", async () => {
    const openApiRes = await getOpenApi(
      new Request("http://localhost:3011/api/openapi.json"),
    );
    expect(openApiRes.status).toBe(200);
    const spec = await openApiRes.json();
    expect(spec.openapi).toBe("3.1.0");
    expect(spec.paths["/api/appointments"]).toBeDefined();

    const icsRes = await getAppointmentIcs(
      new Request("http://localhost:3011/api/appointments/appt-seed-01/ics"),
      { params: Promise.resolve({ id: "appt-seed-01" }) },
    );
    expect(icsRes.status).toBe(200);
    expect(icsRes.headers.get("content-type")).toBe(
      "text/calendar; charset=utf-8",
    );
    const icsText = await icsRes.text();
    expect(icsText).toContain("BEGIN:VCALENDAR");
    expect(icsText).toContain("UID:appt-seed-01@turnopulse.app");

    const missingIcs = await getAppointmentIcs(
      new Request("http://localhost:3011/api/appointments/nonexistent/ics"),
      { params: Promise.resolve({ id: "nonexistent" }) },
    );
    expect(missingIcs.status).toBe(404);
    expect(missingIcs.headers.get("content-type")).toContain(
      "application/problem+json",
    );
  });

  it("computes analytics summary with integer cents and 4-day series", async () => {
    const res = await getAnalytics(
      new Request("http://localhost:3011/api/analytics?slug=barberia-nova"),
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.totalAppointments).toBe(14);
    expect(data.noShowCount).toBe(1);
    expect(data.depositsCollectedCents).toBeGreaterThan(0);
    expect(data.projectedRevenueCents).toBeGreaterThan(0);
    expect(data.dailySeries).toHaveLength(4);
  });
});
