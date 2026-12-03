import { NextResponse } from "next/server";
import { appOrigin, listenerForLink, startSession } from "@/lib/server";
export const runtime = "nodejs";

/**
 * A link from an email. It signs this browser in as the listener, then shows
 * their twin (an alert) or their saved answers (a link they asked for).
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ key: string }> },
) {
  const { key } = await context.params;
  const link = await listenerForLink(key);
  const response = NextResponse.redirect(
    new URL(
      !link ? "/#expired" : link.kind === "return" ? "/#back" : "/#twin",
      appOrigin(request),
    ),
    {
      headers: {
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    },
  );
  return link ? startSession(response, link.listenerId) : response;
}
