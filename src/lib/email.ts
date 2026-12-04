import { createTransport } from "nodemailer";

/**
 * Email goes out over SMTP, which every provider speaks (Gmail, Resend, Brevo,
 * Amazon SES...). SMTP_HOST and EMAIL_FROM switch it on; SMTP_USER and
 * SMTP_PASSWORD are whatever that provider issues.
 */
function settings() {
  const {
    SMTP_HOST: host,
    SMTP_PORT: port,
    SMTP_USER: user,
    SMTP_PASSWORD: pass,
    EMAIL_FROM: from,
  } = process.env;
  return host && from
    ? { host, port: Number(port) || 465, user, pass, from }
    : null;
}
/**
 * The public address every emailed link starts with. It is never taken from the
 * request, so a forged Host header cannot point someone's link at another site.
 */
export function linkOrigin() {
  if (process.env.APP_ORIGIN) return process.env.APP_ORIGIN.replace(/\/+$/, "");
  // Vercel sets this to the project's production domain on every deployment.
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return vercel ? `https://${vercel}` : null;
}
export function emailReady() {
  return settings() !== null && linkOrigin() !== null;
}

export interface Email {
  messageId?: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}

export function contactEmail(to: string, link: string): Email {
  const intro =
    "A possible Audio Twin wants to connect with you on spotifindmytwin.";
  const care =
    "Open your results to review the request. Your email stays private until you both agree to share addresses. This private sign-in link works for 30 days; do not forward it.";
  return {
    to,
    subject: "Your twin connection has an update",
    text: plain([intro, link, care]),
    html: page(intro, button(link, "Review connection"), [care]),
  };
}
/** `refused` means the address itself was turned down, so trying again is pointless. */
export type Delivery = "sent" | "refused" | "failed";

/** Never throws, and never logs the address. */
export async function sendEmail(message: Email): Promise<Delivery> {
  const config = settings();
  if (!config) return "failed";
  const transport = createTransport({
    host: config.host,
    port: config.port,
    // 465 is encrypted from the first byte; other ports upgrade once connected.
    secure: config.port === 465,
    auth: config.user ? { user: config.user, pass: config.pass } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  try {
    await transport.sendMail({ from: config.from, ...message });
    return "sent";
  } catch (error) {
    const { code, responseCode } = error as {
      code?: string;
      responseCode?: number;
    };
    console.error(
      `spotifindmytwin: an email could not be sent (${code || "unknown error"}${responseCode ? `, SMTP ${responseCode}` : ""}).`,
    );
    return code === "EENVELOPE" && Number(responseCode) >= 500
      ? "refused"
      : "failed";
  } finally {
    transport.close();
  }
}

// Each link sits on a line of its own, where mail apps reliably make it clickable.
const plain = (paragraphs: string[]) => `${paragraphs.join("\n\n")}\n`;
const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ]!,
  );
const button = (url: string, label: string) =>
  `<a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 22px;border-radius:999px;background:#5d4bf2;color:#ffffff;font-weight:700;text-decoration:none">${label}</a>`;
/** Callers escape any visitor-supplied text before passing it into this HTML layout. */
const page = (intro: string, action: string, notes: string[]) =>
  `<div style="max-width:520px;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;font-size:16px;line-height:1.55;color:#1c1830"><p>${intro}</p><p>${action}</p>${notes
    .map((note) => `<p style="font-size:14px;color:#5b5675">${note}</p>`)
    .join("")}</div>`;

/** The one message a listener asked for: someone fitting their twin has joined. */
export function spotifyProfileLink(value: string): string | null {
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.hostname !== "open.spotify.com" ||
      url.port ||
      url.username ||
      url.password ||
      !/^\/user\/[A-Za-z0-9._~%-]+$/.test(url.pathname)
    )
      return null;
    return `${url.origin}${url.pathname}`;
  } catch {
    return null;
  }
}
export function twinAlertEmail(
  to: string,
  twin: { name: string; spotifyUrl: string },
): Email {
  const link = spotifyProfileLink(twin.spotifyUrl);
  if (!link) throw new Error("A twin alert requires a Spotify profile link.");
  const intro =
    "Someone matching your Audio Twin’s description just joined spotifindmytwin.";
  const who = `Possible twin: ${twin.name || "Mystery listener"}.`;
  const care =
    "This is a possible match based on the clues you entered, not a confirmed Spotify identity.";
  const why =
    "You asked for one match alert. This link opens their Spotify profile directly.";
  return {
    to,
    subject: "Someone matching your Audio Twin just joined",
    text: plain([intro, who, `Their Spotify profile:\n${link}`, care, why]),
    html: page(
      intro,
      `${escapeHtml(who)}<br><br>${button(link, "Open their Spotify profile")}`,
      [care, why],
    ),
  };
}

/** The way back in from a new device: a link to each set of answers saved under the address. */
export function returnEmail(
  to: string,
  links: { url: string; saved: string }[],
): Email {
  const several = links.length > 1;
  const intro = several
    ? `This address is on ${links.length} sets of answers on spotifindmytwin. Each link opens one of them, so you can change it or remove it from the search.`
    : "Here’s the link back to your answers on spotifindmytwin. It opens them so you can change them or remove yourself from the search.";
  const care = `${several ? "The links work" : "It works"} for one hour, and anyone who has ${several ? "one" : "it"} can use it, so don’t forward ${several ? "them" : "it"}.`;
  const ignore =
    "If you didn’t ask for this, you can ignore it. Nothing has been changed.";
  const label = (saved: string) =>
    `Answers saved on ${new Date(saved).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    })}`;
  return {
    to,
    subject: "Your link back to spotifindmytwin",
    text: plain([
      intro,
      ...links.map(({ url, saved }) =>
        several ? `${label(saved)}:\n${url}` : url,
      ),
      care,
      ignore,
    ]),
    html: page(
      intro,
      several
        ? links
            .map(
              ({ url, saved }) =>
                `<a href="${url}" style="color:#5d4bf2;font-weight:700">${label(saved)}</a>`,
            )
            .join("<br>")
        : button(links[0].url, "Verify my email"),
      [care, ignore],
    ),
  };
}

export function removalEmail(to: string, link: string): Email {
  const intro = "You asked to remove your saved profile from spotifindmytwin.";
  const confirm =
    "Choose Delete myself from the search, then confirm. Your answers, email, pending notifications and access links will be deleted. Opening this link alone changes nothing.";
  const care =
    "This private deletion link works for one hour. Do not forward it. If you did not request it, ignore this email and your profile will stay in the search.";
  return {
    to,
    subject: "Delete myself from the search",
    text: plain([intro, confirm, link, care]),
    html: page(intro, button(link, "Delete myself from the search"), [
      confirm,
      care,
    ]),
  };
}
