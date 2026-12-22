import {
  DomainError,
  createAppointmentAtomic,
  listAppointments,
} from "@/core/booking";
import { bookingRateLimiter, getClientIp } from "@/core/rate-limit";
import { parseIsoDateOnly } from "@/core/slots";
import { buildWhatsAppReminderUrl } from "@/core/whatsapp";
import { APPOINTMENT_STATUSES, type AppointmentStatus } from "@/db/schema";
import { DEMO_BUSINESS_SLUG } from "@/db/seed";
import { getRequestLogger } from "@/lib/logger";
import { jsonResponse, problemResponse } from "@/lib/problem-details";
import { z } from "zod";

export const dynamic = "force-dynamic";

const CreateAppointmentSchema = z.object({
  businessSlug: z.string().min(1).default(DEMO_BUSINESS_SLUG),
  serviceId: z.string().min(1),
  staffId: z.string().min(1),
  customerName: z.string().trim().min(2).max(100),
  customerPhone: z
    .string()
    .trim()
    .min(7)
    .max(25)
    .regex(/^[+\d\s()-]+$/, "Phone number contains invalid characters"),
  startIso: z.string().datetime({ offset: true }),
  notes: z.string().max(400).optional().nullable(),
  depositPaidCents: z.number().int().min(0).max(10_000_000).optional(),
});

const ListQuerySchema = z.object({
  slug: z.string().min(1).optional(),
  staffId: z.string().min(1).optional(),
  status: z.enum(APPOINTMENT_STATUSES).optional(),
  date: z
    .string()
    .refine((val) => parseIsoDateOnly(val) !== null, {
      message: "Invalid date",
    })
    .optional(),
});

export async function GET(request: Request) {
  const { requestId } = getRequestLogger(request);
  const url = new URL(request.url);
  const rawParams = {
    slug: url.searchParams.get("slug") || DEMO_BUSINESS_SLUG,
    ...(url.searchParams.get("staffId")
      ? { staffId: url.searchParams.get("staffId")! }
      : {}),
    ...(url.searchParams.get("status")
      ? { status: url.searchParams.get("status")! }
      : {}),
    ...(url.searchParams.get("date")
      ? { date: url.searchParams.get("date")! }
      : {}),
  };

  const parsed = ListQuerySchema.safeParse(rawParams);
  if (!parsed.success) {
    return problemResponse({
      status: 400,
      title: "Invalid Filter Parameters",
      detail: "One or more query filters are invalid.",
      code: "INVALID_QUERY",
      errors: parsed.error.flatten(),
      requestId,
    });
  }

  const filters: {
    businessSlug?: string;
    staffId?: string;
    status?: AppointmentStatus;
    date?: string;
  } = {};
  if (parsed.data.slug) filters.businessSlug = parsed.data.slug;
  if (parsed.data.staffId) filters.staffId = parsed.data.staffId;
  if (parsed.data.status) filters.status = parsed.data.status;
  if (parsed.data.date) filters.date = parsed.data.date;

  const items = listAppointments(filters);
  return jsonResponse({ appointments: items }, { requestId });
}

export async function POST(request: Request) {
  const { requestId, log } = getRequestLogger(request);
  const ip = getClientIp(request);
  const limit = bookingRateLimiter.consume(ip);

  if (!limit.allowed) {
    return problemResponse({
      status: 429,
      title: "Too Many Requests",
      detail: `Rate limit exceeded. Retry in ${limit.retryAfterSec}s.`,
      code: "RATE_LIMITED",
      requestId,
      headers: {
        "Retry-After": String(limit.retryAfterSec),
      },
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return problemResponse({
      status: 400,
      title: "Malformed JSON",
      detail: "Request body must be valid JSON.",
      code: "INVALID_JSON",
      requestId,
    });
  }

  const parsed = CreateAppointmentSchema.safeParse(body);
  if (!parsed.success) {
    return problemResponse({
      status: 400,
      title: "Validation Failed",
      detail: "Appointment payload failed schema validation.",
      code: "VALIDATION_ERROR",
      errors: parsed.error.flatten(),
      requestId,
    });
  }

  try {
    const createPayload = {
      businessSlug: parsed.data.businessSlug,
      serviceId: parsed.data.serviceId,
      staffId: parsed.data.staffId,
      customerName: parsed.data.customerName,
      customerPhone: parsed.data.customerPhone,
      startIso: parsed.data.startIso,
      ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      ...(parsed.data.depositPaidCents !== undefined
        ? { depositPaidCents: parsed.data.depositPaidCents }
        : {}),
    };

    const appointment = createAppointmentAtomic(createPayload);
    const whatsappReminderUrl = buildWhatsAppReminderUrl({
      phone: appointment.customerPhone,
      businessName: appointment.businessName,
      customerName: appointment.customerName,
      serviceName: appointment.serviceName,
      staffName: appointment.staffName,
      startIso: appointment.startIso,
      depositCents: appointment.serviceDepositCents,
      depositPaidCents: appointment.depositPaidCents,
    });

    log.info(
      { appointmentId: appointment.id, staffId: appointment.staffId },
      "Appointment created atomically",
    );

    return jsonResponse(
      {
        appointment,
        whatsappReminderUrl,
        icsUrl: `/api/appointments/${appointment.id}/ics`,
      },
      { status: 201, requestId },
    );
  } catch (error) {
    if (error instanceof DomainError) {
      return problemResponse({
        status: error.status,
        title:
          error.status === 409
            ? "Time Slot Conflict"
            : error.status === 404
              ? "Resource Not Found"
              : "Booking Validation Error",
        detail: error.message,
        code: error.code,
        requestId,
      });
    }
    log.error({ err: error }, "Unexpected error creating appointment");
    return problemResponse({
      status: 500,
      title: "Internal Server Error",
      detail: "An unexpected error occurred while creating the appointment.",
      code: "INTERNAL_ERROR",
      requestId,
    });
  }
}
