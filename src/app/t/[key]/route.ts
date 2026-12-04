import { NextResponse } from "next/server";
import { appOrigin, listenerForLink, startSession } from "@/lib/server";
import { store } from "@/lib/store";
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
  // Deletion links never grant a browser session, even through the login route.
  if (link?.kind === "remove")
    return NextResponse.redirect(
      new URL(`/remove/${key}`, appOrigin(request)),
      {
        headers: {
          "Cache-Control": "no-store",
          "Referrer-Policy": "no-referrer",
        },
      },
    );
  if (link?.email)
    await store().update(link.listenerId, (current) =>
      current && current.email === link.email
        ? { ...current, verifiedEmail: link.email }
        : null,
    );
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
