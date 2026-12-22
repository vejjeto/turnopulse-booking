import type { DatabaseSync } from "node:sqlite";
import { getSqlite } from "./index";

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS businesses (
  id TEXT PRIMARY KEY NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'America/Mexico_City',
  whatsapp_number TEXT NOT NULL,
  accent_color TEXT NOT NULL DEFAULT '#6366f1',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS services (
  id TEXT PRIMARY KEY NOT NULL,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  duration_min INTEGER NOT NULL CHECK (duration_min >= 10 AND duration_min <= 480),
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  deposit_cents INTEGER NOT NULL DEFAULT 0 CHECK (deposit_cents >= 0),
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS staff_members (
  id TEXT PRIMARY KEY NOT NULL,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role_title TEXT NOT NULL,
  work_start_hour INTEGER NOT NULL DEFAULT 9 CHECK (work_start_hour >= 0 AND work_start_hour <= 23),
  work_end_hour INTEGER NOT NULL DEFAULT 19 CHECK (work_end_hour >= 1 AND work_end_hour <= 24 AND work_end_hour > work_start_hour),
  color TEXT NOT NULL DEFAULT '#6366f1'
);

CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY NOT NULL,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  service_id TEXT NOT NULL REFERENCES services(id) ON DELETE RESTRICT,
  staff_id TEXT NOT NULL REFERENCES staff_members(id) ON DELETE RESTRICT,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  start_iso TEXT NOT NULL,
  end_iso TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'completed', 'no_show', 'cancelled')),
  deposit_paid_cents INTEGER NOT NULL DEFAULT 0 CHECK (deposit_paid_cents >= 0),
  reminder_sent_at TEXT,
  notes TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_services_business ON services(business_id);
CREATE INDEX IF NOT EXISTS idx_staff_business ON staff_members(business_id);
CREATE INDEX IF NOT EXISTS idx_appointments_business_start ON appointments(business_id, start_iso);
CREATE INDEX IF NOT EXISTS idx_appointments_staff_start ON appointments(staff_id, start_iso);

CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_slot
  ON appointments(staff_id, start_iso)
  WHERE status IN ('pending', 'confirmed', 'completed');
`;

export function runMigrations(sqlite: DatabaseSync = getSqlite()): void {
  sqlite.exec(SCHEMA_SQL);
}

const isCli =
  typeof process !== "undefined" &&
  process.argv[1] !== undefined &&
  process.argv[1].endsWith("migrate.ts");

if (isCli) {
  runMigrations();
  console.info("[TurnoPulse] Database migrations applied successfully.");
}
