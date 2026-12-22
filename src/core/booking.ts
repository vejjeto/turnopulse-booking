import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { getSqlite } from "@/db";
import { ensureDatabaseReady } from "@/db/ensure-ready";
import type { AppointmentStatus } from "@/db/schema";

export class DomainError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class SlotConflictError extends DomainError {
  constructor(detail = "The selected staff time slot is already booked.") {
    super(detail, 409, "SLOT_CONFLICT");
  }
}

export class EntityNotFoundError extends DomainError {
  constructor(detail: string) {
    super(detail, 404, "NOT_FOUND");
  }
}

export class InvalidTransitionError extends DomainError {
  constructor(from: AppointmentStatus, to: AppointmentStatus) {
    super(
      `Cannot transition appointment from '${from}' to '${to}'.`,
      409,
      "INVALID_STATUS_TRANSITION",
    );
  }
}

export class BookingValidationError extends DomainError {
  constructor(detail: string) {
    super(detail, 422, "VALIDATION_ERROR");
  }
}

export const ALLOWED_TRANSITIONS: Record<
  AppointmentStatus,
  readonly AppointmentStatus[]
> = {
  pending: ["confirmed", "completed", "no_show", "cancelled"],
  confirmed: ["completed", "no_show", "cancelled"],
  completed: [],
  no_show: [],
  cancelled: [],
};

export interface AppointmentDetail {
  id: string;
  businessId: string;
  businessName: string;
  businessSlug: string;
  serviceId: string;
  serviceName: string;
  serviceDurationMin: number;
  servicePriceCents: number;
  serviceDepositCents: number;
  staffId: string;
  staffName: string;
  staffRoleTitle: string;
  staffColor: string;
  customerName: string;
  customerPhone: string;
  startIso: string;
  endIso: string;
  status: AppointmentStatus;
  depositPaidCents: number;
  reminderSentAt: string | null;
  notes: string | null;
  createdAt: string;
}

export interface CreateAppointmentInput {
  businessSlug: string;
  serviceId: string;
  staffId: string;
  customerName: string;
  customerPhone: string;
  startIso: string;
  notes?: string | null;
  depositPaidCents?: number;
}

export interface UpdateAppointmentInput {
  status?: AppointmentStatus;
  depositPaidCents?: number;
  markReminderSent?: boolean;
  notes?: string | null;
}

const APPOINTMENT_SELECT_SQL = `
SELECT
  a.id,
  a.business_id AS businessId,
  b.name AS businessName,
  b.slug AS businessSlug,
  a.service_id AS serviceId,
  s.name AS serviceName,
  s.duration_min AS serviceDurationMin,
  s.price_cents AS servicePriceCents,
  s.deposit_cents AS serviceDepositCents,
  a.staff_id AS staffId,
  st.name AS staffName,
  st.role_title AS staffRoleTitle,
  st.color AS staffColor,
  a.customer_name AS customerName,
  a.customer_phone AS customerPhone,
  a.start_iso AS startIso,
  a.end_iso AS endIso,
  a.status,
  a.deposit_paid_cents AS depositPaidCents,
  a.reminder_sent_at AS reminderSentAt,
  a.notes,
  a.created_at AS createdAt
FROM appointments a
JOIN businesses b ON b.id = a.business_id
JOIN services s ON s.id = a.service_id
JOIN staff_members st ON st.id = a.staff_id
`;

function mapAppointmentRow(row: Record<string, unknown>): AppointmentDetail {
  return {
    id: String(row.id),
    businessId: String(row.businessId),
    businessName: String(row.businessName),
    businessSlug: String(row.businessSlug),
    serviceId: String(row.serviceId),
    serviceName: String(row.serviceName),
    serviceDurationMin: Number(row.serviceDurationMin),
    servicePriceCents: Number(row.servicePriceCents),
    serviceDepositCents: Number(row.serviceDepositCents),
    staffId: String(row.staffId),
    staffName: String(row.staffName),
    staffRoleTitle: String(row.staffRoleTitle),
    staffColor: String(row.staffColor),
    customerName: String(row.customerName),
    customerPhone: String(row.customerPhone),
    startIso: String(row.startIso),
    endIso: String(row.endIso),
    status: String(row.status) as AppointmentStatus,
    depositPaidCents: Number(row.depositPaidCents),
    reminderSentAt:
      row.reminderSentAt === null ? null : String(row.reminderSentAt),
    notes: row.notes === null ? null : String(row.notes),
    createdAt: String(row.createdAt),
  };
}

