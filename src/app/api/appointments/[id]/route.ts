import { DomainError, updateAppointmentAtomic } from "@/core/booking";
import { buildWhatsAppReminderUrl } from "@/core/whatsapp";
import { APPOINTMENT_STATUSES } from "@/db/schema";
import { getRequestLogger } from "@/lib/logger";
import { jsonResponse, problemResponse } from "@/lib/problem-details";
import { z } from "zod";

export const dynamic = "force-dynamic";

const PatchAppointmentSchema = z
  .object({
    status: z.enum(APPOINTMENT_STATUSES).optional(),
    depositPaidCents: z.number().int().min(0).max(10_000_000).optional(),
    markReminderSent: z.boolean().optional(),
    notes: z.string().max(400).nullable().optional(),
  })
  .refine(
    (data) =>
      data.status !== undefined ||
      data.depositPaidCents !== undefined ||
      data.markReminderSent !== undefined ||
      data.notes !== undefined,
    { message: "At least one updatable field must be provided" },
  );

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { requestId, log } = getRequestLogger(request);
  const { id } = await context.params;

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

  const parsed = PatchAppointmentSchema.safeParse(body);
  if (!parsed.success) {
    return problemResponse({
      status: 400,
      title: "Validation Failed",
      detail: "Appointment update payload failed validation.",
      code: "VALIDATION_ERROR",
      errors: parsed.error.flatten(),
      requestId,
    });
  }

  try {
    const patchPayload = {
      ...(parsed.data.status !== undefined
        ? { status: parsed.data.status }
        : {}),
      ...(parsed.data.depositPaidCents !== undefined
        ? { depositPaidCents: parsed.data.depositPaidCents }
        : {}),
      ...(parsed.data.markReminderSent !== undefined
        ? { markReminderSent: parsed.data.markReminderSent }
        : {}),
      ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
    };

    const appointment = updateAppointmentAtomic(id, patchPayload);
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

    return jsonResponse({ appointment, whatsappReminderUrl }, { requestId });
  } catch (error) {
    if (error instanceof DomainError) {
      return problemResponse({
        status: error.status,
        title:
          error.status === 404
            ? "Appointment Not Found"
            : "Invalid State Transition",
        detail: error.message,
        code: error.code,
        requestId,
      });
    }
    log.error(
      { err: error, appointmentId: id },
      "Failed to update appointment",
    );
    return problemResponse({
      status: 500,
      title: "Internal Server Error",
      detail: "An unexpected error occurred while updating the appointment.",
      code: "INTERNAL_ERROR",
      requestId,
    });
  }
}
