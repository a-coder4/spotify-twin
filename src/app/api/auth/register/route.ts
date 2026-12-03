import { randomUUID } from "node:crypto";
import { database, makeProfile } from "@/lib/db";
import {
  ApiError,
  clientIp,
  endpoint,
  json,
  parseJson,
  passwordHash,
  rateLimit,
  signIn,
  userByEmail,
} from "@/lib/server";
import { registerSchema } from "@/lib/validation";
export const runtime = "nodejs";
export async function POST(request: Request) {
  return endpoint(async () => {
    const input = await parseJson(request, registerSchema);
    rateLimit(`register:${clientIp(request)}`, 12, 3600);
    if (userByEmail(input.email))
      throw new ApiError(
        409,
        "An account already uses that email. Try signing in.",
      );
    const id = randomUUID();
    const password = await passwordHash(input.password);
    const profile = makeProfile(id, input.name);
    try {
      database()
        .prepare(
          "INSERT INTO users (id,email,password_hash,profile,created_at) VALUES (?,?,?,?,?)",
        )
        .run(
          id,
          input.email,
          password,
          JSON.stringify(profile),
          profile.createdAt,
        );
    } catch (error) {
      if (userByEmail(input.email))
        throw new ApiError(
          409,
          "An account already uses that email. Try signing in.",
        );
      throw error;
    }
    return signIn(json({ user: { id, email: input.email } }, 201), id);
  });
}
