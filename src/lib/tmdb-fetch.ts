import { Resolver } from "node:dns/promises";
import type { LookupFunction } from "node:net";
import { Agent, fetch as undiciFetch } from "undici";

/**
 * Some networks give out a wrong address for TMDB. Setting TMDB_DNS (for
 * example 1.1.1.1) makes TMDB requests, and nothing else, ask that DNS server.
 */
function agentFor(server: string) {
  const resolver = new Resolver({ timeout: 3000 });
  resolver.setServers([server]);
  const lookup: LookupFunction = (hostname, options, callback) => {
    resolver.resolve4(hostname).then(
      (ips) => {
        if (options.all) callback(null, ips.map((address) => ({ address, family: 4 })));
        else callback(null, ips[0], 4);
      },
      (error) => callback(error, "", 4),
    );
  };
  return new Agent({ connect: { lookup } });
}

const server = process.env.TMDB_DNS;
const dispatcher = server ? agentFor(server) : undefined;

export async function tmdbFetch(url: URL, headers: Record<string, string>) {
  return dispatcher ? undiciFetch(url, { headers, dispatcher }) : fetch(url, { headers });
}
