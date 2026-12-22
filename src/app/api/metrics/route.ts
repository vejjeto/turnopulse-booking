import { getSqlite, isDatabaseHealthy } from "@/db";
import { ensureDatabaseReady } from "@/db/ensure-ready";
import { getRequestId } from "@/lib/logger";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  let dbReady = 0;
  let totalAppointments = 0;
  let confirmedAppointments = 0;
  let noShowAppointments = 0;

  try {
    ensureDatabaseReady();
    dbReady = isDatabaseHealthy() ? 1 : 0;
    if (dbReady === 1) {
      const row = getSqlite()
        .prepare(
          `SELECT
            COUNT(*) AS total,
            SUM(CASE WHEN status IN ('confirmed', 'completed') THEN 1 ELSE 0 END) AS confirmed,
            SUM(CASE WHEN status = 'no_show' THEN 1 ELSE 0 END) AS noshow
           FROM appointments`,
        )
        .get();
      totalAppointments = Number(row?.total ?? 0);
      confirmedAppointments = Number(row?.confirmed ?? 0);
      noShowAppointments = Number(row?.noshow ?? 0);
    }
  } catch {
    dbReady = 0;
  }

  const lines = [
    "# HELP turnopulse_db_ready Whether the SQLite database is ready (1) or unavailable (0)",
    "# TYPE turnopulse_db_ready gauge",
    `turnopulse_db_ready ${dbReady}`,
    "# HELP turnopulse_appointments_total Total appointments stored in TurnoPulse",
    "# TYPE turnopulse_appointments_total gauge",
    `turnopulse_appointments_total ${totalAppointments}`,
    "# HELP turnopulse_confirmed_total Total confirmed or completed appointments",
    "# TYPE turnopulse_confirmed_total gauge",
    `turnopulse_confirmed_total ${confirmedAppointments}`,
    "# HELP turnopulse_noshow_total Total appointments marked as no-show",
    "# TYPE turnopulse_noshow_total gauge",
    `turnopulse_noshow_total ${noShowAppointments}`,
    "",
  ];

  return new NextResponse(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/plain; version=0.0.4; charset=utf-8",
      "Cache-Control": "no-store",
      "x-request-id": requestId,
    },
  });
}
