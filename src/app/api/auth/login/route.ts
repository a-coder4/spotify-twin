import {
  ApiError,
  clientIp,
  endpoint,
  json,
  parseJson,
  rateLimit,
  signIn,
  userByEmail,
  verifyPassword,
} from "@/lib/server";
import { loginSchema } from "@/lib/validation";
export const runtime = "nodejs";
export async function POST(request: Request) {
  return endpoint(async () => {
    const input = await parseJson(request, loginSchema);
    rateLimit(`login-email:${input.email}`, 12, 900);
    rateLimit(`login-ip:${clientIp(request)}`, 60, 900);
    const user = userByEmail(input.email);
    const valid = await verifyPassword(
      input.password,
      user?.password_hash || `${"0".repeat(48)}:${"0".repeat(128)}`,
    );
    if (!user || !valid)
      throw new ApiError(401, "The email or password is incorrect.");
    return signIn(json({ user: { id: user.id, email: user.email } }), user.id);
  });
}