export function getAppointmentById(
  id: string,
  sqlite: DatabaseSync = getSqlite(),
): AppointmentDetail | null {
  ensureDatabaseReady(sqlite);
  const row = sqlite
    .prepare(`${APPOINTMENT_SELECT_SQL} WHERE a.id = ?`)
    .get(id);
  return row ? mapAppointmentRow(row) : null;
}

export function listAppointments(
  filters: {
    businessSlug?: string;
    staffId?: string;
    status?: AppointmentStatus;
    date?: string;
  },
  sqlite: DatabaseSync = getSqlite(),
): AppointmentDetail[] {
  ensureDatabaseReady(sqlite);
  const clauses: string[] = [];
  const params: string[] = [];

  if (filters.businessSlug) {
    clauses.push("b.slug = ?");
    params.push(filters.businessSlug);
  }
  if (filters.staffId) {
    clauses.push("a.staff_id = ?");
    params.push(filters.staffId);
  }
  if (filters.status) {
    clauses.push("a.status = ?");
    params.push(filters.status);
  }
  if (filters.date) {
    clauses.push("a.start_iso >= ? AND a.start_iso < ?");
    params.push(`${filters.date}T00:00:00.000Z`);
    const nextDay = new Date(`${filters.date}T00:00:00.000Z`);
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    params.push(nextDay.toISOString());
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const rows = sqlite
    .prepare(`${APPOINTMENT_SELECT_SQL} ${where} ORDER BY a.start_iso ASC`)
    .all(...params);
  return rows.map(mapAppointmentRow);
}

export function createAppointmentAtomic(
  input: CreateAppointmentInput,
  sqlite: DatabaseSync = getSqlite(),
): AppointmentDetail {
  ensureDatabaseReady(sqlite);

  const startMs = Date.parse(input.startIso);
  if (!Number.isFinite(startMs)) {
    throw new BookingValidationError("Invalid startIso timestamp.");
  }
  const normalizedStartIso = new Date(startMs).toISOString();

  sqlite.exec("BEGIN IMMEDIATE TRANSACTION");
  try {
    const business = sqlite
      .prepare("SELECT id FROM businesses WHERE slug = ?")
      .get(input.businessSlug);
    if (!business) {
      throw new EntityNotFoundError(
        `Business '${input.businessSlug}' was not found.`,
      );
    }
    const businessId = String(business.id);

    const service = sqlite
      .prepare(
        "SELECT id, duration_min, deposit_cents, is_active FROM services WHERE id = ? AND business_id = ?",
      )
      .get(input.serviceId, businessId);
    if (!service || Number(service.is_active) !== 1) {
      throw new EntityNotFoundError(
        `Active service '${input.serviceId}' was not found for this business.`,
      );
    }

    const staff = sqlite
      .prepare(
        "SELECT id, work_start_hour, work_end_hour FROM staff_members WHERE id = ? AND business_id = ?",
      )
      .get(input.staffId, businessId);
    if (!staff) {
      throw new EntityNotFoundError(
        `Staff member '${input.staffId}' was not found for this business.`,
      );
    }

    const durationMin = Number(service.duration_min);
    const endMs = startMs + durationMin * 60_000;
    const normalizedEndIso = new Date(endMs).toISOString();

    const startDate = new Date(startMs);
    const dayStartMs = Date.UTC(
      startDate.getUTCFullYear(),
      startDate.getUTCMonth(),
      startDate.getUTCDate(),
      Number(staff.work_start_hour),
      0,
      0,
    );
    const dayEndMs = Date.UTC(
      startDate.getUTCFullYear(),
      startDate.getUTCMonth(),
      startDate.getUTCDate(),
      Number(staff.work_end_hour),
      0,
      0,
    );

    if (startMs < dayStartMs || endMs > dayEndMs) {
      throw new BookingValidationError(
        `Appointment falls outside staff working hours (${staff.work_start_hour}:00–${staff.work_end_hour}:00 UTC).`,
      );
    }

    const overlap = sqlite
      .prepare(
        `SELECT id FROM appointments
         WHERE staff_id = ?
           AND status IN ('pending', 'confirmed', 'completed')
           AND start_iso < ?
           AND end_iso > ?
         LIMIT 1`,
      )
      .get(input.staffId, normalizedEndIso, normalizedStartIso);

    if (overlap) {
      throw new SlotConflictError(
        "Selected slot overlaps an existing active appointment for this staff member.",
      );
    }

    const id = `appt-${randomUUID()}`;
    const createdAt = new Date().toISOString();
    const depositPaidCents = Math.max(
      0,
      Math.round(input.depositPaidCents ?? 0),
    );
    const initialStatus: AppointmentStatus =
      depositPaidCents >= Number(service.deposit_cents) &&
      Number(service.deposit_cents) > 0
        ? "confirmed"
        : "pending";

    sqlite
      .prepare(
        `INSERT INTO appointments (
          id, business_id, service_id, staff_id, customer_name, customer_phone,
          start_iso, end_iso, status, deposit_paid_cents, reminder_sent_at, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        businessId,
        input.serviceId,
        input.staffId,
        input.customerName.trim(),
        input.customerPhone.trim(),
        normalizedStartIso,
        normalizedEndIso,
        initialStatus,
        depositPaidCents,
        null,
        input.notes?.trim() ? input.notes.trim() : null,
        createdAt,
      );

    sqlite.exec("COMMIT");

    const created = getAppointmentById(id, sqlite);
    if (!created) {
      throw new Error("Created appointment could not be reloaded.");
    }
    return created;
  } catch (error) {
    try {
      sqlite.exec("ROLLBACK");
    } catch {
      // transaction already aborted
    }
    if (error instanceof DomainError) {
      throw error;
    }
    if (
      error instanceof Error &&
      /UNIQUE constraint failed|idx_unique_active_slot/i.test(error.message)
    ) {
      throw new SlotConflictError();
    }
    throw error;
  }
}

export function updateAppointmentAtomic(
  id: string,
  patch: UpdateAppointmentInput,
  sqlite: DatabaseSync = getSqlite(),
): AppointmentDetail {
  ensureDatabaseReady(sqlite);

  sqlite.exec("BEGIN IMMEDIATE TRANSACTION");
  try {
    const existing = sqlite
      .prepare(
        "SELECT id, status, deposit_paid_cents, reminder_sent_at, notes FROM appointments WHERE id = ?",
      )
      .get(id);
    if (!existing) {
      throw new EntityNotFoundError(`Appointment '${id}' was not found.`);
    }

    const currentStatus = String(existing.status) as AppointmentStatus;
    const nextStatus = patch.status ?? currentStatus;

    if (nextStatus !== currentStatus) {
      const allowed = ALLOWED_TRANSITIONS[currentStatus];
      if (!allowed.includes(nextStatus)) {
        throw new InvalidTransitionError(currentStatus, nextStatus);
      }
    }

    const nextDeposit =
      patch.depositPaidCents !== undefined
        ? Math.max(0, Math.round(patch.depositPaidCents))
        : Number(existing.deposit_paid_cents);

    const nextReminder = patch.markReminderSent
      ? new Date().toISOString()
      : existing.reminder_sent_at === null
        ? null
        : String(existing.reminder_sent_at);

    const nextNotes =
      patch.notes !== undefined
        ? patch.notes?.trim()
          ? patch.notes.trim()
          : null
        : existing.notes === null
          ? null
          : String(existing.notes);

    sqlite
      .prepare(
        `UPDATE appointments
         SET status = ?, deposit_paid_cents = ?, reminder_sent_at = ?, notes = ?
         WHERE id = ?`,
      )
      .run(nextStatus, nextDeposit, nextReminder, nextNotes, id);

    sqlite.exec("COMMIT");

    const updated = getAppointmentById(id, sqlite);
    if (!updated) {
      throw new EntityNotFoundError(`Appointment '${id}' was not found.`);
    }
    return updated;
  } catch (error) {
    try {
      sqlite.exec("ROLLBACK");
    } catch {
      // ignore rollback errors
    }
    throw error;
  }
}

export interface DailyAnalyticsPoint {
  date: string;
  appointments: number;
  confirmed: number;
  noShows: number;
  revenueCents: number;
  depositsCents: number;
  occupancyPct: number;
}

export interface AnalyticsSummary {
  businessSlug: string;
  todayDate: string;
  todayAppointmentsCount: number;
  totalAppointments: number;
  confirmedCount: number;
  completedCount: number;
  pendingCount: number;
  noShowCount: number;
  cancelledCount: number;
  occupancyPct: number;
  projectedRevenueCents: number;
  depositsCollectedCents: number;
  noShowRatePct: number;
  remindersSentCount: number;
  dailySeries: DailyAnalyticsPoint[];
}

export function computeAnalytics(
  businessSlug: string,
  sqlite: DatabaseSync = getSqlite(),
  referenceDate: Date = new Date(),
): AnalyticsSummary {
  ensureDatabaseReady(sqlite);

  const business = sqlite
    .prepare("SELECT id, slug FROM businesses WHERE slug = ?")
    .get(businessSlug);
  if (!business) {
    throw new EntityNotFoundError(`Business '${businessSlug}' was not found.`);
  }
  const businessId = String(business.id);

  const staffRows = sqlite
    .prepare(
      "SELECT work_start_hour, work_end_hour FROM staff_members WHERE business_id = ?",
    )
    .all(businessId);
  const dailyCapacityMinutes = Math.max(
    60,
    staffRows.reduce(
      (sum, row) =>
        sum + (Number(row.work_end_hour) - Number(row.work_start_hour)) * 60,
      0,
    ),
  );

  const appts = listAppointments({ businessSlug }, sqlite);
  const todayDate = referenceDate.toISOString().slice(0, 10);

  let confirmedCount = 0;
  let completedCount = 0;
  let pendingCount = 0;
  let noShowCount = 0;
  let cancelledCount = 0;
  let projectedRevenueCents = 0;
  let depositsCollectedCents = 0;
  let remindersSentCount = 0;
  let todayAppointmentsCount = 0;
  let activeMinutesInWindow = 0;

  const daysWindow: string[] = [];
  for (let offset = 0; offset < 4; offset += 1) {
    const d = new Date(
      Date.UTC(
        referenceDate.getUTCFullYear(),
        referenceDate.getUTCMonth(),
        referenceDate.getUTCDate() + offset,
      ),
    );
    daysWindow.push(d.toISOString().slice(0, 10));
  }

  const byDay = new Map<
    string,
    {
      appointments: number;
      confirmed: number;
      noShows: number;
      revenueCents: number;
      depositsCents: number;
      bookedMin: number;
    }
  >();

  for (const day of daysWindow) {
    byDay.set(day, {
      appointments: 0,
      confirmed: 0,
      noShows: 0,
      revenueCents: 0,
      depositsCents: 0,
      bookedMin: 0,
    });
  }

  for (const appt of appts) {
    const dayKey = appt.startIso.slice(0, 10);
    if (dayKey === todayDate && appt.status !== "cancelled") {
      todayAppointmentsCount += 1;
    }
    if (appt.reminderSentAt) {
      remindersSentCount += 1;
    }
    depositsCollectedCents += appt.depositPaidCents;

    if (appt.status === "confirmed") confirmedCount += 1;
    else if (appt.status === "completed") completedCount += 1;
    else if (appt.status === "pending") pendingCount += 1;
    else if (appt.status === "no_show") noShowCount += 1;
    else if (appt.status === "cancelled") cancelledCount += 1;

    const isRevenueActive =
      appt.status === "pending" ||
      appt.status === "confirmed" ||
      appt.status === "completed";
    if (isRevenueActive) {
      projectedRevenueCents += appt.servicePriceCents;
    }

    const bucket = byDay.get(dayKey);
    if (bucket) {
      if (appt.status !== "cancelled") {
        bucket.appointments += 1;
      }
      if (appt.status === "confirmed" || appt.status === "completed") {
        bucket.confirmed += 1;
      }
      if (appt.status === "no_show") {
        bucket.noShows += 1;
      }
      if (isRevenueActive) {
        bucket.revenueCents += appt.servicePriceCents;
        bucket.bookedMin += appt.serviceDurationMin;
        activeMinutesInWindow += appt.serviceDurationMin;
      }
      bucket.depositsCents += appt.depositPaidCents;
    }
  }

  const totalCapacityWindow = dailyCapacityMinutes * daysWindow.length;
  const occupancyPct = Math.min(
    100,
    Math.round((activeMinutesInWindow / totalCapacityWindow) * 1000) / 10,
  );

  const nonCancelled = appts.length - cancelledCount;
  const noShowRatePct =
    nonCancelled > 0 ? Math.round((noShowCount / nonCancelled) * 1000) / 10 : 0;

  const dailySeries: DailyAnalyticsPoint[] = daysWindow.map((date) => {
    const b = byDay.get(date)!;
    return {
      date,
      appointments: b.appointments,
      confirmed: b.confirmed,
      noShows: b.noShows,
      revenueCents: b.revenueCents,
      depositsCents: b.depositsCents,
      occupancyPct: Math.min(
        100,
        Math.round((b.bookedMin / dailyCapacityMinutes) * 1000) / 10,
      ),
    };
  });

  return {
    businessSlug,
    todayDate,
    todayAppointmentsCount,
    totalAppointments: appts.length,
    confirmedCount,
    completedCount,
    pendingCount,
    noShowCount,
    cancelledCount,
    occupancyPct,
    projectedRevenueCents,
    depositsCollectedCents,
    noShowRatePct,
    remindersSentCount,
    dailySeries,
  };
}
