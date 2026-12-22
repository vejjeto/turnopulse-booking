import { formatCents } from "./format";

export interface WhatsAppReminderInput {
  phone: string;
  businessName: string;
  customerName: string;
  serviceName: string;
  staffName: string;
  startIso: string;
  depositCents: number;
  depositPaidCents: number;
  locale?: "es" | "en";
}

export function sanitizePhoneForWa(phone: string): string {
  return phone.replace(/\D/g, "");
}

export function buildWhatsAppReminderUrl(input: WhatsAppReminderInput): string {
  const digits = sanitizePhoneForWa(input.phone);
  const datePart = input.startIso.slice(0, 10);
  const timePart = input.startIso.slice(11, 16);
  const locale = input.locale ?? "es";

  const remainingDeposit = Math.max(
    0,
    input.depositCents - input.depositPaidCents,
  );

  let message: string;
  if (locale === "en") {
    const depositLine =
      input.depositCents === 0
        ? "No deposit required."
        : remainingDeposit === 0
          ? `Deposit confirmed (${formatCents(input.depositPaidCents)}).`
          : `Pending deposit to lock your slot: ${formatCents(remainingDeposit)}.`;
    message = [
      `Hi ${input.customerName}! Reminder from ${input.businessName}.`,
      `Your ${input.serviceName} with ${input.staffName} is scheduled for ${datePart} at ${timePart}.`,
      depositLine,
      "Please reply YES to confirm or let us know if you need to reschedule.",
    ].join(" ");
  } else {
    const depositLine =
      input.depositCents === 0
        ? "Sin anticipo requerido."
        : remainingDeposit === 0
          ? `Anticipo confirmado (${formatCents(input.depositPaidCents)}).`
          : `Anticipo pendiente para asegurar tu turno: ${formatCents(remainingDeposit)}.`;
    message = [
      `Hola ${input.customerName}, te recordamos tu cita en ${input.businessName}.`,
      `Servicio: ${input.serviceName} con ${input.staffName} el ${datePart} a las ${timePart}.`,
      depositLine,
      "Responde SÍ para confirmar tu asistencia o avísanos si necesitas reagendar.",
    ].join(" ");
  }

  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
