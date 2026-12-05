"use client";

import { Suspense, useState, type SubmitEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Eye, EyeOff } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiErrorMessage } from "@/lib/api/client";
import { passwordProblem } from "@/lib/password-policy";
import { isResetLinkRejected } from "@/lib/password-reset";
import { SITE_NAME } from "@/lib/site";

// Step 2 of a password reset. The backend's email links here as /reset-password?token=<64 hex>
// (backend/src/modules/auth/password-reset.service.ts). A reset ends every session of the account.
const TOKEN_FORMAT = /^[0-9a-f]{64}$/i;

const inputClass = (invalid = false) =>
  `w-full rounded-xl text-gray-700 border px-4 py-3.5 pr-12 text-sm outline-none transition focus:ring-4 ${
    invalid
      ? "border-red-600 focus:border-red-600 focus:ring-red-600/15"
      : "border-gray-500 focus:border-green-700 focus:ring-green-700/15"
  }`;

function ResetPasswordForm() {
  const token = useSearchParams().get("token") ?? "";
  const { resetPassword } = useAuth();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState("");
  // Shown only after the user leaves the password field or submits, and cleared once it is valid.
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [done, setDone] = useState(false);
  const [linkRejected, setLinkRejected] = useState(false);
  const [loading, setLoading] = useState(false);

  const tokenLooksValid = TOKEN_FORMAT.test(token);

  const handleSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (loading) return;
    setError("");

    // The same policy as registration; the backend checks it again (and refuses common passwords).
    const problem = passwordProblem(password);
    setPasswordError(problem);
    if (problem) {
      document.getElementById("password")?.focus();
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      await resetPassword(token, password);
      setDone(true);
    } catch (err) {
      // An expired, used or unknown link can never succeed, so show the "new link" screen instead
      // of an error under a form that would fail again. A rejected password stays on the form.
      if (isResetLinkRejected(err)) setLinkRejected(true);
      else setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <div className="py-12 text-center">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-[#35C477]/10 text-green-700">
          <CheckCircle2 size={34} />
        </div>
        <h1 className="text-2xl font-bold">Password Updated!</h1>
        <p className="mt-3 text-sm leading-6 text-gray-600">
          You can now log in with your new password. For your safety, you&apos;ve been logged out on
          every device.
        </p>
        <Link
          href="/login"
          className="mt-8 flex w-full items-center justify-center rounded-xl bg-green-700 px-5 py-4 text-sm font-semibold text-white transition hover:bg-green-800"
        >
          Back to Login
        </Link>
      </div>
    );
  }

  if (!tokenLooksValid || linkRejected) {
    return (
      <div className="py-12 text-center">
        <h1 className="text-2xl font-bold">This link doesn&apos;t work</h1>
        <p role={linkRejected ? "alert" : undefined} className="mt-3 text-sm leading-6 text-gray-600">
          {linkRejected
            ? "This reset link has expired or has already been used. Links work once, for 30 minutes. Ask for a new one below."
            : "The reset link is incomplete. Open the link from your email again, or ask for a new one."}
        </p>
        <Link
          href="/forgot-password"
          className="mt-8 flex w-full items-center justify-center rounded-xl bg-green-700 px-5 py-4 text-sm font-semibold text-white transition hover:bg-green-800"
        >
          Get a New Link
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="mb-8 mt-12">
        <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-green-700">
          Account recovery
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-black">Choose a New Password</h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor="password" className="mb-2 block text-sm font-medium text-gray-700">
            New Password
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (passwordError) setPasswordError(passwordProblem(e.target.value));
              }}
              onBlur={() => password && setPasswordError(passwordProblem(password))}
              aria-invalid={passwordError ? true : undefined}
              aria-describedby="password-error"
              placeholder="Enter new password"
              className={inputClass(!!passwordError)}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-600 hover:text-gray-700"
            >
              {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>
          {/* Always in the page so screen readers announce it; empty (no space taken) until needed. */}
          <p id="password-error" aria-live="polite" className="mt-2 text-xs leading-5 text-red-700 empty:hidden">
            {passwordError}
          </p>
        </div>

        <div>
          <label htmlFor="confirmPassword" className="mb-2 block text-sm font-medium text-gray-700">
            Confirm New Password
          </label>
          <div className="relative">
            <input
              id="confirmPassword"
              type={showConfirm ? "text" : "password"}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm new password"
              className={inputClass()}
            />
            <button
              type="button"
              onClick={() => setShowConfirm(!showConfirm)}
              aria-label={showConfirm ? "Hide password" : "Show password"}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-600 hover:text-gray-700"
            >
              {showConfirm ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-green-700 px-5 py-4 text-sm font-semibold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Updating Password..." : "Update Password"}
        </button>
      </form>
    </>
  );
}

export default function ResetPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FBF7EF] px-5 py-12">
      <div className="w-full max-w-md rounded-3xl border border-gray-100 bg-white p-7 shadow-xl shadow-black/5 sm:p-10">
        <Link href="/" className="text-2xl font-bold tracking-tight text-[#1F1A14]">
          {SITE_NAME}<span className="text-green-700">.</span>
        </Link>
        {/* useSearchParams needs a Suspense boundary (cacheComponents is on). */}
        <Suspense fallback={null}>
          <ResetPasswordForm />
        </Suspense>
      </div>
    </main>
  );
}
