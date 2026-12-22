export interface TimeInterval {
  startIso: string;
  endIso: string;
}

export interface TimeSlot {
  startIso: string;
  endIso: string;
  label: string;
  available: boolean;
}

export interface SlotComputationInput {
  date: string;
  workStartHour: number;
  workEndHour: number;
  durationMin: number;
  stepMin?: number;
  busyIntervals: ReadonlyArray<TimeInterval>;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseIsoDateOnly(dateStr: string): {
  year: number;
  month: number;
  day: number;
} | null {
  const match = DATE_RE.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function hasIntervalOverlap(
  aStartMs: number,
  aEndMs: number,
  bStartMs: number,
  bEndMs: number,
): boolean {
  return aStartMs < bEndMs && bStartMs < aEndMs;
}

export function computeDaySlots(input: SlotComputationInput): TimeSlot[] {
  const parsed = parseIsoDateOnly(input.date);
  if (!parsed) {
    throw new Error(
      `Invalid date format "${input.date}". Expected YYYY-MM-DD.`,
    );
  }
  if (input.durationMin <= 0 || input.durationMin > 480) {
    throw new Error("durationMin must be between 1 and 480.");
  }
  if (
    input.workStartHour < 0 ||
    input.workEndHour > 24 ||
    input.workEndHour <= input.workStartHour
  ) {
    throw new Error("Invalid working hours range.");
  }

  const stepMin = input.stepMin ?? 30;
  const dayStartMs = Date.UTC(
    parsed.year,
    parsed.month - 1,
    parsed.day,
    input.workStartHour,
    0,
    0,
  );
  const dayEndMs = Date.UTC(
    parsed.year,
    parsed.month - 1,
    parsed.day,
    input.workEndHour,
    0,
    0,
  );
  const durationMs = input.durationMin * 60_000;
  const stepMs = stepMin * 60_000;

  const parsedBusy = input.busyIntervals
    .map((interval) => ({
      startMs: Date.parse(interval.startIso),
      endMs: Date.parse(interval.endIso),
    }))
    .filter(
      (interval) =>
        Number.isFinite(interval.startMs) &&
        Number.isFinite(interval.endMs) &&
        interval.endMs > interval.startMs,
    );

  const slots: TimeSlot[] = [];
  for (
    let cursor = dayStartMs;
    cursor + durationMs <= dayEndMs;
    cursor += stepMs
  ) {
    const slotEnd = cursor + durationMs;
    const isBusy = parsedBusy.some((busy) =>
      hasIntervalOverlap(cursor, slotEnd, busy.startMs, busy.endMs),
    );
    const startDate = new Date(cursor);
    const hh = String(startDate.getUTCHours()).padStart(2, "0");
    const mm = String(startDate.getUTCMinutes()).padStart(2, "0");
    slots.push({
      startIso: startDate.toISOString(),
      endIso: new Date(slotEnd).toISOString(),
      label: `${hh}:${mm}`,
      available: !isBusy,
    });
  }

  return slots;
}

export function computeAvailableSlots(input: SlotComputationInput): TimeSlot[] {
  return computeDaySlots(input).filter((slot) => slot.available);
}
