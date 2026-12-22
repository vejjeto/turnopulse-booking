"use client";

import type { AnalyticsSummary, AppointmentDetail } from "@/core/booking";
import { formatCents, formatTimeHm, formatUtcDateLabel } from "@/core/format";
import { buildWhatsAppReminderUrl } from "@/core/whatsapp";
import type {
  AppointmentStatus,
  Business,
  Service,
  StaffMember,
} from "@/db/schema";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  MessageCircle,
  QrCode,
  TrendingUp,
  UserX,
  Wallet,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import QRCode from "qrcode";
import { useEffect, useMemo, useState } from "react";
import { AnalyticsChart } from "./analytics-chart";
import { NewBookingModal } from "./new-booking-modal";
import { useUiStore } from "./providers";
import { TopBar } from "./top-bar";

interface AdminDashboardProps {
  business: Business;
  services: Service[];
  staff: StaffMember[];
  initialAppointments: AppointmentDetail[];
  initialAnalytics: AnalyticsSummary;
}

const STATUS_BADGE: Record<
  AppointmentStatus,
  { es: string; en: string; className: string }
> = {
  pending: {
    es: "Pendiente",
    en: "Pending",
    className:
      "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300",
  },
  confirmed: {
    es: "Confirmada",
    en: "Confirmed",
    className:
      "border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300",
  },
  completed: {
    es: "Completada",
    en: "Completed",
    className:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
  },
  no_show: {
    es: "No-Show",
    en: "No-Show",
    className:
      "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300",
  },
  cancelled: {
    es: "Cancelada",
    en: "Cancelled",
    className:
      "border-zinc-400/30 bg-zinc-500/10 text-zinc-600 dark:text-zinc-400",
  },
};

