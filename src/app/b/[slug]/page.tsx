import { PublicBookingFlow } from "@/components/public-booking-flow";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/ensure-ready";
import { businesses, services, staffMembers } from "@/db/schema";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function PublicBusinessBookingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  ensureDatabaseReady();
  const db = getDb();

  const business = await db
    .select()
    .from(businesses)
    .where(eq(businesses.slug, slug.trim().toLowerCase()))
    .get();

  if (!business) {
    notFound();
  }

  const activeServices = (
    await db
      .select()
      .from(services)
      .where(eq(services.businessId, business.id))
      .all()
  ).filter((s) => s.isActive === 1);

  const staff = await db
    .select()
    .from(staffMembers)
    .where(eq(staffMembers.businessId, business.id))
    .all();

  return (
    <PublicBookingFlow
      business={business}
      services={activeServices}
      staff={staff}
    />
  );
}
