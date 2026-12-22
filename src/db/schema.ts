import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const APPOINTMENT_STATUSES = [
  "pending",
  "confirmed",
  "completed",
  "no_show",
  "cancelled",
] as const;

export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const ACTIVE_APPOINTMENT_STATUSES: readonly AppointmentStatus[] = [
  "pending",
  "confirmed",
  "completed",
];

export const businesses = sqliteTable("businesses", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  timezone: text("timezone").notNull().default("America/Mexico_City"),
  whatsappNumber: text("whatsapp_number").notNull(),
  accentColor: text("accent_color").notNull().default("#6366f1"),
  createdAt: text("created_at").notNull(),
});

export const services = sqliteTable("services", {
  id: text("id").primaryKey(),
  businessId: text("business_id")
    .notNull()
    .references(() => businesses.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  durationMin: integer("duration_min").notNull(),
  priceCents: integer("price_cents").notNull(),
  depositCents: integer("deposit_cents").notNull().default(0),
  isActive: integer("is_active").notNull().default(1),
});

export const staffMembers = sqliteTable("staff_members", {
  id: text("id").primaryKey(),
  businessId: text("business_id")
    .notNull()
    .references(() => businesses.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  roleTitle: text("role_title").notNull(),
  workStartHour: integer("work_start_hour").notNull().default(9),
  workEndHour: integer("work_end_hour").notNull().default(19),
  color: text("color").notNull().default("#6366f1"),
});

export const appointments = sqliteTable("appointments", {
  id: text("id").primaryKey(),
  businessId: text("business_id")
    .notNull()
    .references(() => businesses.id, { onDelete: "cascade" }),
  serviceId: text("service_id")
    .notNull()
    .references(() => services.id, { onDelete: "restrict" }),
  staffId: text("staff_id")
    .notNull()
    .references(() => staffMembers.id, { onDelete: "restrict" }),
  customerName: text("customer_name").notNull(),
  customerPhone: text("customer_phone").notNull(),
  startIso: text("start_iso").notNull(),
  endIso: text("end_iso").notNull(),
  status: text("status")
    .$type<AppointmentStatus>()
    .notNull()
    .default("pending"),
  depositPaidCents: integer("deposit_paid_cents").notNull().default(0),
  reminderSentAt: text("reminder_sent_at"),
  notes: text("notes"),
  createdAt: text("created_at").notNull(),
});

export type Business = typeof businesses.$inferSelect;
export type Service = typeof services.$inferSelect;
export type StaffMember = typeof staffMembers.$inferSelect;
export type Appointment = typeof appointments.$inferSelect;
