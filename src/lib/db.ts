import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { emptyProfile, type Profile } from "./types";

// This is mutable runtime data, never a source dependency to trace into a deployment.
export const dataDirectory = path.resolve(
  /* turbopackIgnore: true */ process.env.DATA_DIR ||
    path.join(process.cwd(), "data"),
);
export const uploadsDirectory = path.join(dataDirectory, "uploads");
type DatabaseGlobal = typeof globalThis & {
  twinDatabase?: DatabaseSync;
  twinDatabasePath?: string;
};
const globalDatabase = globalThis as DatabaseGlobal;

export function database() {
  const databasePath = path.join(dataDirectory, "twins.sqlite");
  if (
    !globalDatabase.twinDatabase ||
    globalDatabase.twinDatabasePath !== databasePath
  ) {
    mkdirSync(uploadsDirectory, { recursive: true });
    const db = new DatabaseSync(databasePath);
    db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
        profile TEXT NOT NULL, created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
      CREATE TABLE IF NOT EXISTS uploads (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL, size INTEGER NOT NULL, created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS uploads_user ON uploads(user_id);
      CREATE TABLE IF NOT EXISTS rate_limits (
        key TEXT PRIMARY KEY, count INTEGER NOT NULL, resets_at INTEGER NOT NULL
      );
    `);
    globalDatabase.twinDatabase = db;
    globalDatabase.twinDatabasePath = databasePath;
  }
  return globalDatabase.twinDatabase;
}

export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  profile: string;
  created_at: string;
}
export interface UploadRow {
  id: string;
  user_id: string;
  name: string;
  size: number;
  created_at: string;
}
export function getUser(id: string) {
  return database()
    .prepare("SELECT * FROM users WHERE id = ?")
    .get(id) as unknown as UserRow | undefined;
}
export function getProfile(id: string): Profile | null {
  const row = getUser(id);
  return row ? (JSON.parse(row.profile) as Profile) : null;
}
export function makeProfile(id: string, name: string): Profile {
  const now = new Date().toISOString();
  return {
    ...emptyProfile,
    twinClues: { ...emptyProfile.twinClues },
    id,
    name,
    createdAt: now,
    updatedAt: now,
  };
}
