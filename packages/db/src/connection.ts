import { supabaseRootCertificate } from "./certificate";

export interface Connection {
  connectionString: string;
  ssl: false | { ca: string; rejectUnauthorized: true };
}

/**
 * How to reach the database at this address. Anywhere but this machine the connection is encrypted and the server has to
 * prove that it is Supabase's. The driver's own default is no encryption at all, and `ssl…` settings in the address would
 * replace ours, so they are removed: an address copied from somewhere cannot weaken the connection.
 */
export function connection(address: string): Connection {
  const url = new URL(address);
  for (const name of [...url.searchParams.keys()]) if (/ssl/i.test(name)) url.searchParams.delete(name);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) && !url.searchParams.has("host");
  return { connectionString: url.href, ssl: local ? false : { ca: supabaseRootCertificate, rejectUnauthorized: true } };
}
