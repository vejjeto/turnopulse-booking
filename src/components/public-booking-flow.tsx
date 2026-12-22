"use client";

import type { AppointmentDetail } from "@/core/booking";
import {
  addDaysUtc,
  formatCents,
  formatTimeHm,
  formatUtcDateLabel,
  todayUtcIsoDate,
} from "@/core/format";
import type { TimeSlot } from "@/core/slots";
import type { Business, Service, StaffMember } from "@/db/schema";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  MessageCircle,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { useState } from "react";
import { useUiStore } from "./providers";
import { TopBar } from "./top-bar";

interface PublicBookingFlowProps {
  business: Business;
  services: Service[];
  staff: StaffMember[];
}

interface CreatedBookingResponse {
  appointment: AppointmentDetail;
  whatsappReminderUrl: string;
  icsUrl: string;
}

export function PublicBookingFlow({
  business,
  services,
  staff,
}: PublicBookingFlowProps) {
  const locale = useUiStore((s) => s.locale);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedServiceId, setSelectedServiceId] = useState<string>(
    services[0]?.id ?? "",
  );
  const [selectedStaffId, setSelectedStaffId] = useState<string>(
    staff[0]?.id ?? "",
  );
  const [selectedDate, setSelectedDate] = useState<string>(todayUtcIsoDate());
  const [selectedStartIso, setSelectedStartIso] = useState<string>("");
  const [customerName, setCustomerName] = useState<string>("");
  const [customerPhone, setCustomerPhone] = useState<string>("+5255");
  const [notes, setNotes] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmation, setConfirmation] =
    useState<CreatedBookingResponse | null>(null);

  const selectedService = services.find((s) => s.id === selectedServiceId);
  const selectedStaff = staff.find((s) => s.id === selectedStaffId);

  const dateChoices = [0, 1, 2, 3, 4, 5].map((offset) =>
    addDaysUtc(todayUtcIsoDate(), offset),
  );

  const slotsQuery = useQuery<{
    slots: TimeSlot[];
    availableSlots: TimeSlot[];
  }>({
    queryKey: [
      "public-slots",
      business.slug,
      selectedStaffId,
      selectedServiceId,
      selectedDate,
    ],
    enabled: step === 2 && Boolean(selectedStaffId && selectedServiceId),
    queryFn: async () => {
      const qs = new URLSearchParams({
        slug: business.slug,
        staffId: selectedStaffId,
        serviceId: selectedServiceId,
        date: selectedDate,
      });
      const res = await fetch(`/api/slots?${qs.toString()}`);
      if (!res.ok) throw new Error("Failed to load available time slots");
      return res.json();
    },
  });

  async function handleConfirmBooking(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessSlug: business.slug,
          serviceId: selectedServiceId,
          staffId: selectedStaffId,
          customerName,
          customerPhone,
          startIso: selectedStartIso,
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(
          data.detail ||
            (locale === "es"
              ? "El horario ya no está disponible. Elige otro espacio."
              : "That slot is no longer available. Please pick another time."),
        );
        return;
      }
      setConfirmation(data as CreatedBookingResponse);
      setStep(4);
    } catch {
      setErrorMsg(
        locale === "es"
          ? "Error de conexión al reservar. Intenta nuevamente."
          : "Connection error while booking. Please retry.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  function resetBooking() {
    setConfirmation(null);
    setSelectedStartIso("");
    setCustomerName("");
    setCustomerPhone("+5255");
    setNotes("");
    setErrorMsg(null);
    setStep(1);
  }

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-[#09090b]">
      <TopBar
        mode="public"
        businessName={business.name}
        businessSlug={business.slug}
      />

      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        {/* Progress Stepper */}
        {step < 4 ? (
          <div className="mb-6">
            <div className="flex items-center justify-between text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              <span className={step >= 1 ? "text-indigo-500" : ""}>
                1. {locale === "es" ? "Servicio" : "Service"}
              </span>
              <span className={step >= 2 ? "text-indigo-500" : ""}>
                2. {locale === "es" ? "Profesional & Hora" : "Staff & Time"}
              </span>
              <span className={step >= 3 ? "text-indigo-500" : ""}>
                3. {locale === "es" ? "Tus Datos" : "Your Info"}
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                style={{ width: `${(step / 3) * 100}%` }}
              />
            </div>
          </div>
        ) : null}

        {/* STEP 1: Choose Service */}
        {step === 1 ? (
          <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                <Sparkles className="h-3 w-3" />
                {locale === "es"
                  ? "Reserva en 30 segundos"
                  : "Book in 30 seconds"}
              </span>
              <h1 className="mt-2 text-xl font-bold text-zinc-900 dark:text-zinc-100">
                {locale === "es"
                  ? "1. Elige tu servicio"
                  : "1. Choose your service"}
              </h1>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {business.name} ·{" "}
                {locale === "es"
                  ? "Confirmación inmediata por calendario y WhatsApp"
                  : "Instant calendar & WhatsApp confirmation"}
              </p>
            </div>

            <div className="space-y-2.5">
              {services.map((svc) => {
                const selected = svc.id === selectedServiceId;
                return (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => setSelectedServiceId(svc.id)}
                    className={`flex w-full items-center justify-between rounded-xl border p-4 text-left transition ${
                      selected
                        ? "border-indigo-500 bg-indigo-500/10 ring-1 ring-indigo-500"
                        : "border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700"
                    }`}
                  >
                    <div>
                      <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {svc.name}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                        {svc.durationMin} min ·{" "}
                        {locale === "es" ? "Anticipo:" : "Deposit:"}{" "}
                        {formatCents(svc.depositCents)}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      {formatCents(svc.priceCents)}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={!selectedServiceId}
              onClick={() => setStep(2)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
            >
              <span>
                {locale === "es"
                  ? "Continuar a Horarios"
                  : "Continue to Time Slots"}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </section>
        ) : null}

        {/* STEP 2: Choose Staff & Date/Time Slot */}
        {step === 2 ? (
          <section className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
                  {locale === "es"
                    ? "2. Profesional y Horario"
                    : "2. Professional & Time"}
                </h1>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {selectedService?.name} · {selectedService?.durationMin} min
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-600 dark:border-zinc-800 dark:text-zinc-300"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {locale === "es" ? "Atrás" : "Back"}
              </button>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                {locale === "es"
                  ? "Elige tu profesional"
                  : "Choose your professional"}
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                {staff.map((member) => {
                  const selected = member.id === selectedStaffId;
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => {
                        setSelectedStaffId(member.id);
                        setSelectedStartIso("");
                      }}
                      className={`rounded-xl border p-3 text-left transition ${
                        selected
                          ? "border-indigo-500 bg-indigo-500/10"
                          : "border-zinc-200 dark:border-zinc-800"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: member.color }}
                        />
                        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {member.name}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-zinc-500">
                        {member.roleTitle}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                {locale === "es" ? "Selecciona el día" : "Pick a date"}
              </p>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {dateChoices.map((dateStr) => {
                  const active = dateStr === selectedDate;
                  return (
                    <button
                      key={dateStr}
                      type="button"
                      onClick={() => {
                        setSelectedDate(dateStr);
                        setSelectedStartIso("");
                      }}
                      className={`rounded-xl border px-2 py-2 text-center text-xs font-medium transition ${
                        active
                          ? "border-indigo-500 bg-indigo-600 text-white"
                          : "border-zinc-200 text-zinc-700 hover:border-indigo-400 dark:border-zinc-800 dark:text-zinc-300"
                      }`}
                    >
                      {formatUtcDateLabel(dateStr, locale)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                <Clock className="h-3.5 w-3.5 text-indigo-500" />
                {locale === "es"
                  ? "Horarios disponibles (UTC)"
                  : "Available time slots (UTC)"}
              </p>
              {slotsQuery.isLoading ? (
                <div className="flex items-center gap-2 py-6 text-xs text-zinc-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {locale === "es"
                    ? "Buscando espacios libres..."
                    : "Checking real-time availability..."}
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {(slotsQuery.data?.slots ?? []).map((slot) => (
                    <button
                      key={slot.startIso}
                      type="button"
                      disabled={!slot.available}
                      onClick={() => setSelectedStartIso(slot.startIso)}
                      className={`rounded-xl border px-2.5 py-2 font-mono text-xs font-semibold transition ${
                        !slot.available
                          ? "cursor-not-allowed border-zinc-200/60 bg-zinc-100 text-zinc-400 line-through dark:border-zinc-800/60 dark:bg-zinc-900/50 dark:text-zinc-600"
                          : selectedStartIso === slot.startIso
                            ? "border-indigo-500 bg-indigo-600 text-white shadow-sm"
                            : "border-zinc-200 bg-white text-zinc-800 hover:border-indigo-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                      }`}
                    >
                      {slot.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!selectedStartIso}
              onClick={() => setStep(3)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
            >
              <span>
                {locale === "es"
                  ? "Continuar a tus Datos"
                  : "Continue to Your Info"}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </section>
        ) : null}

        {/* STEP 3: Enter Name & WhatsApp */}
        {step === 3 ? (
          <section className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
                  {locale === "es"
                    ? "3. Confirma tu Reserva"
                    : "3. Confirm Your Booking"}
                </h1>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {locale === "es"
                    ? "Recibirás tu invitación .ics y recordatorio por WhatsApp."
                    : "You'll get an instant .ics invite & WhatsApp reminder."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-600 dark:border-zinc-800 dark:text-zinc-300"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {locale === "es" ? "Atrás" : "Back"}
              </button>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs dark:border-zinc-800 dark:bg-zinc-900/70">
              <div className="flex items-center justify-between font-semibold text-zinc-900 dark:text-zinc-100">
                <span>{selectedService?.name}</span>
                <span className="font-mono">
                  {formatCents(selectedService?.priceCents ?? 0)}
                </span>
              </div>
              <p className="mt-1 flex items-center gap-2 text-zinc-600 dark:text-zinc-400">
                <UserCheck className="h-3.5 w-3.5 text-indigo-500" />
                <span>
                  {selectedStaff?.name} ·{" "}
                  {formatUtcDateLabel(selectedDate, locale)} ·{" "}
                  <strong className="font-mono">
                    {formatTimeHm(selectedStartIso)} UTC
                  </strong>
                </span>
              </p>
            </div>

            <form onSubmit={handleConfirmBooking} className="space-y-4">
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                {locale === "es" ? "Tu Nombre Completo" : "Your Full Name"}
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Ej. Diego Morales"
                  required
                  minLength={2}
                  className="mt-1.5 w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </label>

              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                {locale === "es" ? "Número de WhatsApp" : "WhatsApp Number"}
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+525512345678"
                  required
                  minLength={7}
                  className="mt-1.5 w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 font-mono text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </label>

              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                {locale === "es" ? "Notas (opcional)" : "Notes (optional)"}
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={
                    locale === "es"
                      ? "Ej. Corte clásico con navaja"
                      : "E.g. Classic cut with razor finish"
                  }
                  className="mt-1.5 w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </label>

              {errorMsg ? (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-500"
                >
                  {errorMsg}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CalendarCheck2 className="h-4 w-4" />
                )}
                <span>
                  {locale === "es"
                    ? "Reservar Cita Ahora"
                    : "Confirm Booking Now"}
                </span>
              </button>
            </form>
          </section>
        ) : null}

        {/* STEP 4: Instant Confirmation */}
        {step === 4 && confirmation ? (
          <section className="space-y-5 rounded-2xl border border-emerald-500/40 bg-white p-6 text-center shadow-sm dark:bg-zinc-950">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
              <CheckCircle2 className="h-7 w-7" />
            </div>

            <div>
              <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
                {locale === "es"
                  ? "¡Tu cita está reservada!"
                  : "Your appointment is booked!"}
              </h1>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Ref:{" "}
                <span className="font-mono font-semibold text-zinc-700 dark:text-zinc-300">
                  {confirmation.appointment.id}
                </span>
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-left text-xs dark:border-zinc-800 dark:bg-zinc-900">
              <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                {confirmation.appointment.serviceName} ·{" "}
                {formatCents(confirmation.appointment.servicePriceCents)}
              </p>
              <p className="mt-1 text-zinc-600 dark:text-zinc-400">
                {confirmation.appointment.staffName} ·{" "}
                {formatUtcDateLabel(
                  confirmation.appointment.startIso.slice(0, 10),
                  locale,
                )}{" "}
                ·{" "}
                <span className="font-mono font-semibold">
                  {formatTimeHm(confirmation.appointment.startIso)}–
                  {formatTimeHm(confirmation.appointment.endIso)} UTC
                </span>
              </p>
              <p className="mt-1 text-zinc-500">
                {confirmation.appointment.customerName} (
                {confirmation.appointment.customerPhone})
              </p>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <a
                href={confirmation.icsUrl}
                download
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-zinc-300 px-4 py-2.5 text-xs font-semibold text-zinc-800 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-900"
              >
                <Download className="h-4 w-4" />
                <span>
                  {locale === "es"
                    ? "Descargar .ics (Calendario)"
                    : "Download .ics Calendar"}
                </span>
              </a>

              <a
                href={confirmation.whatsappReminderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
              >
                <MessageCircle className="h-4 w-4" />
                <span>
                  {locale === "es"
                    ? "Confirmar por WhatsApp"
                    : "Confirm via WhatsApp"}
                </span>
              </a>
            </div>

            <button
              type="button"
              onClick={resetBooking}
              className="text-xs font-medium text-indigo-500 hover:underline"
            >
              {locale === "es"
                ? "Reservar otra cita"
                : "Book another appointment"}
            </button>
          </section>
        ) : null}
      </main>
    </div>
  );
}
