import { getAppointmentById } from "@/core/booking";
import { generateAppointmentIcs } from "@/core/ics";
import { getRequestId } from "@/lib/logger";
import { problemResponse } from "@/lib/problem-details";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = getRequestId(request);
  const { id } = await context.params;
  const appointment = getAppointmentById(id);

  if (!appointment) {
    return problemResponse({
      status: 404,
      title: "Appointment Not Found",
      detail: `Appointment '${id}' does not exist.`,
      code: "APPOINTMENT_NOT_FOUND",
      requestId,
    });
  }

  const icsContent = generateAppointmentIcs({
    id: appointment.id,
    businessName: appointment.businessName,
    serviceName: appointment.serviceName,
    staffName: appointment.staffName,
    customerName: appointment.customerName,
    startIso: appointment.startIso,
    endIso: appointment.endIso,
    status: appointment.status,
    notes: appointment.notes,
  });

  const safeFilename = appointment.id.replace(/[^a-zA-Z0-9_-]/g, "");

  return new NextResponse(icsContent, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="turnopulse-${safeFilename}.ics"`,
      "Cache-Control": "no-store",
      "x-request-id": requestId,
    },
  });
}
