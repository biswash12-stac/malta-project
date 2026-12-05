// Server Components only: importing this from a Client Component fails the build.
// Reading cookies() makes the calling component dynamic. With cacheComponents enabled
// (next.config.ts), render it inside a <Suspense> boundary.
import "server-only";

import { cookies } from "next/headers";

import { apiGetWithCookies } from "./server-request";

export const serverApiGet = async <T>(path: string, options: { signal?: AbortSignal } = {}): Promise<T> => {
  const cookieStore = await cookies();
  return apiGetWithCookies<T>(path, cookieStore.getAll(), options.signal);
};
