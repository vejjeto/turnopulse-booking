import { escapeIcsText, generateAppointmentIcs } from "@/core/ics";
import { InMemoryRateLimiter } from "@/core/rate-limit";
import {
  computeAvailableSlots,
  computeDaySlots,
  parseIsoDateOnly,
} from "@/core/slots";
import { buildWhatsAppReminderUrl, sanitizePhoneForWa } from "@/core/whatsapp";
import { describe, expect, it } from "vitest";

describe("slots computation & date parsing", () => {
  it("validates strict YYYY-MM-DD calendar dates", () => {
    expect(parseIsoDateOnly("2026-05-15")).toEqual({
      year: 2026,
      month: 5,
      day: 15,
    });
    expect(parseIsoDateOnly("2028-02-29")).toEqual({
      year: 2028,
      month: 2,
      day: 29,
    });
    expect(parseIsoDateOnly("2026-02-30")).toBeNull();
    expect(parseIsoDateOnly("2026/05/15")).toBeNull();
    expect(parseIsoDateOnly("invalid")).toBeNull();
  });

  it("filters overlapping busy intervals while allowing adjacent slots", () => {
    const available = computeAvailableSlots({
      date: "2026-06-10",
      workStartHour: 9,
      workEndHour: 12,
      durationMin: 30,
      busyIntervals: [
        {
          startIso: "2026-06-10T10:00:00.000Z",
          endIso: "2026-06-10T10:45:00.000Z",
        },
      ],
    });

    const labels = available.map((s) => s.label);
    expect(labels).toEqual(["09:00", "09:30", "11:00", "11:30"]);
    expect(labels).not.toContain("10:00");
    expect(labels).not.toContain("10:30");
  });

  it("enforces working-hours end boundary for 60-minute services", () => {
    const slots = computeDaySlots({
      date: "2026-06-10",
      workStartHour: 17,
      workEndHour: 19,
      durationMin: 60,
      busyIntervals: [],
    });

    expect(slots.map((s) => s.label)).toEqual(["17:00", "17:30", "18:00"]);
    expect(slots.at(-1)?.endIso).toBe("2026-06-10T19:00:00.000Z");
  });
});

describe("RFC 5545 ICS calendar generation", () => {
  it("escapes special characters and emits valid VCALENDAR with CRLF", () => {
    expect(escapeIcsText("Corte, Barba; VIP\nNota\\Extra")).toBe(
      "Corte\\, Barba\\; VIP\\nNota\\\\Extra",
    );

    const ics = generateAppointmentIcs({
      id: "appt-123",
      businessName: "Barbería Nova, Studio",
      serviceName: "Combo VIP; Corte + Barba",
      staffName: "Mateo Ríos",
      customerName: "Carlos Mendoza",
      startIso: "2026-06-10T14:00:00.000Z",
      endIso: "2026-06-10T15:00:00.000Z",
      status: "confirmed",
      notes: "Tijera arriba,\nsin navaja",
    });

    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("VERSION:2.0\r\n");
    expect(ics).toContain("UID:appt-123@turnopulse.app\r\n");
    expect(ics).toContain("DTSTART:20260610T140000Z\r\n");
    expect(ics).toContain("DTEND:20260610T150000Z\r\n");
    expect(ics).toContain("STATUS:CONFIRMED\r\n");
    expect(ics).toContain("Barbería Nova\\, Studio");
    expect(ics).toContain("Combo VIP\\; Corte + Barba");
  });
});

describe("WhatsApp reminder URLs & in-memory rate limiter", () => {
  it("builds personalized wa.me URL with sanitized phone and deposit state", () => {
    expect(sanitizePhoneForWa("+52 (55) 1234-5678")).toBe("525512345678");

    const pendingUrl = buildWhatsAppReminderUrl({
      phone: "+52 55 1100-2201",
      businessName: "Barbería Nova Studio",
      customerName: "Carlos",
      serviceName: "Combo VIP",
      staffName: "Mateo",
      startIso: "2026-06-10T14:00:00.000Z",
      depositCents: 1000,
      depositPaidCents: 0,
      locale: "es",
    });

    expect(pendingUrl.startsWith("https://wa.me/525511002201?text=")).toBe(
      true,
    );
    const decoded = decodeURIComponent(pendingUrl.split("text=")[1] ?? "");
    expect(decoded).toContain("Carlos");
    expect(decoded).toContain("2026-06-10");
    expect(decoded).toContain("14:00");
    expect(decoded).toContain("$10.00");

    const confirmedEnUrl = buildWhatsAppReminderUrl({
      phone: "+1-555-010-9999",
      businessName: "Nova Studio",
      customerName: "Alex",
      serviceName: "Classic Cut",
      staffName: "Sofia",
      startIso: "2026-06-10T15:00:00.000Z",
      depositCents: 500,
      depositPaidCents: 500,
      locale: "en",
    });
    const decodedEn = decodeURIComponent(
      confirmedEnUrl.split("text=")[1] ?? "",
    );
    expect(decodedEn).toContain("Deposit confirmed ($5.00)");
  });

  it("enforces IP rate limit and resets after window elapses", () => {
    const limiter = new InMemoryRateLimiter(2, 10_000);
    const t0 = 1_000_000;

    expect(limiter.consume("10.0.0.1", t0).allowed).toBe(true);
    expect(limiter.consume("10.0.0.1", t0 + 100).allowed).toBe(true);

    const blocked = limiter.consume("10.0.0.1", t0 + 200);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThanOrEqual(9);

    expect(limiter.consume("10.0.0.2", t0 + 200).allowed).toBe(true);
    expect(limiter.consume("10.0.0.1", t0 + 10_001).allowed).toBe(true);
  });
});
