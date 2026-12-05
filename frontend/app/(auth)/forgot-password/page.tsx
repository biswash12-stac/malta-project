"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiErrorMessage } from "@/lib/api/client";
import { SITE_NAME } from "@/lib/site";

// Step 1 of a password reset: the backend emails a 30-minute link to /reset-password.
// It answers the same way whether or not the email has an account, so this page never says which.
export default function ForgotPasswordPage() {
  const { requestPasswordReset } = useAuth();

  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (loading) return;
    setError("");

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }

    setLoading(true);
    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch (err) {
      // 429 after 5 requests an hour, per IP or per email.
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FBF7EF] px-5 py-12">
      <div className="w-full max-w-md rounded-3xl border border-gray-100 bg-white p-7 shadow-xl shadow-black/5 sm:p-10">
        <Link href="/" className="text-2xl font-bold tracking-tight text-[#1F1A14]">
          {SITE_NAME}<span className="text-green-700">.</span>
        </Link>

        {sent ? (
          <div className="py-12 text-center">
            <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-[#35C477]/10 text-green-700">
              <CheckCircle2 size={34} />
            </div>

            <h1 className="text-2xl font-bold">Check your email</h1>

            <p className="mt-3 text-sm leading-6 text-gray-600">
              If that email has an account, we&apos;ve sent a link to choose a new password. The link
              expires in 30 minutes.
            </p>

            <Link
              href="/login"
              className="mt-8 flex w-full items-center justify-center rounded-xl bg-green-700 px-5 py-4 text-sm font-semibold text-white transition hover:bg-green-800"
            >
              Back to Login
            </Link>
          </div>
        ) : (
          <>
            <div className="mb-8 mt-12">
              <Link
                href="/login"
                className="mb-7 inline-flex items-center gap-2 text-sm text-gray-600 transition hover:text-green-800"
              >
                <ArrowLeft size={16} />
                Back to login
              </Link>

              <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-green-700">
                Account recovery
              </p>

              <h1 className="text-3xl font-bold tracking-tight text-black">Reset Password</h1>

              <p className="mt-3 text-sm leading-6 text-gray-600">
                Enter your registered email and we&apos;ll send you a link to choose a new password.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label htmlFor="email" className="mb-2 block text-sm font-medium text-gray-700">
                  Email Address
                </label>

                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="malta@gmail.com"
                  className="w-full rounded-xl text-gray-700 border border-gray-500 px-4 py-3.5 text-sm outline-none transition focus:border-green-700 focus:ring-4 focus:ring-green-700/15"
                />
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
                {loading ? "Sending..." : "Send Reset Link"}
              </button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
