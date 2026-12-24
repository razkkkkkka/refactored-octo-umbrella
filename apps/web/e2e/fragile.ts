import { connect, createServer, type Server, type Socket } from "node:net";
import { fileURLToPath } from "node:url";

process.loadEnvFile(fileURLToPath(new URL("../.env.local", import.meta.url)));
const target = new URL(process.env.CLINIC_DATABASE_URL!);
const through = new URL(target);
through.hostname = "127.0.0.1";
through.port = "3002";

export const fragile = { port: 3001, url: "http://127.0.0.1:3001", databaseUrl: through.href, smtpUrl: "smtp://127.0.0.1:3004" }; // Nothing listens there.

/** The same build again, with sign-up by invitation only. It shares the database and, being the same host, the visitor's cookies. */
export const invitationOnly = { port: 3003, url: "http://127.0.0.1:3003" };

/** The road between that server and the database. */
export function databaseRoad() {
  let server: Server | undefined;
  const sockets = new Set<Socket>();
  return {
    open: () =>
      new Promise<void>((resolve, reject) => {
        server = createServer((from) => {
          const to = connect(Number(target.port), target.hostname);
          for (const [a, b] of [[from, to], [to, from]] as const) {
            sockets.add(a);
            a.on("error", () => b.destroy()).on("close", () => b.destroy());
            a.pipe(b);
          }
        });
        server.once("error", reject).listen(Number(through.port), "127.0.0.1", resolve);
      }),
    async cut() {
      const closed = new Promise((resolve) => (server ? server.close(resolve) : resolve(undefined)));
      for (const socket of sockets) socket.destroy();
      sockets.clear();
      await closed;
      server = undefined;
    },
  };
}
