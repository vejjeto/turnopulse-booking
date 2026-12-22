import type { DatabaseSync } from "node:sqlite";
import { getSqlite } from "./index";
import { runMigrations } from "./migrate";
import { seedDatabase } from "./seed";

const readyInstances = new WeakSet<DatabaseSync>();

export function ensureDatabaseReady(sqlite: DatabaseSync = getSqlite()): void {
  if (readyInstances.has(sqlite)) {
    return;
  }
  runMigrations(sqlite);
  const row = sqlite.prepare("SELECT COUNT(*) AS count FROM businesses").get();
  if (Number(row?.count ?? 0) === 0) {
    seedDatabase(sqlite);
  }
  readyInstances.add(sqlite);
}
