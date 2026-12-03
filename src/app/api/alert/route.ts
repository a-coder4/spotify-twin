import { searchAndQueue, deliverAlerts, setEmail } from "@/lib/listeners";
import {
  ApiError,
  checkOrigin,
  endpoint,
  json,
  later,
  parseJson,
  rateLimit,
  requireListener,
} from "@/lib/server";
import { emailSchema } from "@/lib/validation";
export const runtime = "nodejs";
export const maxDuration = 60;

async function saved(id: string, email: string) {
  const listener = await setEmail(id, email);
  if (!listener)
    throw new ApiError(401, "Send your answers first, then we can save this.");
  const search = await searchAndQueue(listener);
  await later(deliverAlerts);
  return json({ search });
}
/** Save the address to email when this listener's twin joins; saving it again asks for another alert. */
export async function PUT(request: Request) {
  return endpoint(async () => {
    const { email } = await parseJson(request, emailSchema);
    const id = await requireListener(request);
    await rateLimit(`alert:${id}`, 8, 3600);
    return saved(id, email);
  });
}
export async function DELETE(request: Request) {
  return endpoint(async () => {
    checkOrigin(request);
    return saved(await requireListener(request), "");
  });
}
