import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { loadEnv } from "@/lib/env";
import { type SqliteRemoteDatabase, drizzle } from "drizzle-orm/sqlite-proxy";
import * as schema from "./schema";

export type AppDatabase = SqliteRemoteDatabase<typeof schema>;

let sqliteInstance: DatabaseSync | null = null;
let dbInstance: AppDatabase | null = null;
let currentLocation: string | null = null;

export function resolveSqliteLocation(rawUrl?: string): string {
  const url = (rawUrl ?? loadEnv().DATABASE_URL).trim();
  if (/^postgres(ql)?:\/\//i.test(url)) {
    throw new Error(
      "TurnoPulse Booking uses embedded SQLite (node:sqlite). PostgreSQL URLs are not supported; set DATABASE_URL=file:./data/turnopulse.db",
    );
  }
  if (url === ":memory:" || url === "file::memory:") {
    return ":memory:";
  }
  const cleaned = url.startsWith("file:") ? url.slice("file:".length) : url;
  return path.isAbsolute(cleaned)
    ? cleaned
    : path.resolve(process.cwd(), cleaned);
}

function normalizeParam(value: unknown): SQLInputValue {
  if (value === null || value === undefined) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "bigint" ||
    value instanceof Uint8Array
  ) {
    return value;
  }
  return String(value);
}

export function createSqliteConnection(location: string): DatabaseSync {
  if (location !== ":memory:") {
    mkdirSync(path.dirname(location), { recursive: true });
  }
  const sqlite = new DatabaseSync(location);
  sqlite.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    PRAGMA synchronous = NORMAL;
  `);
  return sqlite;
}

export function wrapSqliteWithDrizzle(sqlite: DatabaseSync): AppDatabase {
  return drizzle(
    async (sqlStr, params, method) => {
      const bound = params.map(normalizeParam);
      const stmt = sqlite.prepare(sqlStr);
      if (method === "run") {
        stmt.run(...bound);
        return { rows: [] };
      }
      stmt.setReturnArrays(true);
      if (method === "get") {
        const row = stmt.get(...bound) as unknown as unknown[] | undefined;
        return { rows: row as unknown as unknown[][] };
      }
      const rows = stmt.all(...bound) as unknown as unknown[][];
      return { rows };
    },
    { schema },
  );
}

export function getSqlite(): DatabaseSync {
  const targetLocation = resolveSqliteLocation();
  if (sqliteInstance && currentLocation === targetLocation) {
    return sqliteInstance;
  }
  if (sqliteInstance) {
    try {
      sqliteInstance.close();
    } catch {
      // ignore already-closed handle
    }
  }
  sqliteInstance = createSqliteConnection(targetLocation);
  dbInstance = wrapSqliteWithDrizzle(sqliteInstance);
  currentLocation = targetLocation;
  return sqliteInstance;
}

export function getDb(): AppDatabase {
  getSqlite();
  return dbInstance!;
}

export function closeDb(): void {
  if (sqliteInstance) {
    try {
      sqliteInstance.close();
    } catch {
      // ignore
    }
  }
  sqliteInstance = null;
  dbInstance = null;
  currentLocation = null;
}

export function isDatabaseHealthy(): boolean {
  try {
    const row = getSqlite().prepare("SELECT 1 AS ok").get();
    return row?.ok === 1;
  } catch {
    return false;
  }
}
