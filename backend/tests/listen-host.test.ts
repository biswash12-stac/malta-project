import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

// Loads only the configuration in a child process and prints the listen host: nothing connects anywhere.
const loadHost = (overrides: Record<string, string>) => {
  const env: Record<string, string | undefined> = {
    ...process.env,
    DOTENV_CONFIG_PATH: "/nonexistent/.env",
    JWT_SECRET: "test-secret-".repeat(4),
    MONGODB_URI: "mongodb://127.0.0.1:27018/malta_dev",
    ...overrides,
  };
  if (!("HOST" in overrides)) delete env.HOST;
  return spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "-e",
      "const { env } = await import('./src/config/env.ts'); console.log(`HOST=${env.HOST}`)",
    ],
    { env, encoding: "utf8" }
  );
};

const hostFor = (overrides: Record<string, string>) => {
  const result = loadHost(overrides);
  assert.equal(result.status, 0, result.stderr);
  return /HOST=(.*)/.exec(result.stdout)?.[1]?.trim();
};

// Everything production requires, so only HOST decides the outcome.
const production = {
  NODE_ENV: "production",
  CLIENT_URL: "https://shop.example.test",
  TRUST_PROXY_HOPS: "1",
  TWO_FACTOR_SECRET: "production-two-factor-secret-".repeat(2),
  SMTP_HOST: "smtp.example.test",
  SMTP_PORT: "587",
  SMTP_USER: "user",
  SMTP_PASS: "pass",
  MAIL_FROM: "shop@example.test",
  ORDER_NOTIFY_EMAIL: "orders@example.test",
  GOOGLE_CLIENT_ID: "client-id",
  CLOUDINARY_CLOUD_NAME: "cloud",
  CLOUDINARY_API_KEY: "key",
  CLOUDINARY_API_SECRET: "secret",
};

test("in development the API listens only on this machine by default", () => {
  assert.equal(hostFor({ NODE_ENV: "development" }), "127.0.0.1");
});

test("in tests the API listens only on this machine by default", () => {
  assert.equal(hostFor({ NODE_ENV: "test" }), "127.0.0.1");
});

test("in production the API listens on all interfaces by default, as hosting platforms require", () => {
  assert.equal(hostFor(production), "0.0.0.0");
});

test("an explicit HOST is used as given", () => {
  assert.equal(hostFor({ NODE_ENV: "development", HOST: "::1" }), "::1");
  assert.equal(hostFor({ ...production, HOST: "127.0.0.1" }), "127.0.0.1");
});

test("an invalid HOST stops startup", () => {
  const result = loadHost({ NODE_ENV: "development", HOST: "not a host!" });
  assert.notEqual(result.status, 0);
  // envalid colours its report; compare the plain text.
  const report = result.stderr.replace(/\x1b\[[0-9;]*m/g, "");
  assert.match(report, /Invalid environment variables:\s+HOST: Invalid host/);
});
