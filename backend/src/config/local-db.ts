// True only when every host in a mongodb:// connection string is this machine. Used by LOCAL_DB_ONLY
// (env.ts), so the local development workflow can't reach Atlas or any other server by mistake.
// mongodb+srv:// always resolves hosts through DNS, so it is never local.
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);

export const isLoopbackMongoUri = (uri: string): boolean => {
  const match = /^mongodb:\/\/([^/?]*)/.exec(uri);
  if (!match) return false;
  // Credentials end at the last "@" before the host list.
  const hostList = match[1].slice(match[1].lastIndexOf("@") + 1);
  if (!hostList) return false;
  return hostList.split(",").every((entry) => {
    const host = entry.startsWith("[") ? entry.slice(1, entry.indexOf("]")) : entry.split(":")[0];
    return LOOPBACK_HOSTS.has(host.toLowerCase());
  });
};
