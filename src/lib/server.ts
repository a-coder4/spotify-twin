import { createHash, randomBytes } from "node:crypto";
import { NextResponse, after } from "next/server";
import { ZodError, type ZodType } from "zod";
import { store, type Session } from "./store";

const COOKIE = "twin_session";
const SESSION_SECONDS = 60 * 60 * 24 * 365;
/** An alert may sit unread for weeks; a link someone has just asked for should not. */
const LINK_SECONDS = {
  alert: 60 * 60 * 24 * 30,
  return: 60 * 60,
  remove: 60 * 60,
};
type LinkKind = keyof typeof LINK_SECONDS;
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
      "spotifindmytwin API error:",
      error instanceof Error ? error.message : "Unknown error",
    );
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
}
/** Vercel, like a proxy you configure yourself, sets the forwarded headers rather than passing a visitor's along. */
const behindProxy = () =>
  process.env.TRUST_PROXY === "true" || !!process.env.VERCEL;
/** The origin this site answers to. Derived from the Host header unless APP_ORIGIN pins it. */
export function appOrigin(request: Request) {
  if (process.env.APP_ORIGIN) return process.env.APP_ORIGIN.replace(/\/+$/, "");
  const url = new URL(request.url);
  // Behind a proxy the request reaches this server over plain HTTP.
  const scheme =
    behindProxy() &&
    request.headers.get("x-forwarded-proto")?.split(",")[0].trim();
  return `${scheme === "https" || scheme === "http" ? `${scheme}:` : url.protocol}//${request.headers.get("host") || url.host}`;
}
export function checkOrigin(request: Request) {
  const allowed = appOrigin(request);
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
  if (declared > limit) throw new ApiError(413, "The request is too large.");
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
/** Counts one attempt against `key`; false once `limit` is used up for the window. */
export function allow(key: string, limit: number, seconds: number) {
  return store().hit(hash(key), limit, seconds);
}
/** Hands back one attempt that `allow` counted but which came to nothing. */
export function refund(key: string) {
  return store().release(hash(key));
}
export async function rateLimit(key: string, limit: number, seconds: number) {
  if (!(await allow(key, limit, seconds)))
    throw new ApiError(
      429,
      "Too many attempts. Please wait a little before trying again.",
    );
}
export function clientIp(request: Request) {
  // Only believed behind a proxy that replaces, rather than appends to, this header.
  return behindProxy()
    ? request.headers
        .get("x-forwarded-for")
        ?.split(",")[0]
        ?.trim()
        .slice(0, 80) || "shared"
    : "shared";
}
/**
 * Runs `task` once the response has gone, so the visitor neither waits for it
 * nor learns anything from how long it took.
 */
export async function later(task: () => Promise<unknown>) {
  const safely = () =>
    task().catch((error) =>
      console.error(
        "spotifindmytwin background task failed:",
        error instanceof Error ? error.message : "Unknown error",
      ),
    );
  try {
    after(safely);
  } catch {
    // Called outside a Next.js request, as the tests do: there is no "after".
    await safely();
  }
}

function sessionToken(request: Request) {
  const value = request.headers
    .get("cookie")
    ?.split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
  return value && /^[a-f0-9]{64}$/.test(value) ? value : null;
}
async function liveSession(token: string): Promise<Session | null> {
  const session = await store().session(hash(token));
  return session && session.expiresAt > Date.now() ? session : null;
}
/** The listener this browser submitted as, if its session cookie is still good. */
export async function currentListener(
  request: Request,
): Promise<string | null> {
  const token = sessionToken(request);
  const session = token ? await liveSession(token) : null;
  return session?.kind === "device" ? session.listenerId : null;
}
export async function requireListener(request: Request): Promise<string> {
  const id = await currentListener(request);
  if (!id)
    throw new ApiError(
      401,
      "Send your answers first, then we can save this for you.",
    );
  return id;
}
function cookieSettings() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
  };
}
/** Ties this browser to a listener. Only a hash of the cookie is stored. */
export async function startSession(response: NextResponse, listenerId: string) {
  const token = randomBytes(32).toString("hex");
  await store().putSession(hash(token), {
    listenerId,
    kind: "device",
    expiresAt: Date.now() + SESSION_SECONDS * 1000,
  });
  response.cookies.set(COOKIE, token, {
    ...cookieSettings(),
    maxAge: SESSION_SECONDS,
  });
  return response;
}
export function endSession(response: NextResponse) {
  response.cookies.set(COOKIE, "", { ...cookieSettings(), maxAge: 0 });
  return response;
}
/**
 * A token for a link sent by email. Email is often opened in a different
 * browser from the one that filled in the form, so the link has to carry access.
 */
export async function createLink(listenerId: string, kind: LinkKind) {
  const token = randomBytes(16).toString("hex");
  const listener = await store().get(listenerId);
  if (!listener?.email)
    throw new ApiError(404, "These answers no longer have an email address.");
  await store().putSession(hash(token), {
    listenerId,
    kind,
    email: listener.email,
    expiresAt: Date.now() + LINK_SECONDS[kind] * 1000,
  });
  return token;
}
export function revokeLink(token: string) {
  return store().dropSession(hash(token));
}
/** Stays valid until it expires: mail scanners open links before people do. */
export async function listenerForLink(token: string) {
  if (!/^[a-f0-9]{32}$/.test(token)) return null;
  const session = await liveSession(token);
  if (!session || session.kind === "device") return null;
  const listener = await store().get(session.listenerId);
  if (!listener || (session.email && session.email !== listener.email))
    return null;
  return {
    listenerId: session.listenerId,
    kind: session.kind,
    email: session.email,
  };
}
