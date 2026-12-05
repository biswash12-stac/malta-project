
"use client";

import { useEffect, useState, type SubmitEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiErrorMessage as messageFor } from "@/lib/api/client";
import { postLoginPath, useLocationSearch, withNext } from "@/lib/navigation";
import { SITE_NAME } from "@/lib/site";

// text-base (16px) so phones don't zoom into a field when it is tapped.
const inputClass =
  "w-full text-base text-gray-700 rounded-xl border border-gray-500 px-4 py-3 outline-none transition-colors focus:border-green-700 focus:ring-2 focus:ring-green-700/15";
// Covers the right end of the field, so the show/hide button is a full-size tap target.
const toggleClass =
  "absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-gray-600 transition-colors hover:text-black";
const submitClass =
  "w-full flex items-center justify-center gap-2 rounded-xl bg-green-700 py-3.5 font-semibold text-white transition-colors hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-60";

export default function LoginPage() {
  const router = useRouter();
  const { login, verifyTwoFactor, isLoading, user } = useAuth();
  const locationSearch = useLocationSearch();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  // After a correct password on a 2FA account, the backend emails a 6-digit code.
  const [needsCode, setNeedsCode] = useState(false);
  const [code, setCode] = useState("");

  useEffect(() => {
    if (!isLoading && user) {
      // Back to where the user was (e.g. /login?next=/checkout, or an admin page whose session
      // expired); only same-site paths, admins only to admin pages, customers never to them.
      router.replace(postLoginPath(user.role, window.location.search));
    }
  }, [user, isLoading, router]);

  if (isLoading || user) {
    return null;
  }

  // Signing in sets `user`, and the effect above redirects by role.
  const handleSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError("");

    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }

    setIsSubmitting(true);
    try {
      const outcome = await login(email, password);
      if (outcome.status === "two-factor") {
        setNeedsCode(true);
        setPassword("");
      }
    } catch (err) {
      setError(messageFor(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCodeSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError("");

    if (!/^\d{6}$/.test(code.trim())) {
      setError("Enter the 6-digit code from your email.");
      return;
    }

    setIsSubmitting(true);
    try {
      await verifyTwoFactor(code);
    } catch (err) {
      setError(messageFor(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (needsCode) {
    return (
      <main className="min-h-screen bg-[#0E3B26] flex items-center justify-center px-4 py-10 sm:px-5 sm:py-12">
        <div className="w-full max-w-md bg-white rounded-2xl p-6 shadow-lg sm:p-8">
          <Link
            href="/"
            className="text-3xl font-bold tracking-tight text-black flex items-center gap-1"
          >
            {SITE_NAME}<span className="text-green-700">.</span>
          </Link>

          <div className="mt-8 sm:mt-12">
            <h1 className="text-3xl font-bold tracking-tight text-black sm:text-4xl">Check your email</h1>
            <p className="mt-3 text-gray-600">
              If your password was right, we emailed a 6-digit code. It expires in 10 minutes.
            </p>
            {/* The backend sends at most one code a minute, and none for 15 minutes after five wrong
                guesses, without saying so (backend/src/modules/auth/two-factor.service.ts). */}
            <p className="mt-2 text-sm text-gray-600">
              No email? Use the latest code you received, or wait a minute and log in again.
            </p>
          </div>

          <form onSubmit={handleCodeSubmit} className="mt-8 space-y-6 sm:mt-10">
            <div>
              <label htmlFor="two-factor-code" className="block text-sm font-medium mb-2 text-gray-700">
                Verification code
              </label>
              <input
                id="two-factor-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                placeholder="123456"
                className={`${inputClass} tracking-[0.4em]`}
              />
            </div>

            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}

            <button type="submit" disabled={isSubmitting} className={submitClass}>
              {isSubmitting ? "Checking..." : "Verify and log in"} <ArrowRight size={18} />
            </button>

            <button
              type="button"
              onClick={() => {
                setNeedsCode(false);
                setCode("");
                setError("");
              }}
              className="w-full py-2 text-sm text-gray-600 hover:text-black"
            >
              Back to login
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#0E3B26] flex items-center justify-center px-4 py-10 sm:px-5 sm:py-12">
      <div className="w-full max-w-md bg-white rounded-2xl p-6 shadow-lg sm:p-8">
        <Link
          href="/"
          className="text-3xl font-bold tracking-tight text-black flex items-center gap-1"
        >
          {SITE_NAME}<span className="text-green-700">.</span>
        </Link>

        <div className="mt-8 sm:mt-12">
          <h1 className="text-3xl font-bold tracking-tight text-black sm:text-4xl">
            Welcome Back!
          </h1>

          <p className="mt-3 text-gray-600">
            Login to your {SITE_NAME} account and continue shopping.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-8 space-y-6 sm:mt-10">
          <div>
            <label htmlFor="email" className="block text-sm font-medium mb-2 text-gray-700">
              Email Address
            </label>

            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="malta@gmail.com"
              autoComplete="email"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium mb-2 text-gray-700">
              Password
            </label>

            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                className={`${inputClass} pr-12`}
              />

              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className={toggleClass}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}

          <div className="flex justify-end">
            <Link
              href="/forgot-password"
              className="py-1 text-sm text-green-700 hover:underline"
            >
              Forgot Password?
            </Link>
          </div>

          <button type="submit" disabled={isSubmitting} className={submitClass}>
            {isSubmitting ? "Logging in..." : "Login"} <ArrowRight size={18} />
          </button>
        </form>

        <p className="mt-8 text-center text-sm text-gray-600">
          Don&apos;t have an account?{" "}
          <Link
            href={withNext("/register", locationSearch)}
            className="font-semibold text-green-700 hover:underline"
          >
            Create Account
          </Link>
        </p>
      </div>
    </main>
  );
}
