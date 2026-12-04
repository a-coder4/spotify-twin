import { createServer } from "node:net";
import type { AddressInfo } from "node:net";

/** Where the browser tests' dev server is told to send its email. */
export const E2E_MAIL_PORT = 3125;

export interface Mail {
  to: string;
  subject: string;
  /** The whole message as sent, with its transfer encoding undone. */
  body: string;
}

/**
 * A mail server that accepts whatever it is sent and keeps it, so the tests can
 * exercise real sending without anything leaving this machine.
 */
export async function mailbox(port = 0) {
  const mail: Mail[] = [];
  const state = { refuse: false, down: false };
  const server = createServer((socket) => {
    let buffer = "";
    let to = "";
    let receiving = false;
    socket.setEncoding("utf8");
    socket.on("error", () => {});
    if (state.down) return void socket.end("421 Unavailable\r\n");
    socket.write("220 mailbox ESMTP\r\n");
    socket.on("data", (chunk: string) => {
      buffer += chunk;
      while (true) {
        if (receiving) {
          const end = buffer.indexOf("\r\n.\r\n");
          if (end < 0) return;
          const body = buffer
            .slice(0, end)
            .replace(/=\r\n/g, "")
            .replace(/=([0-9A-F]{2})/g, (_, code: string) =>
              String.fromCharCode(parseInt(code, 16)),
            );
          buffer = buffer.slice(end + 5);
          receiving = false;
          mail.push({
            to,
            subject: body.match(/^Subject: (.*)$/m)?.[1] ?? "",
            body,
          });
          socket.write("250 Kept\r\n");
          continue;
        }
        const end = buffer.indexOf("\r\n");
        if (end < 0) return;
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const command = line.slice(0, 4).toUpperCase();
        if (command === "RCPT") {
          to = line.match(/<([^>]*)>/)?.[1] ?? "";
          socket.write(state.refuse ? "550 No such user\r\n" : "250 OK\r\n");
        } else if (command === "DATA") {
          receiving = true;
          socket.write("354 Go ahead\r\n");
        } else if (command === "QUIT") socket.end("221 Bye\r\n");
        else socket.write("250 OK\r\n");
      }
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  return {
    port: (server.address() as AddressInfo).port,
    mail,
    /** Messages for one address, oldest first. */
    to: (address: string) => mail.filter((message) => message.to === address),
    /** Turn every address away, as a server does for one that does not exist. */
    refuse: (on: boolean) => void (state.refuse = on),
    /** Stop answering, as a provider does when it is having a bad day. */
    down: (on: boolean) => void (state.down = on),
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}
/** The sign-in link in a message, as `{ url, key }`. */
export function linkIn(message: Mail) {
  const found = message.body.match(
    /https?:\/\/[^\s"<]+\/(?:t|remove)\/([a-f0-9]{32})/,
  );
  if (!found) throw new Error("That message has no link in it.");
  return { url: found[0], key: found[1] };
}
