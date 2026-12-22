import type { DatabaseSync } from "node:sqlite";
import { getSqlite } from "./index";
import { runMigrations } from "./migrate";
import type { AppointmentStatus } from "./schema";

export const DEMO_BUSINESS_ID = "biz-barberia-nova";
export const DEMO_BUSINESS_SLUG = "barberia-nova";

function datePlusDays(base: Date, days: number): string {
  const copy = new Date(
    Date.UTC(
      base.getUTCFullYear(),
      base.getUTCMonth(),
      base.getUTCDate() + days,
    ),
  );
  return copy.toISOString().slice(0, 10);
}

function slotIso(dateStr: string, hour: number, minute = 0): string {
  const hh = String(hour).padStart(2, "0");
  const mm = String(minute).padStart(2, "0");
  return `${dateStr}T${hh}:${mm}:00.000Z`;
}

function addMinutesIso(startIso: string, durationMin: number): string {
  return new Date(Date.parse(startIso) + durationMin * 60_000).toISOString();
}

export interface SeedResult {
  businessSlug: string;
  seeded: boolean;
  appointmentsCount: number;
}

export function seedDatabase(
  sqlite: DatabaseSync = getSqlite(),
  referenceDate: Date = new Date(),
): SeedResult {
  runMigrations(sqlite);

  const existing = sqlite
    .prepare("SELECT COUNT(*) AS count FROM businesses WHERE slug = ?")
    .get(DEMO_BUSINESS_SLUG);

  if (Number(existing?.count ?? 0) > 0) {
    const apptRow = sqlite
      .prepare(
        "SELECT COUNT(*) AS count FROM appointments WHERE business_id = ?",
      )
      .get(DEMO_BUSINESS_ID);
    return {
      businessSlug: DEMO_BUSINESS_SLUG,
      seeded: false,
      appointmentsCount: Number(apptRow?.count ?? 0),
    };
  }

  const nowIso = referenceDate.toISOString();

  sqlite.exec("BEGIN IMMEDIATE TRANSACTION");
  try {
    sqlite
      .prepare(
        `INSERT OR IGNORE INTO businesses (id, slug, name, timezone, whatsapp_number, accent_color, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        DEMO_BUSINESS_ID,
        DEMO_BUSINESS_SLUG,
        "Barbería Nova Studio",
        "America/Mexico_City",
        "+525512345678",
        "#6366f1",
        nowIso,
      );

    const seedServices = [
      ["svc-corte-clasico", "Corte Clásico de Precisión", 30, 2500, 500],
      ["svc-barba-ritual", "Barba Ritual & Toalla Caliente", 30, 2000, 500],
      ["svc-combo-vip", "Combo Nova VIP (Corte + Barba)", 60, 4200, 1000],
      ["svc-fade-diseno", "Skin Fade & Diseño", 45, 3200, 800],
      ["svc-capilar-spa", "Tratamiento Capilar Detox", 30, 2800, 500],
    ] as const;

    const insertService = sqlite.prepare(
      `INSERT OR IGNORE INTO services (id, business_id, name, duration_min, price_cents, deposit_cents, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 1)`,
    );
    for (const [
      id,
      name,
      durationMin,
      priceCents,
      depositCents,
    ] of seedServices) {
      insertService.run(
        id,
        DEMO_BUSINESS_ID,
        name,
        durationMin,
        priceCents,
        depositCents,
      );
    }

    const seedStaff = [
      ["staff-mateo", "Mateo Ríos", "Master Barber", 9, 19, "#6366f1"],
      ["staff-sofia", "Sofía Vega", "Fade & Styling Lead", 9, 19, "#10b981"],
      [
        "staff-diego",
        "Diego Navarro",
        "Beard Ritual Artisan",
        10,
        19,
        "#f59e0b",
      ],
    ] as const;

    const insertStaff = sqlite.prepare(
      `INSERT OR IGNORE INTO staff_members (id, business_id, name, role_title, work_start_hour, work_end_hour, color)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const [id, name, roleTitle, startH, endH, color] of seedStaff) {
      insertStaff.run(
        id,
        DEMO_BUSINESS_ID,
        name,
        roleTitle,
        startH,
        endH,
        color,
      );
    }

    const d0 = datePlusDays(referenceDate, 0);
    const d1 = datePlusDays(referenceDate, 1);
    const d2 = datePlusDays(referenceDate, 2);
    const d3 = datePlusDays(referenceDate, 3);

    const durationByService: Record<string, number> = {
      "svc-corte-clasico": 30,
      "svc-barba-ritual": 30,
      "svc-combo-vip": 60,
      "svc-fade-diseno": 45,
      "svc-capilar-spa": 30,
    };

    const seedAppointments: ReadonlyArray<{
      id: string;
      serviceId: string;
      staffId: string;
      customerName: string;
      customerPhone: string;
      date: string;
      hour: number;
      minute: number;
      status: AppointmentStatus;
      depositPaidCents: number;
      reminderSent: boolean;
      notes: string | null;
    }> = [
      // Today (day 0) - 6 appointments
      {
        id: "appt-seed-01",
        serviceId: "svc-combo-vip",
        staffId: "staff-mateo",
        customerName: "Carlos Mendoza",
        customerPhone: "+525511002201",
        date: d0,
        hour: 9,
        minute: 0,
        status: "completed",
        depositPaidCents: 1000,
        reminderSent: true,
        notes: "Fade medio con tijera arriba",
      },
      {
        id: "appt-seed-02",
        serviceId: "svc-fade-diseno",
        staffId: "staff-sofia",
        customerName: "Alejandro Cruz",
        customerPhone: "+525511002202",
        date: d0,
        hour: 10,
        minute: 0,
        status: "completed",
        depositPaidCents: 800,
        reminderSent: true,
        notes: null,
      },
      {
        id: "appt-seed-03",
        serviceId: "svc-barba-ritual",
        staffId: "staff-diego",
        customerName: "Fernando Ortiz",
        customerPhone: "+525511002203",
        date: d0,
        hour: 11,
        minute: 0,
        status: "no_show",
        depositPaidCents: 0,
        reminderSent: false,
        notes: "No confirmó recordatorio",
      },
      {
        id: "appt-seed-04",
        serviceId: "svc-corte-clasico",
        staffId: "staff-mateo",
        customerName: "Javier Herrera",
        customerPhone: "+525511002204",
        date: d0,
        hour: 12,
        minute: 0,
        status: "confirmed",
        depositPaidCents: 500,
        reminderSent: true,
        notes: "Cliente frecuente",
      },
      {
        id: "appt-seed-05",
        serviceId: "svc-combo-vip",
        staffId: "staff-sofia",
        customerName: "Ricardo Salinas",
        customerPhone: "+525511002205",
        date: d0,
        hour: 14,
        minute: 0,
        status: "confirmed",
        depositPaidCents: 1000,
        reminderSent: true,
        notes: "Evento por la noche",
      },
      {
        id: "appt-seed-06",
        serviceId: "svc-capilar-spa",
        staffId: "staff-diego",
        customerName: "Miguel Ángel Ruiz",
        customerPhone: "+525511002206",
        date: d0,
        hour: 16,
        minute: 0,
        status: "pending",
        depositPaidCents: 0,
        reminderSent: false,
        notes: "Enviar recordatorio WhatsApp",
      },
      // Tomorrow (day +1) - 4 appointments
      {
        id: "appt-seed-07",
        serviceId: "svc-combo-vip",
        staffId: "staff-mateo",
        customerName: "Sebastián Paredes",
        customerPhone: "+525511002207",
        date: d1,
        hour: 10,
        minute: 0,
        status: "confirmed",
        depositPaidCents: 1000,
        reminderSent: true,
        notes: null,
      },
      {
        id: "appt-seed-08",
        serviceId: "svc-fade-diseno",
        staffId: "staff-sofia",
        customerName: "Emilio Vargas",
        customerPhone: "+525511002208",
        date: d1,
        hour: 11,
        minute: 30,
        status: "pending",
        depositPaidCents: 0,
        reminderSent: false,
        notes: "Primera visita",
      },
      {
        id: "appt-seed-09",
        serviceId: "svc-barba-ritual",
        staffId: "staff-diego",
        customerName: "Andrés Fuentes",
        customerPhone: "+525511002209",
        date: d1,
        hour: 13,
        minute: 0,
        status: "confirmed",
        depositPaidCents: 500,
        reminderSent: true,
        notes: "Aceite de sándalo",
      },
      {
        id: "appt-seed-10",
        serviceId: "svc-corte-clasico",
        staffId: "staff-mateo",
        customerName: "Daniel Morales",
        customerPhone: "+525511002210",
        date: d1,
        hour: 15,
        minute: 30,
        status: "confirmed",
        depositPaidCents: 500,
        reminderSent: true,
        notes: null,
      },
      // Day +2 - 2 appointments
      {
        id: "appt-seed-11",
        serviceId: "svc-combo-vip",
        staffId: "staff-sofia",
        customerName: "Héctor Jiménez",
        customerPhone: "+525511002211",
        date: d2,
        hour: 10,
        minute: 0,
        status: "confirmed",
        depositPaidCents: 1000,
        reminderSent: true,
        notes: null,
      },
      {
        id: "appt-seed-12",
        serviceId: "svc-corte-clasico",
        staffId: "staff-diego",
        customerName: "Pablo Castillo",
        customerPhone: "+525511002212",
        date: d2,
        hour: 14,
        minute: 0,
        status: "pending",
        depositPaidCents: 0,
        reminderSent: false,
        notes: null,
      },
      // Day +3 - 2 appointments
      {
        id: "appt-seed-13",
        serviceId: "svc-fade-diseno",
        staffId: "staff-mateo",
        customerName: "Luis Fernando Soto",
        customerPhone: "+525511002213",
        date: d3,
        hour: 11,
        minute: 0,
        status: "confirmed",
        depositPaidCents: 800,
        reminderSent: true,
        notes: null,
      },
      {
        id: "appt-seed-14",
        serviceId: "svc-capilar-spa",
        staffId: "staff-sofia",
        customerName: "Tomás Aguilar",
        customerPhone: "+525511002214",
        date: d3,
        hour: 16,
        minute: 30,
        status: "pending",
        depositPaidCents: 0,
        reminderSent: false,
        notes: "Requiere confirmación previa",
      },
    ];

    const insertAppointment = sqlite.prepare(
      `INSERT OR IGNORE INTO appointments (
        id, business_id, service_id, staff_id, customer_name, customer_phone,
        start_iso, end_iso, status, deposit_paid_cents, reminder_sent_at, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    for (const appt of seedAppointments) {
      const startIso = slotIso(appt.date, appt.hour, appt.minute);
      const duration = durationByService[appt.serviceId] ?? 30;
      const endIso = addMinutesIso(startIso, duration);
      insertAppointment.run(
        appt.id,
        DEMO_BUSINESS_ID,
        appt.serviceId,
        appt.staffId,
        appt.customerName,
        appt.customerPhone,
        startIso,
        endIso,
        appt.status,
        appt.depositPaidCents,
        appt.reminderSent ? nowIso : null,
        appt.notes,
        nowIso,
      );
    }

    sqlite.exec("COMMIT");
    return {
      businessSlug: DEMO_BUSINESS_SLUG,
      seeded: true,
      appointmentsCount: seedAppointments.length,
    };
  } catch (error) {
    sqlite.exec("ROLLBACK");
    throw error;
  }
}

const isCli =
  typeof process !== "undefined" &&
  process.argv[1] !== undefined &&
  process.argv[1].endsWith("seed.ts");

if (isCli) {
  const result = seedDatabase();
  console.info(
    `[TurnoPulse] Seed ${result.seeded ? "inserted" : "already present"} (${result.appointmentsCount} appointments for ${result.businessSlug}).`,
  );
}
