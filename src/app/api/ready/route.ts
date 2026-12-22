import { isDatabaseHealthy } from "@/db";
import { ensureDatabaseReady } from "@/db/ensure-ready";
import { getRequestLogger } from "@/lib/logger";
import { jsonResponse, problemResponse } from "@/lib/problem-details";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { requestId, log } = getRequestLogger(request);
  try {
    ensureDatabaseReady();
    const dbReady = isDatabaseHealthy();
    if (!dbReady) {
      return problemResponse({
        status: 503,
        title: "Service Unavailable",
        detail: "SQLite database health probe failed.",
        code: "DB_UNAVAILABLE",
        requestId,
      });
    }
    return jsonResponse(
      {
        status: "ready",
        service: "turnopulse-booking",
        database: "sqlite",
        timestamp: new Date().toISOString(),
      },
      { requestId },
    );
  } catch (error) {
    log.error({ err: error }, "Readiness check failed");
    return problemResponse({
      status: 503,
      title: "Service Unavailable",
      detail: "Database bootstrap failed during readiness check.",
      code: "DB_INIT_FAILED",
      requestId,
    });
  }
}
