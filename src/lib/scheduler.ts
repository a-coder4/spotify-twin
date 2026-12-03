import { timingSafeEqual } from "node:crypto";
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import { linkOrigin } from "./email";

const ISSUER = "https://token.actions.githubusercontent.com";
const githubKeys = createRemoteJWKSet(new URL(`${ISSUER}/.well-known/jwks`));
/** Pin the immutable repository/owner IDs as well as branch and workflow. */
export function trustedWorkflow(payload: JWTPayload) {
  return (
    payload.repository_id === "1481492971" &&
    payload.repository_owner_id === "83146873" &&
    payload.repository === "a-coder4/spotify-twin" &&
    payload.ref === "refs/heads/main" &&
    payload.workflow_ref ===
      "a-coder4/spotify-twin/.github/workflows/retry-alerts.yml@refs/heads/main" &&
    ["schedule", "workflow_dispatch"].includes(String(payload.event_name))
  );
}
export async function authorizedScheduler(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const actual = Buffer.from(header),
      expected = Buffer.from(`Bearer ${secret}`);
    if (actual.length === expected.length && timingSafeEqual(actual, expected))
      return true;
  }
  const audience = linkOrigin();
  if (!audience || !header.startsWith("Bearer ") || header.length > 16_384)
    return false;
  try {
    const { payload } = await jwtVerify(header.slice(7), githubKeys, {
      issuer: ISSUER,
      audience,
      algorithms: ["RS256"],
      maxTokenAge: "10m",
    });
    return trustedWorkflow(payload);
  } catch {
    return false;
  }
}
