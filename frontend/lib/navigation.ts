import { useSyncExternalStore } from "react";

// Where to go after logging in: ?next=/checkout. Only same-site paths are accepted, so a crafted
// link can't send someone to another site after they log in (open redirect).
export const safeNextPath = (search: string): string | null => {
  const next = new URLSearchParams(search).get("next");
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return null;
  // Resolve against a dummy origin: anything that changes the origin isn't a same-site path.
  const url = new URL(next, "https://same.site");
  return url.origin === "https://same.site" ? `${url.pathname}${url.search}${url.hash}` : null;
};

const isAdminPath = (path: string) => path === "/admin" || /^\/admin[/?#]/.test(path);

// Where to go after login: admins go back to the admin page they were on (or /admin), customers
// back to the store page they were on (or /), never an admin page. Only same-site paths count.
export const postLoginPath = (role: "admin" | "customer", search: string): string => {
  const next = safeNextPath(search);
  if (role === "admin") return next && isAdminPath(next) ? next : "/admin";
  return next && !isAdminPath(next) ? next : "/";
};

// The login page for someone whose session ended on `returnTo` (a same-site path), so they come
// back to it afterwards. "/" and login pages need no next, and an unsafe path is dropped.
export const loginPath = (returnTo: string): string => {
  const safe = safeNextPath(`?next=${encodeURIComponent(returnTo)}`);
  if (!safe || safe === "/" || safe === "/login" || safe.startsWith("/login?")) return "/login";
  return `/login?next=${encodeURIComponent(safe)}`;
};

// A link to `path` that keeps a safe ?next=, e.g. "Create Account" on /login?next=/checkout.
export const withNext = (path: string, search: string): string => {
  const next = safeNextPath(search);
  return next ? `${path}?next=${encodeURIComponent(next)}` : path;
};

// The shop filtered to one category: /products reads ?category=<slug> (components/catalog/ProductCatalog).
export const shopCategoryPath = (slug: string): string => `/products?category=${encodeURIComponent(slug)}`;

// The current query string in Client Components ("" while rendering on the server).
const noSubscription = () => () => {};
export const useLocationSearch = (): string =>
  useSyncExternalStore(noSubscription, () => window.location.search, () => "");
