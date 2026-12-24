import { X509Certificate } from "node:crypto";
import { createServer, type AddressInfo } from "node:net";
import { expect, test } from "vitest";
import { connection } from "../src/connection";
import { createDatabase } from "../src/index";

test.each([
  ["postgresql://a:b@127.0.0.1:54329/postgres", false],
  ["postgresql://a:b@localhost/postgres", false],
  ["postgresql://a:b@[::1]/postgres", false],
  ["postgresql://a:b@pooler.example.test:6543/postgres", true],
  ["postgresql://a:b@localhost.example.test/postgres", true],
  // The driver connects to `host` when it is given, not to the name in front of it.
  ["postgresql://a:b@localhost/postgres?host=db.example.test", true],
])("%s encrypted: %s", (address, encrypted) => {
  expect(Boolean(connection(address).ssl)).toBe(encrypted);
});

test("the address cannot switch encryption or the identity check off", () => {
  const { connectionString, ssl } = connection("postgresql://a:b@db.example.test/postgres?sslmode=disable&ssl=0&uselibpqcompat=true&sslrootcert=x");
  expect(connectionString).not.toMatch(/ssl/);
  expect(ssl).toMatchObject({ rejectUnauthorized: true });
});

test("the certificate is Supabase's root and stays valid for at least a year", () => {
  const { ssl } = connection("postgresql://a:b@db.example.test/postgres");
  const certificate = new X509Certificate((ssl as { ca: string }).ca);
  expect(certificate.fingerprint256).toBe("80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA");
  expect(Date.parse(certificate.validTo) - Date.now()).toBeGreaterThan(365 * 86_400_000);
});

test("nothing is sent to a server that offers no encryption", async () => {
  const received: Buffer[] = [];
  const server = createServer((socket) => {
    socket.on("error", () => undefined);
    // "N": the PostgreSQL answer for "no encryption here".
    socket.on("data", (data) => { received.push(data); socket.write("N"); });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.2", done));
  const url = `postgresql://name:secret@127.0.0.2:${(server.address() as AddressInfo).port}/postgres?sslmode=disable`;
  const db = createDatabase({ clinicUrl: url, platformUrl: url });
  try {
    expect(await db.isReachable()).toBe(false);
    // Only the eight-byte request for encryption: no name, no password.
    expect(Buffer.concat(received).toString("hex")).toBe("0000000804d2162f");
  } finally {
    await db.close();
    server.close();
  }
});
