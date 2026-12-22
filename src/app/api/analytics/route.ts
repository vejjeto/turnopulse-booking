import { DomainError, computeAnalytics } from "@/core/booking";
import { DEMO_BUSINESS_SLUG } from "@/db/seed";
import { getRequestLogger } from "@/lib/logger";
import { jsonResponse, problemResponse } from "@/lib/problem-details";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { requestId } = getRequestLogger(request);
  const url = new URL(request.url);
  const slug = url.searchParams.get("slug")?.trim() || DEMO_BUSINESS_SLUG;

  try {
    const analytics = computeAnalytics(slug);
    return jsonResponse(analytics, { requestId });
  } catch (error) {
    if (error instanceof DomainError) {
      return problemResponse({
        status: error.status,
        title: "Business Not Found",
        detail: error.message,
        code: error.code,
        requestId,
      });
    }
    return problemResponse({
      status: 500,
      title: "Internal Server Error",
      detail: "Unable to compute booking analytics.",
      code: "INTERNAL_ERROR",
      requestId,
    });
  }
}
