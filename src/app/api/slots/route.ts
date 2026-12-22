import { computeDaySlots, parseIsoDateOnly } from "@/core/slots";
import { getSqlite } from "@/db";
import { ensureDatabaseReady } from "@/db/ensure-ready";
import { getRequestLogger } from "@/lib/logger";
import { jsonResponse, problemResponse } from "@/lib/problem-details";
import { z } from "zod";

export const dynamic = "force-dynamic";

const SlotsQuerySchema = z.object({
  slug: z.string().min(1),
  staffId: z.string().min(1),
  serviceId: z.string().min(1),
  date: z.string().refine((val) => parseIsoDateOnly(val) !== null, {
    message: "date must be a valid YYYY-MM-DD calendar date",
  }),
});

export async function GET(request: Request) {
  const { requestId } = getRequestLogger(request);
  const url = new URL(request.url);
  const parsed = SlotsQuerySchema.safeParse({
    slug: url.searchParams.get("slug") ?? "",
    staffId: url.searchParams.get("staffId") ?? "",
    serviceId: url.searchParams.get("serviceId") ?? "",
    date: url.searchParams.get("date") ?? "",
  });

  if (!parsed.success) {
    return problemResponse({
      status: 400,
      title: "Invalid Slot Query Parameters",
      detail: "Provide valid slug, staffId, serviceId, and date (YYYY-MM-DD).",
      code: "INVALID_QUERY",
      errors: parsed.error.flatten(),
      requestId,
    });
  }

  ensureDatabaseReady();
  const sqlite = getSqlite();
  const { slug, staffId, serviceId, date } = parsed.data;

  const business = sqlite
    .prepare("SELECT id, slug FROM businesses WHERE slug = ?")
    .get(slug);
  if (!business) {
    return problemResponse({
      status: 404,
      title: "Business Not Found",
      detail: `Business '${slug}' was not found.`,
      code: "BUSINESS_NOT_FOUND",
      requestId,
    });
  }

  const staff = sqlite
    .prepare(
      "SELECT id, work_start_hour, work_end_hour FROM staff_members WHERE id = ? AND business_id = ?",
    )
    .get(staffId, String(business.id));
  if (!staff) {
    return problemResponse({
      status: 404,
      title: "Staff Member Not Found",
      detail: `Staff member '${staffId}' does not belong to '${slug}'.`,
      code: "STAFF_NOT_FOUND",
      requestId,
    });
  }

  const service = sqlite
    .prepare(
      "SELECT id, duration_min FROM services WHERE id = ? AND business_id = ? AND is_active = 1",
    )
    .get(serviceId, String(business.id));
  if (!service) {
    return problemResponse({
      status: 404,
      title: "Service Not Found",
      detail: `Active service '${serviceId}' does not belong to '${slug}'.`,
      code: "SERVICE_NOT_FOUND",
      requestId,
    });
  }

  const dayStart = `${date}T00:00:00.000Z`;
  const nextDay = new Date(dayStart);
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);

  const busyRows = sqlite
    .prepare(
      `SELECT start_iso AS startIso, end_iso AS endIso
       FROM appointments
       WHERE staff_id = ?
         AND status IN ('pending', 'confirmed', 'completed')
         AND start_iso < ?
         AND end_iso > ?`,
    )
    .all(staffId, nextDay.toISOString(), dayStart);

  const slots = computeDaySlots({
    date,
    workStartHour: Number(staff.work_start_hour),
    workEndHour: Number(staff.work_end_hour),
    durationMin: Number(service.duration_min),
    busyIntervals: busyRows.map((row) => ({
      startIso: String(row.startIso),
      endIso: String(row.endIso),
    })),
  });

  return jsonResponse(
    {
      slug,
      staffId,
      serviceId,
      date,
      durationMin: Number(service.duration_min),
      slots,
      availableSlots: slots.filter((slot) => slot.available),
    },
    { requestId },
  );
}
