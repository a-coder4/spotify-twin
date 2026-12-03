import {
  deliverAlerts,
  getListener,
  removeListener,
  saveListener,
  searchAndQueue,
  searchTwins,
} from "@/lib/listeners";
import {
  checkOrigin,
  clientIp,
  currentListener,
  endpoint,
  endSession,
  json,
  later,
  parseJson,
  rateLimit,
  startSession,
} from "@/lib/server";
import { profileSchema } from "@/lib/validation";
export const runtime = "nodejs";
export const maxDuration = 60;

/** A first-time visitor has nothing saved; that is an empty answer, not an error. */
export async function GET(request: Request) {
  return endpoint(async () => {
    const id = await currentListener(request);
    const listener = id ? await getListener(id) : null;
    return json({
      profile: listener?.profile ?? null,
      search: listener ? await searchTwins(listener) : null,
    });
  });
}
export async function PUT(request: Request) {
  return endpoint(async () => {
    const { profile, email } = await parseJson(request, profileSchema);
    const id = await currentListener(request);
    if (id) await rateLimit(`save:${id}`, 60, 3600);
    else {
      // Without a trusted proxy every visitor shares one address, so that limit is loose.
      const ip = clientIp(request);
      await rateLimit(`join:${ip}`, ip === "shared" ? 600 : 20, 3600);
    }
    const listener = await saveListener(id, profile, email);
    const search = await searchAndQueue(listener);
    await later(deliverAlerts);
    const response = json({ profile: listener.profile, search });
    return id ? response : startSession(response, listener.profile.id);
  });
}
export async function DELETE(request: Request) {
  return endpoint(async () => {
    checkOrigin(request);
    const id = await currentListener(request);
    if (id) await removeListener(id);
    return endSession(json({ ok: true }));
  });
}
