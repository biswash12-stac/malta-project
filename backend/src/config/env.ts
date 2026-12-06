/**
 * cleanEnv validates our environment variables.
 * str checks that a value is a string.
 * port checks that a value is a valid port number.
 * url checks that a value is a valid URL.
 */
import "dotenv/config";

import { cleanEnv, str, port, url, num, bool, host, makeValidator } from "envalid";
import { isLoopbackMongoUri } from "./local-db.js";

// Custom validator: only accepts mongodb:// or mongodb+srv:// URLs
const mongoUri = makeValidator<string>((input) => {
  if (input.startsWith("mongodb://") || input.startsWith("mongodb+srv://")) {
    return input;
  }
  throw new Error("MONGODB_URI must start with mongodb:// or mongodb+srv://");
});

// A short secret can be guessed offline from any token, which would allow forging admin logins.
const jwtSecret = makeValidator<string>((input) => {
  if (input.length >= 32) return input;
  throw new Error("JWT_SECRET must be at least 32 characters");
});

const twoFactorSecret = makeValidator<string>((input) => {
  if (input.length >= 32) return input;
  throw new Error("TWO_FACTOR_SECRET must be at least 32 characters");
});

// An email address, or empty (only allowed outside production, see the check below).
const optionalEmail = makeValidator<string>((input) => {
  const value = input.trim();
  if (value === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return value;
  throw new Error("must be an email address");
});

const proxyHops = makeValidator<number>((input) => {
  const hops = Number(input);
  if (Number.isInteger(hops) && hops >= 0) return hops;
  throw new Error("TRUST_PROXY_HOPS must be a whole number, 0 or more");
});

export const env = cleanEnv(process.env, {
  // No default: if this were forgotten on a server, it would run with production protections off.
  NODE_ENV: str({
    choices: ["development", "test", "production"],
  }),

  // if port is not provided, assume 4000
  PORT: port({
    default: 4000,
  }),

  // Address the API listens on. Outside production only this machine (127.0.0.1), so a development
  // API is never reachable from the Wi-Fi. Production listens on all interfaces, as hosts require.
  HOST: host({
    default: "0.0.0.0",
    devDefault: "127.0.0.1",
  }),

  // MongoDB connection string, must start with mongodb:// or mongodb+srv://
  MONGODB_URI: mongoUri(),

  // Set by the local development workflow (backend/.env.development.local): startup then refuses any
  // MONGODB_URI that isn't on this machine, so local work can never reach Atlas by mistake.
  LOCAL_DB_ONLY: bool({ default: false }),

  JWT_SECRET: jwtSecret(),

  // Protects stored 2FA codes. A 6-digit code hashed without a secret can be cracked instantly.
  TWO_FACTOR_SECRET: twoFactorSecret({
    devDefault: "development-only-two-factor-secret",
  }),

  // Email. In development, leave SMTP_HOST empty to print emails to the log instead of sending.
  SMTP_HOST: str({ devDefault: "" }),
  SMTP_PORT: port({ devDefault: 587 }),
  SMTP_USER: str({ devDefault: "" }),
  SMTP_PASS: str({ devDefault: "" }),
  MAIL_FROM: str({ devDefault: "no-reply@localhost" }),
  // Where new-order emails go (the shop owner). Required in production; in development an empty value
  // means the owner's copy is skipped (recorded as such), never sent elsewhere.
  ORDER_NOTIFY_EMAIL: optionalEmail({ devDefault: "" }),

  // From Google Cloud Console. Not a secret: the frontend's sign-in button uses it too.
  // Optional everywhere: when empty, Google sign-in is off (503 GOOGLE_NOT_CONFIGURED) and the rest
  // of the API still runs.
  GOOGLE_CLIENT_ID: str({ default: "" }),

  // Product images. The API secret only ever signs requests on this server.
  CLOUDINARY_CLOUD_NAME: str({ devDefault: "" }),
  CLOUDINARY_API_KEY: str({ devDefault: "" }),
  CLOUDINARY_API_SECRET: str({ devDefault: "" }),
  // Largest product image accepted, in bytes. 5 MB fits a typical phone photo.
  UPLOAD_MAX_BYTES: num({ default: 5 * 1024 * 1024 }),

  // How many proxies sit in front of the API. Too high lets clients fake their IP and dodge
  // rate limits; too low puts all users under one limit. Required in production.
  TRUST_PROXY_HOPS: proxyHops({
    devDefault: 0,
  }),

  // devDefault: required in production, so a missing value stops startup instead of breaking CORS
  CLIENT_URL: url({
    devDefault: "http://localhost:3000",
  }),

  // Production only, e.g. .example.com, so Next.js on the main domain can see the API's cookie
  COOKIE_DOMAIN: str({
    default: undefined,
  }),

  LOG_LEVEL: str({
    choices: ["trace", "debug", "info", "warn", "error", "fatal"],
    default: "info",
  }),
});

if (env.isProduction && !env.ORDER_NOTIFY_EMAIL) {
  throw new Error("ORDER_NOTIFY_EMAIL is required in production: new orders would reach nobody");
}

// The connection string isn't included in the message: it can contain a password.
if (env.LOCAL_DB_ONLY && !isLoopbackMongoUri(env.MONGODB_URI)) {
  throw new Error(
    "LOCAL_DB_ONLY is set, but MONGODB_URI doesn't point at this machine (127.0.0.1, localhost or ::1)"
  );
}

// The frontend's exact origin (scheme, host and port), used by both CORS and the Origin check so they
// can never disagree, e.g. when CLIENT_URL is written with a trailing slash.
export const CLIENT_ORIGIN = new URL(env.CLIENT_URL).origin;
