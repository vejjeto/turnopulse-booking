import { POST as postAppointments } from "@/app/api/appointments/route";
import {
  BookingValidationError,
  InvalidTransitionError,
  SlotConflictError,
  createAppointmentAtomic,
  updateAppointmentAtomic,
} from "@/core/booking";
import { bookingRateLimiter } from "@/core/rate-limit";
import { closeDb, getSqlite, resolveSqliteLocation } from "@/db";
import { DEMO_BUSINESS_SLUG, seedDatabase } from "@/db/seed";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

describe("atomic booking engine & SQLite concurrency invariants", () => {
  beforeEach(() => {
    process.env.DATABASE_URL = ":memory:";
    closeDb();
    bookingRateLimiter.clear();
    seedDatabase(getSqlite(), new Date("2026-06-01T08:00:00.000Z"));
  });

  afterEach(() => {
    closeDb();
  });

  it("fails fast if a PostgreSQL URL is supplied", () => {
    expect(() =>
      resolveSqliteLocation("postgres://user:pass@localhost:5432/db"),
    ).toThrow(/PostgreSQL URLs are not supported/i);
    expect(() =>
      resolveSqliteLocation("postgresql://user:pass@localhost:5432/db"),
    ).toThrow(/PostgreSQL URLs are not supported/i);
  });

  it("seeds idempotently with 14 appointments and zero duplication on repeat", () => {
    const sqlite = getSqlite();
    const firstCount = Number(
      sqlite.prepare("SELECT COUNT(*) AS count FROM appointments").get()?.count,
    );
    expect(firstCount).toBe(14);

    const secondRun = seedDatabase(
      sqlite,
      new Date("2026-06-01T08:00:00.000Z"),
    );
    expect(secondRun.seeded).toBe(false);
    expect(secondRun.appointmentsCount).toBe(14);
  });

  it("prevents exact double-booking with 409 RFC 7807 Problem Details", async () => {
    const startIso = "2026-06-15T10:00:00.000Z";
    const payload = {
      businessSlug: DEMO_BUSINESS_SLUG,
      serviceId: "svc-corte-clasico",
      staffId: "staff-mateo",
      customerName: "Cliente Uno",
      customerPhone: "+525512340001",
      startIso,
      depositPaidCents: 500,
    };

    const req1 = new Request("http://localhost:3011/api/appointments", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "1.2.3.4",
      },
      body: JSON.stringify(payload),
    });
    const res1 = await postAppointments(req1);
    expect(res1.status).toBe(201);
    const body1 = await res1.json();
    expect(body1.appointment.status).toBe("confirmed");
    expect(body1.appointment.endIso).toBe("2026-06-15T10:30:00.000Z");

    const req2 = new Request("http://localhost:3011/api/appointments", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "1.2.3.5",
      },
      body: JSON.stringify({ ...payload, customerName: "Cliente Dos" }),
    });
    const res2 = await postAppointments(req2);
    expect(res2.status).toBe(409);
    expect(res2.headers.get("content-type")).toContain(
      "application/problem+json",
    );
    const body2 = await res2.json();
    expect(body2.code).toBe("SLOT_CONFLICT");
    expect(body2.status).toBe(409);
    expect(res2.headers.get("x-request-id")).toBeTruthy();
  });

  it("blocks partially overlapping intervals for the same staff member", () => {
    createAppointmentAtomic({
      businessSlug: DEMO_BUSINESS_SLUG,
      serviceId: "svc-combo-vip", // 60 min: 13:00 - 14:00
      staffId: "staff-sofia",
      customerName: "Reserva Larga",
      customerPhone: "+525599990001",
      startIso: "2026-06-16T13:00:00.000Z",
    });

    expect(() =>
      createAppointmentAtomic({
        businessSlug: DEMO_BUSINESS_SLUG,
        serviceId: "svc-corte-clasico", // 30 min: 13:30 - 14:00 overlaps!
        staffId: "staff-sofia",
        customerName: "Intento Solapado",
        customerPhone: "+525599990002",
        startIso: "2026-06-16T13:30:00.000Z",
      }),
    ).toThrow(SlotConflictError);
  });

  it("allows re-booking the exact same slot once the prior appointment is cancelled", () => {
    const startIso = "2026-06-17T11:00:00.000Z";
    const first = createAppointmentAtomic({
      businessSlug: DEMO_BUSINESS_SLUG,
      serviceId: "svc-corte-clasico",
      staffId: "staff-diego",
      customerName: "Original Client",
      customerPhone: "+525588880001",
      startIso,
    });

    const cancelled = updateAppointmentAtomic(first.id, {
      status: "cancelled",
    });
    expect(cancelled.status).toBe("cancelled");

    const rebooked = createAppointmentAtomic({
      businessSlug: DEMO_BUSINESS_SLUG,
      serviceId: "svc-corte-clasico",
      staffId: "staff-diego",
      customerName: "Replacement Client",
      customerPhone: "+525588880002",
      startIso,
    });
    expect(rebooked.id).not.toBe(first.id);
    expect(rebooked.customerName).toBe("Replacement Client");
  });

  it("rejects invalid state transitions from terminal states and out-of-hours bookings", () => {
    const appt = createAppointmentAtomic({
      businessSlug: DEMO_BUSINESS_SLUG,
      serviceId: "svc-barba-ritual",
      staffId: "staff-mateo",
      customerName: "Terminal Test",
      customerPhone: "+525577770001",
      startIso: "2026-06-18T10:00:00.000Z",
    });

    updateAppointmentAtomic(appt.id, { status: "completed" });
    expect(() =>
      updateAppointmentAtomic(appt.id, { status: "cancelled" }),
    ).toThrow(InvalidTransitionError);

    expect(() =>
      createAppointmentAtomic({
        businessSlug: DEMO_BUSINESS_SLUG,
        serviceId: "svc-combo-vip", // 60m starting at 18:30 exceeds 19:00
        staffId: "staff-mateo",
        customerName: "Late Client",
        customerPhone: "+525577770002",
        startIso: "2026-06-18T18:30:00.000Z",
      }),
    ).toThrow(BookingValidationError);
  });
});
