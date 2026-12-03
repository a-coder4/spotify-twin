import {
  createHash,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { database, type UserRow } from "./db";
import type { User } from "./types";

const scrypt = promisify(scryptCallback);
const COOKIE = "twin_session";
const SESSION_SECONDS = 60 * 60 * 24 * 30;
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function json(value: unknown, status = 200) {
  return NextResponse.json(value, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
export async function endpoint(action: () => Promise<Response> | Response) {
  try {
    return await action();
  } catch (error) {
    if (error instanceof ApiError)
      return json({ error: error.message }, error.status);
    if (error instanceof ZodError)
      return json(
        {
          error:
            error.issues[0]?.message || "Check the information you entered.",
          fields: error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
          })),
        },
        400,
      );
    console.error(
      "Spotify Twin API error:",
      error instanceof Error ? error.message : "Unknown error",
    );
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
}
export function checkOrigin(request: Request) {
  const url = new URL(request.url);
  const allowed =
    process.env.APP_ORIGIN ||
    `${url.protocol}//${request.headers.get("host") || url.host}`;
  let origin = request.headers.get("origin");
  if (!origin && request.headers.get("referer")) {
    try {
      origin = new URL(request.headers.get("referer")!).origin;
    } catch {
      /* Invalid referers remain untrusted. */
    }
  }
  if (!origin || origin !== allowed)
    throw new ApiError(
      403,
      "This request did not come from this site. Reload the page and try again.",
    );
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site")
    throw new ApiError(403, "Cross-site requests are not allowed.");
}
export async function readBody(
  request: Request,
  limit = 32768,
): Promise<Buffer> {
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > limit)
    throw new ApiError(
      413,
      "This upload is too large. Choose an image smaller than 8 MB.",
    );
  const reader = request.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new ApiError(413, "The request is too large.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks);
}
export async function parseJson<T>(
  request: Request,
  schema: ZodType<T>,
): Promise<T> {
  checkOrigin(request);
  if (!request.headers.get("content-type")?.includes("application/json"))
    throw new ApiError(415, "Send this request as JSON.");
  const body = await readBody(request);
  let value: unknown;
  try {
    value = JSON.parse(body.toString("utf8"));
  } catch {
    throw new ApiError(400, "The request could not be read. Please try again.");
  }
  return schema.parse(value);
}
export const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export function rateLimit(key: string, limit: number, seconds: number) {
  const db = database();
  const now = Date.now();
  const id = hash(key);
  db.prepare("DELETE FROM rate_limits WHERE resets_at < ?").run(now);
  const row = db
    .prepare("SELECT count, resets_at FROM rate_limits WHERE key = ?")
    .get(id) as { count: number; resets_at: number } | undefined;
  if (row && row.count >= limit)
    throw new ApiError(
      429,
      "Too many attempts. Please wait a little before trying again.",
    );
  db.prepare(
    "INSERT INTO rate_limits (key,count,resets_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count = count + 1",
  ).run(id, now + seconds * 1000);
}
export function clientIp(request: Request) {
  // Enable only behind a proxy that replaces, rather than appends, this header.
  return process.env.TRUST_PROXY === "true"
    ? request.headers
        .get("x-forwarded-for")
        ?.split(",")[0]
        ?.trim()
        .slice(0, 80) || "shared"
    : "shared";
}
export async function passwordHash(password: string) {
  const salt = randomBytes(24).toString("hex");
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString("hex")}`;
}
export async function verifyPassword(password: string, encoded: string) {
  const [salt, stored] = encoded.split(":");
  if (!salt || !stored) return false;
  const actual = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(stored, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export function sessionToken(request: Request) {
  const value = request.headers
    .get("cookie")
    ?.split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
  return value && /^[a-f0-9]{64}$/.test(value) ? value : null;
}
export function currentUser(request: Request): User | null {
  const token = sessionToken(request);
  if (!token) return null;
  const row = database()
    .prepare(
      "SELECT users.id, users.email FROM sessions JOIN users ON sessions.user_id = users.id WHERE sessions.token_hash = ? AND sessions.expires_at > ?",
    )
    .get(hash(token), Date.now()) as unknown as User | undefined;
  return row || null;
}
export function requireUser(request: Request): User {
  const user = currentUser(request);
  if (!user) throw new ApiError(401, "Sign in to continue.");
  return user;
}
function cookieSettings() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
  };
}
export function signIn(response: NextResponse, userId: string) {
  const token = randomBytes(32).toString("hex");
  database()
    .prepare("DELETE FROM sessions WHERE expires_at <= ?")
    .run(Date.now());
  database()
    .prepare(
      "INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)",
    )
    .run(hash(token), userId, Date.now() + SESSION_SECONDS * 1000);
  response.cookies.set(COOKIE, token, {
    ...cookieSettings(),
    maxAge: SESSION_SECONDS,
  });
  return response;
}
export function signOut(request: Request, response: NextResponse) {
  const token = sessionToken(request);
  if (token)
    database()
      .prepare("DELETE FROM sessions WHERE token_hash = ?")
      .run(hash(token));
  response.cookies.set(COOKIE, "", { ...cookieSettings(), maxAge: 0 });
  return response;
}
export function userByEmail(email: string) {
  return database()
    .prepare("SELECT * FROM users WHERE email = ?")
    .get(email) as unknown as UserRow | undefined;
}
