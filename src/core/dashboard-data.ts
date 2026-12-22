import { computeAnalytics, listAppointments } from "@/core/booking";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/ensure-ready";
import { businesses, services, staffMembers } from "@/db/schema";
import { DEMO_BUSINESS_SLUG } from "@/db/seed";
import { eq } from "drizzle-orm";

export async function loadDemoDashboardProps() {
  ensureDatabaseReady();
  const db = getDb();
  const business = await db
    .select()
    .from(businesses)
    .where(eq(businesses.slug, DEMO_BUSINESS_SLUG))
    .get();

  if (!business) {
    return null;
  }

  const businessServices = (
    await db
      .select()
      .from(services)
      .where(eq(services.businessId, business.id))
      .all()
  ).filter((s) => s.isActive === 1);

  const businessStaff = await db
    .select()
    .from(staffMembers)
    .where(eq(staffMembers.businessId, business.id))
    .all();

  const initialAppointments = listAppointments({
    businessSlug: business.slug,
  });
  const initialAnalytics = computeAnalytics(business.slug);

  return {
    business,
    services: businessServices,
    staff: businessStaff,
    initialAppointments,
    initialAnalytics,
  };
}
