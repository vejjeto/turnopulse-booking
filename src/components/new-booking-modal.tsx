"use client";

import { formatCents, todayUtcIsoDate } from "@/core/format";
import type { TimeSlot } from "@/core/slots";
import type { Service, StaffMember } from "@/db/schema";
import * as Dialog from "@radix-ui/react-dialog";
import { useQuery } from "@tanstack/react-query";
import { CalendarPlus, Loader2, X } from "lucide-react";
import { useState } from "react";
import { useUiStore } from "./providers";

interface NewBookingModalProps {
  businessSlug: string;
  services: Service[];
  staff: StaffMember[];
  onCreated: () => void;
}

export function NewBookingModal({
  businessSlug,
  services,
  staff,
  onCreated,
}: NewBookingModalProps) {
  const locale = useUiStore((s) => s.locale);
  const [open, setOpen] = useState(false);
  const [serviceId, setServiceId] = useState(services[0]?.id ?? "");
  const [staffId, setStaffId] = useState(staff[0]?.id ?? "");
  const [date, setDate] = useState(todayUtcIsoDate());
  const [selectedStartIso, setSelectedStartIso] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("+5255");
  const [markDepositPaid, setMarkDepositPaid] = useState(true);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedService = services.find((s) => s.id === serviceId);

  const slotsQuery = useQuery<{ availableSlots: TimeSlot[] }>({
    queryKey: ["slots", businessSlug, staffId, serviceId, date],
    enabled: open && Boolean(staffId && serviceId && date),
    queryFn: async () => {
      const qs = new URLSearchParams({
        slug: businessSlug,
        staffId,
        serviceId,
        date,
      });
      const res = await fetch(`/api/slots?${qs.toString()}`);
      if (!res.ok) throw new Error("Unable to load slots");
      return res.json();
    },
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    if (!selectedStartIso) {
      setErrorMsg(
        locale === "es"
          ? "Selecciona un horario disponible."
          : "Select an available time slot.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessSlug,
          serviceId,
          staffId,
          customerName,
          customerPhone,
          startIso: selectedStartIso,
          depositPaidCents: markDepositPaid
            ? (selectedService?.depositCents ?? 0)
            : 0,
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.detail || "Booking failed.");
        return;
      }
      setCustomerName("");
      setCustomerPhone("+5255");
      setNotes("");
      setSelectedStartIso("");
      setOpen(false);
      onCreated();
    } catch {
      setErrorMsg(
        locale === "es"
          ? "Error de red al guardar la cita."
          : "Network error while saving booking.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-500/20 transition hover:bg-indigo-500"
        >
          <CalendarPlus className="h-4 w-4" />
          <span>{locale === "es" ? "Nueva Cita" : "Quick Booking"}</span>
        </button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[92vw] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex items-center justify-between">
            <Dialog.Title className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              {locale === "es" ? "Agendar Nueva Cita" : "Create Quick Booking"}
            </Dialog.Title>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close"
                className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>
          <Dialog.Description className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {locale === "es"
              ? "Reserva atómica con protección anti-solapamiento en tiempo real."
              : "Atomic booking with real-time zero double-booking lock."}
          </Dialog.Description>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                {locale === "es" ? "Servicio" : "Service"}
                <select
                  value={serviceId}
                  onChange={(e) => {
                    setServiceId(e.target.value);
                    setSelectedStartIso("");
                  }}
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                >
                  {services.map((svc) => (
                    <option key={svc.id} value={svc.id}>
                      {svc.name} ({svc.durationMin}m ·{" "}
                      {formatCents(svc.priceCents)})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                {locale === "es" ? "Profesional" : "Staff Member"}
                <select
                  value={staffId}
                  onChange={(e) => {
                    setStaffId(e.target.value);
                    setSelectedStartIso("");
                  }}
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                >
                  {staff.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              {locale === "es" ? "Fecha" : "Date"}
              <input
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setSelectedStartIso("");
                }}
                className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                required
              />
            </label>

            <div>
              <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                {locale === "es"
                  ? "Horario Disponible (UTC)"
                  : "Available Time Slots (UTC)"}
              </span>
              {slotsQuery.isLoading ? (
                <div className="mt-2 flex items-center gap-2 text-xs text-zinc-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {locale === "es"
                    ? "Calculando espacios..."
                    : "Loading slots..."}
                </div>
              ) : (
                <div className="mt-2 grid max-h-36 grid-cols-4 gap-1.5 overflow-y-auto pr-1">
                  {(slotsQuery.data?.availableSlots ?? []).map((slot) => (
                    <button
                      key={slot.startIso}
                      type="button"
                      onClick={() => setSelectedStartIso(slot.startIso)}
                      className={`rounded-lg border px-2 py-1.5 font-mono text-xs font-medium transition ${
                        selectedStartIso === slot.startIso
                          ? "border-indigo-500 bg-indigo-600 text-white"
                          : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-indigo-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                      }`}
                    >
                      {slot.label}
                    </button>
                  ))}
                  {slotsQuery.data &&
                  slotsQuery.data.availableSlots.length === 0 ? (
                    <p className="col-span-4 text-xs text-amber-500">
                      {locale === "es"
                        ? "No quedan horarios libres este día."
                        : "No open slots left for this day."}
                    </p>
                  ) : null}
                </div>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                {locale === "es" ? "Nombre del Cliente" : "Customer Name"}
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Ej. Luis Ramírez"
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  required
                  minLength={2}
                />
              </label>

              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                WhatsApp
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+525512345678"
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  required
                  minLength={7}
                />
              </label>
            </div>

            <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={markDepositPaid}
                onChange={(e) => setMarkDepositPaid(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 text-indigo-600"
              />
              <span>
                {locale === "es"
                  ? `Anticipo pagado (${formatCents(selectedService?.depositCents ?? 0)}) — confirma automáticamente`
                  : `Deposit paid (${formatCents(selectedService?.depositCents ?? 0)}) — auto-confirm`}
              </span>
            </label>

            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              {locale === "es" ? "Notas (opcional)" : "Notes (optional)"}
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  locale === "es"
                    ? "Preferencias de estilo..."
                    : "Style notes..."
                }
                className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </label>

            {errorMsg ? (
              <div
                role="alert"
                className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-500"
              >
                {errorMsg}
              </div>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="rounded-lg border border-zinc-300 px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900"
                >
                  {locale === "es" ? "Cancelar" : "Cancel"}
                </button>
              </Dialog.Close>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : null}
                <span>{locale === "es" ? "Guardar Cita" : "Save Booking"}</span>
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
