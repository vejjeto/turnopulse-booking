import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/ensure-ready";
import { businesses, services, staffMembers } from "@/db/schema";
import { getRequestLogger } from "@/lib/logger";
import { jsonResponse, problemResponse } from "@/lib/problem-details";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { requestId } = getRequestLogger(request);
  const { slug } = await context.params;
  const cleanSlug = slug.trim().toLowerCase();

  if (!cleanSlug || !/^[a-z0-9-]+$/.test(cleanSlug)) {
    return problemResponse({
      status: 400,
      title: "Invalid Business Slug",
      detail:
        "Business slug must contain lowercase letters, numbers, or hyphens.",
      code: "INVALID_SLUG",
      requestId,
    });
  }

  ensureDatabaseReady();
  const db = getDb();
  const business = await db
    .select()
    .from(businesses)
    .where(eq(businesses.slug, cleanSlug))
    .get();

  if (!business) {
    return problemResponse({
      status: 404,
      title: "Business Not Found",
      detail: `No business found with slug '${cleanSlug}'.`,
      code: "BUSINESS_NOT_FOUND",
      requestId,
    });
  }

  const businessServices = await db
    .select()
    .from(services)
    .where(eq(services.businessId, business.id))
    .all();

  const businessStaff = await db
    .select()
    .from(staffMembers)
    .where(eq(staffMembers.businessId, business.id))
    .all();

  return jsonResponse(
    {
      business,
      services: businessServices.filter((s) => s.isActive === 1),
      staff: businessStaff,
    },
    { requestId },
  );
}
