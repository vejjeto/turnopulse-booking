import { AdminDashboard } from "@/components/admin-dashboard";
import { loadDemoDashboardProps } from "@/core/dashboard-data";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const props = await loadDemoDashboardProps();
  if (!props) notFound();
  return <AdminDashboard {...props} />;
}
