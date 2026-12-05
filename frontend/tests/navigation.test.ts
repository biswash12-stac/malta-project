import assert from "node:assert/strict";
import { test } from "node:test";

import { loginPath, postLoginPath, safeNextPath } from "../lib/navigation.ts";

test("after login, an admin returns to the admin page they were on, and nowhere else", () => {
  assert.equal(postLoginPath("admin", "?next=%2Fadmin%2Forders%3Fstatus%3Dpending"), "/admin/orders?status=pending");
  assert.equal(postLoginPath("admin", "?next=/admin"), "/admin");
  assert.equal(postLoginPath("admin", "?next=/checkout"), "/admin");
  assert.equal(postLoginPath("admin", "?next=/administrator"), "/admin");
  assert.equal(postLoginPath("admin", "?next=//evil.example"), "/admin");
  assert.equal(postLoginPath("admin", ""), "/admin");
});

test("after login, a customer returns to a safe store page, never an admin page", () => {
  assert.equal(postLoginPath("customer", "?next=/checkout"), "/checkout");
  assert.equal(postLoginPath("customer", "?next=%2Forders%3Fpage%3D2"), "/orders?page=2");
  assert.equal(postLoginPath("customer", "?next=/admin/orders"), "/");
  assert.equal(postLoginPath("customer", "?next=/admin"), "/");
  assert.equal(postLoginPath("customer", "?next=https://evil.example"), "/");
  assert.equal(postLoginPath("customer", ""), "/");
});

test("redirect tricks: dot segments, encoded slashes and tabs are resolved before the admin rule applies", () => {
  // ".." is resolved first, so it can't smuggle a customer onto an admin page or an admin off one.
  assert.equal(postLoginPath("customer", "?next=/x/../admin/orders"), "/");
  assert.equal(postLoginPath("customer", "?next=/admin/../checkout"), "/checkout");
  assert.equal(postLoginPath("admin", "?next=/admin/../checkout"), "/admin");
  // Encoded backslash and an encoded tab before a second slash would otherwise read as //evil.example.
  assert.equal(postLoginPath("customer", "?next=%2F%5Cevil.example"), "/");
  assert.equal(postLoginPath("customer", "?next=/%09/evil.example"), "/");
  assert.equal(postLoginPath("admin", "?next=/%09/evil.example"), "/admin");
  // Case and look-alikes: only the exact /admin segment counts as an admin page.
  assert.equal(postLoginPath("admin", "?next=/Admin/orders"), "/admin");
  assert.equal(postLoginPath("admin", "?next=/admin#orders"), "/admin#orders");
  assert.equal(loginPath("/admin/orders?next=//evil.example"), "/login?next=%2Fadmin%2Forders%3Fnext%3D%2F%2Fevil.example");
});

test("the login link for a page brings the user back to it, and never loops or leaves the site", () => {
  assert.equal(loginPath("/admin/orders?status=pending"), "/login?next=%2Fadmin%2Forders%3Fstatus%3Dpending");
  assert.equal(loginPath("/account"), "/login?next=%2Faccount");
  assert.equal(loginPath("/"), "/login");
  assert.equal(loginPath("/login?next=/x"), "/login");
  assert.equal(loginPath("//evil.example"), "/login");
  assert.equal(loginPath("https://evil.example/admin"), "/login");
});

test("same-site paths are kept", () => {
  assert.equal(safeNextPath("?next=/checkout"), "/checkout");
  assert.equal(safeNextPath("?next=%2Forders%3Fpage%3D2"), "/orders?page=2");
});

test("anything that could leave the site is refused (open redirect)", () => {
  for (const search of [
    "?next=https://evil.example",
    "?next=//evil.example",
    "?next=/\\evil.example",
    "?next=\\\\evil.example",
    "?next=javascript:alert(1)",
    "?next=checkout",
    "?next=",
    "",
  ]) {
    assert.equal(safeNextPath(search), null, search);
  }
});

test("links between login and register keep only a safe next", async () => {
  const { withNext } = await import("../lib/navigation.ts");
  assert.equal(withNext("/register", "?next=/checkout"), "/register?next=%2Fcheckout");
  assert.equal(withNext("/register", "?next=//evil.example"), "/register");
  assert.equal(withNext("/login", ""), "/login");
});

test("a category links to the shop filtered by its slug (the ?category= the shop reads)", async () => {
  const { shopCategoryPath } = await import("../lib/navigation.ts");
  assert.equal(shopCategoryPath("tea"), "/products?category=tea");
  assert.equal(shopCategoryPath("beer-wine-spirits"), "/products?category=beer-wine-spirits");
  // Slugs come from the API; anything unexpected is still encoded rather than breaking the URL.
  assert.equal(shopCategoryPath("a&b c"), "/products?category=a%26b%20c");
});