export function AdminDashboard({
  business,
  services,
  staff,
  initialAppointments,
  initialAnalytics,
}: AdminDashboardProps) {
  const locale = useUiStore((s) => s.locale);
  const queryClient = useQueryClient();

  const [staffFilter, setStaffFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [dayFilter, setDayFilter] = useState<string>("all");
  const [copiedLink, setCopiedLink] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const appointmentsQuery = useQuery<AppointmentDetail[]>({
    queryKey: ["appointments", business.slug],
    initialData: initialAppointments,
    queryFn: async () => {
      const res = await fetch(
        `/api/appointments?slug=${encodeURIComponent(business.slug)}`,
      );
      if (!res.ok) throw new Error("Failed to fetch appointments");
      const json = (await res.json()) as { appointments: AppointmentDetail[] };
      return json.appointments;
    },
  });

  const analyticsQuery = useQuery<AnalyticsSummary>({
    queryKey: ["analytics", business.slug],
    initialData: initialAnalytics,
    queryFn: async () => {
      const res = await fetch(
        `/api/analytics?slug=${encodeURIComponent(business.slug)}`,
      );
      if (!res.ok) throw new Error("Failed to fetch analytics");
      return res.json();
    },
  });

  const publicUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/b/${business.slug}`
      : `/b/${business.slug}`;

  useEffect(() => {
    if (!showQr || qrDataUrl) return;
    const url = `${window.location.origin}/b/${business.slug}`;
    QRCode.toDataURL(url, { width: 180, margin: 1 })
      .then((dataUrl) => setQrDataUrl(dataUrl))
      .catch(() => setQrDataUrl(null));
  }, [business.slug, qrDataUrl, showQr]);

  const patchMutation = useMutation({
    mutationFn: async (vars: {
      id: string;
      payload: {
        status?: AppointmentStatus;
        depositPaidCents?: number;
        markReminderSent?: boolean;
      };
    }) => {
      const res = await fetch(`/api/appointments/${vars.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(vars.payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Action failed");
      }
      return data as {
        appointment: AppointmentDetail;
        whatsappReminderUrl: string;
      };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["appointments", business.slug],
      });
      queryClient.invalidateQueries({ queryKey: ["analytics", business.slug] });
    },
    onError: (err: Error) => {
      setFeedback(err.message);
    },
  });

  const appointments = appointmentsQuery.data;
  const analytics = analyticsQuery.data;

  const uniqueDays = useMemo(() => {
    const set = new Set<string>(analytics.dailySeries.map((d) => d.date));
    for (const appt of appointments) {
      set.add(appt.startIso.slice(0, 10));
    }
    return Array.from(set).sort();
  }, [analytics.dailySeries, appointments]);

  const filteredAppointments = useMemo(() => {
    return appointments.filter((appt) => {
      if (staffFilter !== "all" && appt.staffId !== staffFilter) return false;
      if (statusFilter !== "all" && appt.status !== statusFilter) return false;
      if (dayFilter !== "all" && appt.startIso.slice(0, 10) !== dayFilter) {
        return false;
      }
      return true;
    });
  }, [appointments, dayFilter, staffFilter, statusFilter]);

  function refreshAll() {
    queryClient.invalidateQueries({
      queryKey: ["appointments", business.slug],
    });
    queryClient.invalidateQueries({ queryKey: ["analytics", business.slug] });
  }

  async function handleCopyPublicLink() {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  }

  async function handleWhatsAppReminder(appt: AppointmentDetail) {
    const url = buildWhatsAppReminderUrl({
      phone: appt.customerPhone,
      businessName: appt.businessName,
      customerName: appt.customerName,
      serviceName: appt.serviceName,
      staffName: appt.staffName,
      startIso: appt.startIso,
      depositCents: appt.serviceDepositCents,
      depositPaidCents: appt.depositPaidCents,
      locale,
    });
    window.open(url, "_blank", "noopener,noreferrer");
    patchMutation.mutate({
      id: appt.id,
      payload: { markReminderSent: true },
    });
    setFeedback(
      locale === "es"
        ? `Recordatorio WhatsApp registrado para ${appt.customerName}.`
        : `WhatsApp reminder logged for ${appt.customerName}.`,
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-[#09090b]">
      <TopBar
        mode="admin"
        businessName={business.name}
        businessSlug={business.slug}
      />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Hero / Quick Actions Banner */}
        <section className="flex flex-col justify-between gap-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                {locale === "es"
                  ? "Agenda Multi-Staff · Anti No-Show"
                  : "Multi-Staff Agenda · Anti-No-Show"}
              </span>
              <span className="font-mono text-xs text-zinc-500">
                /b/{business.slug}
              </span>
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-2xl">
              {business.name}
            </h1>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400 sm:text-sm">
              {locale === "es"
                ? "Controla reservas sin doble-booking, cobra anticipos y dispara recordatorios por WhatsApp en 1 clic."
                : "Zero double-booking slot engine, deposit tracking, and 1-click WhatsApp anti-no-show reminders."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <NewBookingModal
              businessSlug={business.slug}
              services={services}
              staff={staff}
              onCreated={() => {
                refreshAll();
                setFeedback(
                  locale === "es"
                    ? "Cita creada con bloqueo atómico de horario."
                    : "Appointment booked atomically.",
                );
              }}
            />

            <Link
              href={`/b/${business.slug}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-3.5 py-2 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-500/20 dark:text-indigo-300"
            >
              <span>
                {locale === "es"
                  ? "Abrir Reserva Móvil"
                  : "Open Mobile Booking"}
              </span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>

            <button
              type="button"
              onClick={handleCopyPublicLink}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-900"
            >
              {copiedLink ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>
                {copiedLink
                  ? locale === "es"
                    ? "Copiado"
                    : "Copied"
                  : locale === "es"
                    ? "Copiar Link"
                    : "Copy Link"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowQr((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-900"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>QR</span>
            </button>
          </div>
        </section>

        {showQr && qrDataUrl ? (
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-500/30 bg-indigo-500/5 p-4">
            <div className="flex items-center gap-4">
              <img
                src={qrDataUrl}
                alt={`QR ${business.name}`}
                className="h-24 w-24 rounded-xl border border-zinc-200 bg-white p-1"
              />
              <div>
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {locale === "es"
                    ? "Código QR para Recepción e Instagram"
                    : "Reception & Instagram Booking QR"}
                </h2>
                <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                  {locale === "es"
                    ? "Tus clientes escanean y reservan en 3 pasos sin registrarse."
                    : "Customers scan and book in 3 steps with zero login wall."}
                </p>
                <p className="mt-1 font-mono text-xs text-indigo-500">
                  {publicUrl}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowQr(false)}
              className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
            >
              {locale === "es" ? "Ocultar" : "Hide"}
            </button>
          </section>
        ) : null}

        {feedback ? (
          <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs underline"
            >
              OK
            </button>
          </div>
        ) : null}

        {/* KPI Cards */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <article className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
              <span>
                {locale === "es" ? "Citas Hoy" : "Today's Appointments"}
              </span>
              <Calendar className="h-4 w-4 text-indigo-500" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
              {analytics.todayAppointmentsCount}
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              {analytics.totalAppointments}{" "}
              {locale === "es" ? "en agenda total" : "total in schedule"}
            </p>
          </article>

          <article className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
              <span>
                {locale === "es" ? "Ocupación (4 días)" : "Occupancy (4d)"}
              </span>
              <TrendingUp className="h-4 w-4 text-amber-500" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
              {analytics.occupancyPct}%
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              {locale === "es" ? "Ingreso proyectado:" : "Projected revenue:"}{" "}
              <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                {formatCents(analytics.projectedRevenueCents)}
              </span>
            </p>
          </article>

          <article className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
              <span>
                {locale === "es" ? "Anticipos Cobrados" : "Deposits Collected"}
              </span>
              <Wallet className="h-4 w-4 text-emerald-500" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatCents(analytics.depositsCollectedCents)}
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              {analytics.remindersSentCount}{" "}
              {locale === "es"
                ? "recordatorios WhatsApp enviados"
                : "WhatsApp reminders sent"}
            </p>
          </article>

          <article className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
              <span>{locale === "es" ? "Tasa No-Show" : "No-Show Rate"}</span>
              <AlertTriangle className="h-4 w-4 text-rose-500" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
              {analytics.noShowRatePct}%
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              {analytics.noShowCount}{" "}
              {locale === "es" ? "ausencias registradas" : "recorded no-shows"}
            </p>
          </article>
        </section>

        {/* Chart + Staff Summary */}
        <section className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 lg:col-span-2">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  {locale === "es"
                    ? "Ingresos Proyectados, Anticipos y Ocupación"
                    : "Projected Revenue, Deposits & Occupancy"}
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {locale === "es"
                    ? "Ventana operativa de los próximos 4 días (centavos exactos → USD)."
                    : "4-day operational window (integer cents → USD)."}
                </p>
              </div>
            </div>
            <AnalyticsChart series={analytics.dailySeries} />
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
            <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              {locale === "es" ? "Equipo Activo" : "Active Staff"}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {locale === "es"
                ? "Filtra la agenda haciendo clic en un profesional."
                : "Click a professional to filter the agenda."}
            </p>
            <div className="mt-4 space-y-2.5">
              {staff.map((member) => {
                const count = appointments.filter(
                  (a) => a.staffId === member.id && a.status !== "cancelled",
                ).length;
                const active = staffFilter === member.id;
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => setStaffFilter(active ? "all" : member.id)}
                    className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                      active
                        ? "border-indigo-500 bg-indigo-500/10"
                        : "border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: member.color }}
                      />
                      <div>
                        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {member.name}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {member.roleTitle} · {member.workStartHour}:00–
                          {member.workEndHour}:00
                        </p>
                      </div>
                    </div>
                    <span className="rounded-lg bg-zinc-100 px-2 py-1 font-mono text-xs font-semibold text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Multi-Staff Agenda */}
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex flex-col gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                {locale === "es" ? "Agenda Multi-Staff" : "Multi-Staff Agenda"}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {filteredAppointments.length}{" "}
                {locale === "es" ? "citas mostradas" : "appointments shown"}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by staff"
                value={staffFilter}
                onChange={(e) => setStaffFilter(e.target.value)}
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
              >
                <option value="all">
                  {locale === "es" ? "Todo el equipo" : "All staff"}
                </option>
                {staff.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
              >
                <option value="all">
                  {locale === "es" ? "Todos los estados" : "All statuses"}
                </option>
                {(
                  [
                    "pending",
                    "confirmed",
                    "completed",
                    "no_show",
                    "cancelled",
                  ] as const
                ).map((st) => (
                  <option key={st} value={st}>
                    {STATUS_BADGE[st][locale]}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by day"
                value={dayFilter}
                onChange={(e) => setDayFilter(e.target.value)}
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
              >
                <option value="all">
                  {locale === "es" ? "Todas las fechas" : "All dates"}
                </option>
                {uniqueDays.map((day) => (
                  <option key={day} value={day}>
                    {formatUtcDateLabel(day, locale)} ({day})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4 divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
            {filteredAppointments.length === 0 ? (
              <div className="py-10 text-center text-sm text-zinc-500">
                {locale === "es"
                  ? "No hay citas que coincidan con estos filtros."
                  : "No appointments match these filters."}
              </div>
            ) : (
              filteredAppointments.map((appt) => {
                const badge = STATUS_BADGE[appt.status];
                const isTerminal =
                  appt.status === "completed" ||
                  appt.status === "no_show" ||
                  appt.status === "cancelled";

                return (
                  <div
                    key={appt.id}
                    className="flex flex-col justify-between gap-3 py-3.5 lg:flex-row lg:items-center"
                  >
                    <div className="flex flex-wrap items-start gap-3">
                      <div className="min-w-[96px] rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-center dark:border-zinc-800 dark:bg-zinc-900">
                        <p className="text-[11px] font-medium text-zinc-500">
                          {formatUtcDateLabel(
                            appt.startIso.slice(0, 10),
                            locale,
                          )}
                        </p>
                        <p className="mt-0.5 flex items-center justify-center gap-1 font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100">
                          <Clock className="h-3 w-3 text-indigo-500" />
                          {formatTimeHm(appt.startIso)}–
                          {formatTimeHm(appt.endIso)}
                        </p>
                      </div>

                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            {appt.customerName}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}
                          >
                            {badge[locale]}
                          </span>
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: appt.staffColor }}
                            />
                            {appt.staffName}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                          <span className="font-medium text-zinc-800 dark:text-zinc-200">
                            {appt.serviceName}
                          </span>{" "}
                          · {appt.serviceDurationMin}m ·{" "}
                          {formatCents(appt.servicePriceCents)} ·{" "}
                          <span
                            className={
                              appt.depositPaidCents >= appt.serviceDepositCents
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-amber-600 dark:text-amber-400"
                            }
                          >
                            {locale === "es" ? "Anticipo" : "Deposit"}:{" "}
                            {formatCents(appt.depositPaidCents)}/
                            {formatCents(appt.serviceDepositCents)}
                          </span>
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-zinc-500">
                          <span className="font-mono">
                            {appt.customerPhone}
                          </span>
                          {appt.reminderSentAt ? (
                            <span className="text-emerald-600 dark:text-emerald-400">
                              ✓{" "}
                              {locale === "es"
                                ? "Recordatorio enviado"
                                : "Reminder sent"}
                            </span>
                          ) : (
                            <span className="text-amber-500">
                              •{" "}
                              {locale === "es"
                                ? "Sin recordatorio aún"
                                : "Reminder pending"}
                            </span>
                          )}
                          {appt.notes ? <span>“{appt.notes}”</span> : null}
                        </div>
                      </div>
                    </div>

                    {/* 1-click operational actions */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {appt.status === "pending" ? (
                        <button
                          type="button"
                          onClick={() =>
                            patchMutation.mutate({
                              id: appt.id,
                              payload: {
                                status: "confirmed",
                                depositPaidCents: appt.serviceDepositCents,
                              },
                            })
                          }
                          disabled={patchMutation.isPending}
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>
                            {locale === "es" ? "Confirmar" : "Confirm"}
                          </span>
                        </button>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => handleWhatsAppReminder(appt)}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>WhatsApp</span>
                      </button>

                      <a
                        href={`/api/appointments/${appt.id}/ics`}
                        download
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-900"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>.ics</span>
                      </a>

                      {!isTerminal ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              patchMutation.mutate({
                                id: appt.id,
                                payload: { status: "completed" },
                              })
                            }
                            disabled={patchMutation.isPending}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 px-2.5 py-1.5 text-xs font-medium text-emerald-600 transition hover:bg-emerald-500/10 dark:text-emerald-400"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>
                              {locale === "es" ? "Completar" : "Complete"}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              patchMutation.mutate({
                                id: appt.id,
                                payload: { status: "no_show" },
                              })
                            }
                            disabled={patchMutation.isPending}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 px-2.5 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-400"
                          >
                            <UserX className="h-3.5 w-3.5" />
                            <span>No-Show</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              patchMutation.mutate({
                                id: appt.id,
                                payload: { status: "cancelled" },
                              })
                            }
                            disabled={patchMutation.isPending}
                            className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 px-2 py-1.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-900"
                            title={locale === "es" ? "Cancelar" : "Cancel"}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
