import { z } from "zod";
import {
  changeContact,
  deliverAlerts,
  getListener,
  sendReturnLinks,
} from "@/lib/listeners";
import { emailReady } from "@/lib/email";
import {
  ApiError,
  endpoint,
  json,
  later,
  parseJson,
  rateLimit,
  requireListener,
} from "@/lib/server";
export const runtime = "nodejs";
export const maxDuration = 60;
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("verify") }),
  z.object({
    action: z.enum(["request", "accept", "decline", "revoke"]),
    targetId: z.uuid(),
  }),
]);
export async function POST(request: Request) {
  return endpoint(async () => {
    const body = await parseJson(request, input);
    const id = await requireListener(request);
    await rateLimit(`contact:${id}`, 20, 3600);
    if (body.action === "verify") {
      if (!emailReady())
        throw new ApiError(
          503,
          "Email is temporarily unavailable. Please try again later.",
        );
      const source = await getListener(id);
      if (!source?.email)
        throw new ApiError(
          400,
          "Add your email above and save your answers first.",
        );
      await later(() => sendReturnLinks(source.email));
      return json({ ok: true });
    }
    const search = await changeContact(id, body.targetId, body.action);
    await later(deliverAlerts);
    return json({ search });
  });
}
