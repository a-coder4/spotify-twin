import { z } from "zod";
import { removeListener } from "@/lib/listeners";
import {
  ApiError,
  endpoint,
  json,
  listenerForLink,
  parseJson,
  rateLimit,
  hash,
} from "@/lib/server";
export const runtime = "nodejs";
const input = z.object({
  token: z.string().regex(/^[a-f0-9]{32}$/),
  confirmed: z.literal(true),
});
export async function POST(request: Request) {
  return endpoint(async () => {
    const { token } = await parseJson(request, input);
    await rateLimit(`remove:${hash(token)}`, 10, 3600);
    const link = await listenerForLink(token);
    if (link?.kind !== "remove" || !link.email)
      throw new ApiError(
        410,
        "This deletion link has expired or the profile is already removed.",
      );
    if (!(await removeListener(link.listenerId, link.email)))
      throw new ApiError(
        410,
        "The email on this profile changed. Request a new deletion link.",
      );
    return json({ ok: true });
  });
}
