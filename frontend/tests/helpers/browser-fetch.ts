// Test-only stand-in for a browser's fetch: keeps the backend's cookies (by name and path), sends
// them only with credentials: "include", and adds the Origin header a browser would send.
// It is deliberately simple: one API origin, no domains, no SameSite rules.

type StoredCookie = { value: string; path: string };

// Captured once: tests replace globalThis.fetch with the wrapper below.
const realFetch = globalThis.fetch;

export const createBrowserFetch = (pageOrigin: string) => {
  const jar = new Map<string, StoredCookie>();

  const browserFetch = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(String(input));
    const headers = new Headers(init.headers);
    const method = (init.method ?? "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD") headers.set("Origin", pageOrigin);

    if (init.credentials === "include") {
      const sent = [...jar]
        .filter(([, c]) => url.pathname.startsWith(c.path))
        .map(([name, c]) => `${name}=${c.value}`);
      if (sent.length > 0) headers.set("Cookie", sent.join("; "));
    }

    const res = await realFetch(url, { ...init, headers, credentials: "omit" });

    if (init.credentials === "include") {
      for (const line of res.headers.getSetCookie()) {
        const [pair, ...attributes] = line.split(";").map((part) => part.trim());
        const eq = pair.indexOf("=");
        const name = pair.slice(0, eq);
        const value = pair.slice(eq + 1);
        const attr = (key: string) =>
          attributes.find((a) => a.toLowerCase().startsWith(`${key}=`))?.split("=")[1];
        const expires = attr("expires");
        const removed =
          value === "" || attr("max-age") === "0" || (expires !== undefined && new Date(expires) <= new Date());
        if (removed) jar.delete(name);
        else jar.set(name, { value, path: attr("path") ?? "/" });
      }
    }
    return res;
  };

  return { browserFetch, jar };
};
