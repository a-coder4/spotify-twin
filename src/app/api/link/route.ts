import { emailReady } from "@/lib/email";
import { sendReturnLinks } from "@/lib/listeners";
import {
  ApiError,
  clientIp,
  endpoint,
  json,
  later,
  parseJson,
  rateLimit,
} from "@/lib/server";
import { emailSchema } from "@/lib/validation";
export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * "Been here before?": email a deletion-only link for answers saved under this
 * address. Typing an address is not proof of owning it, so nothing is shown,
 * changed or deleted here; only its inbox gets the confirmation link.
 */
export async function POST(request: Request) {
  return endpoint(async () => {
    const { email } = await parseJson(request, emailSchema);
    if (!emailReady())
      throw new ApiError(
        503,
        "This site can’t send email yet, so there’s no link to send.",
      );
    const ip = clientIp(request);
    await rateLimit(`link:${ip}`, ip === "shared" ? 120 : 6, 3600);
    // The answer is the same, and just as quick, whether or not the address is
    // here: looking it up and sending happen after the response has gone.
    await later(() => sendReturnLinks(email, "remove"));
    return json({ ok: true });
  });
}
