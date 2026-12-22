export interface IcsAppointmentInput {
  id: string;
  businessName: string;
  serviceName: string;
  staffName: string;
  customerName: string;
  startIso: string;
  endIso: string;
  status: string;
  notes?: string | null;
}

export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

export function formatIcsUtc(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid ISO timestamp for ICS: ${iso}`);
  }
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const min = String(date.getUTCMinutes()).padStart(2, "0");
  const ss = String(date.getUTCSeconds()).padStart(2, "0");
  return `${yyyy}${mm}${dd}T${hh}${min}${ss}Z`;
}

export function foldIcsLine(line: string): string {
  const maxBytes = 75;
  if (Buffer.byteLength(line, "utf8") <= maxBytes) {
    return line;
  }
  const chunks: string[] = [];
  let current = "";
  let limit = maxBytes;

  for (const ch of line) {
    const candidate = current + ch;
    if (Buffer.byteLength(candidate, "utf8") > limit) {
      chunks.push(current);
      current = ` ${ch}`;
      limit = maxBytes;
    } else {
      current = candidate;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks.join("\r\n");
}

export function generateAppointmentIcs(input: IcsAppointmentInput): string {
  const dtStamp = formatIcsUtc(new Date().toISOString());
  const dtStart = formatIcsUtc(input.startIso);
  const dtEnd = formatIcsUtc(input.endIso);
  const uid = `${input.id}@turnopulse.app`;
  const summary = `${input.serviceName} — ${input.businessName}`;
  const descriptionParts = [
    `Cliente: ${input.customerName}`,
    `Profesional: ${input.staffName}`,
    `Estado: ${input.status}`,
  ];
  if (input.notes?.trim()) {
    descriptionParts.push(`Notas: ${input.notes.trim()}`);
  }
  const icsStatus =
    input.status === "cancelled"
      ? "CANCELLED"
      : input.status === "confirmed" || input.status === "completed"
        ? "CONFIRMED"
        : "TENTATIVE";

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//TurnoPulse Booking//Appointment Calendar//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${escapeIcsText(uid)}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(descriptionParts.join("\n"))}`,
    `LOCATION:${escapeIcsText(input.businessName)}`,
    `STATUS:${icsStatus}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return `${lines.map(foldIcsLine).join("\r\n")}\r\n`;
}
