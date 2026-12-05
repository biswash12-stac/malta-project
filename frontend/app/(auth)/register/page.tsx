
"use client";

import { useEffect, useRef, useState, type SubmitEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, ArrowRight, Loader2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { postLoginPath, useLocationSearch, withNext } from "@/lib/navigation";
import { SITE_NAME } from "@/lib/site";
import {
  registerServerErrors,
  REGISTER_FIELDS,
  validateRegister,
  validateRegisterField,
  type RegisterErrors,
  type RegisterField,
  type RegisterValues,
} from "@/lib/register-form";

// 16px text on phones and tablets (no zoom when a field is tapped), the original 14px on desktop.
// From lg (laptops) the form is tighter vertically, so the whole card fits a laptop's browser window.
const inputClass = (invalid: boolean) =>
  `w-full rounded-xl border px-4 py-3 text-base outline-none transition-colors focus:ring-4 lg:py-2.5 lg:text-sm ${
    invalid
      ? "border-red-600 focus:border-red-600 focus:ring-red-600/15"
      : "border-gray-500 focus:border-green-700 focus:ring-green-700/15"
  }`;
// Covers the right end of the field, so the show/hide button is a full-size tap target.
const toggleClass =
  "absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-gray-600 transition-colors hover:text-gray-900";
const labelClass = "mb-1.5 block text-sm font-medium lg:mb-1";

// Each field's message line keeps its height when empty, so an error never pushes the form down.
function FieldMessage({ id, message }: { id: string; message?: string }) {
  return (
    <p id={id} aria-live="polite" className="mt-1 min-h-5 text-xs leading-5 text-red-700 lg:mt-0.5 lg:min-h-4 lg:leading-4">
      {message}
    </p>
  );
}

export default function RegisterPage() {
  const router = useRouter();
  const { register, user, isLoading } = useAuth();
  const locationSearch = useLocationSearch();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [errors, setErrors] = useState<RegisterErrors>({});
  const [formError, setFormError] = useState("");
  // After the first submit, every field is re-checked as it changes.
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);

  const values: RegisterValues = { name, email, password, confirmPassword };
  const setters: Record<RegisterField, (value: string) => void> = {
    name: setName,
    email: setEmail,
    password: setPassword,
    confirmPassword: setConfirmPassword,
  };

  // Said as soon as the second password is as long as the first and differs, before submitting.
  const confirmMismatch = confirmPassword.length >= password.length && confirmPassword !== "" && confirmPassword !== password;
  const confirmError = errors.confirmPassword ?? (confirmMismatch ? "Passwords do not match." : undefined);

  // A field with an error is re-checked as it is corrected; the confirmation follows the password.
  const update = (field: RegisterField, value: string) => {
    setters[field](value);
    const next = { ...values, [field]: value };
    setErrors((current) => {
      const updated = { ...current };
      if (current[field] || submitted) updated[field] = validateRegisterField(field, next);
      if (field === "password" && (current.confirmPassword || (submitted && next.confirmPassword))) {
        updated.confirmPassword = validateRegisterField("confirmPassword", next);
      }
      return updated;
    });
  };

  // Leaving a field checks it, unless it was skipped without typing (no nagging while tabbing through).
  const check = (field: RegisterField) => () => {
    if (!values[field] && !submitted) return;
    setErrors((current) => ({ ...current, [field]: validateRegisterField(field, values) }));
  };

  // Where focus goes once a failed submission re-enables the form: a field inside the disabled
  // fieldset can't take focus, so this waits for the render that turns `loading` off.
  const focusAfterSubmit = useRef<RegisterField | "register-submit" | null>(null);
  useEffect(() => {
    if (!loading && focusAfterSubmit.current) {
      document.getElementById(focusAfterSubmit.current)?.focus();
      focusAfterSubmit.current = null;
    }
  }, [loading]);

  const handleRegister = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (loading) return;
    setSubmitted(true);
    setFormError("");

    const found = validateRegister(values);
    setErrors(found);
    const firstInvalid = REGISTER_FIELDS.find((field) => found[field]);
    if (firstInvalid) {
      document.getElementById(firstInvalid)?.focus();
      return;
    }

    setLoading(true);

    // The backend logs the new account in, which sets `user` and redirects below.
    // A taken email is a 409 CONFLICT; a rejected field is a VALIDATION_ERROR naming it (lib/register-form).
    try {
      await register(name, email, password);
    } catch (err) {
      const server = registerServerErrors(err);
      setErrors(server.fields);
      setFormError(server.form);
      // The first field with an error; for a form-wide error, back to the button, so keyboard users
      // don't lose their place (the disabled form dropped the focus). The alert is announced on its own.
      focusAfterSubmit.current = REGISTER_FIELDS.find((field) => server.fields[field]) ?? "register-submit";
      setLoading(false);
    }
  };

  // Redirect from an effect, not during render (same as the login page).
  useEffect(() => {
    if (!isLoading && user) {
      router.replace(postLoginPath(user.role, window.location.search));
    }
  }, [user, isLoading, router]);

  if (isLoading || user) return null;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-200 text-[#1F1A14] sm:px-6 sm:py-10 lg:px-8 lg:py-3">
      <div className="w-full sm:max-w-md lg:max-w-4xl xl:max-w-5xl">
        {/* On phones the form fills the screen without card chrome; from sm up it sits in the card. */}
        <div className="grid w-full overflow-hidden bg-white sm:rounded-3xl sm:border sm:border-gray-100 sm:shadow-xl sm:shadow-black/5 lg:grid-cols-2">

          {/* Desktop-only panel. Its slogan is a paragraph, so the form's heading is the page's
              only h1, on phones too (the panel is hidden there). */}
          <div className="hidden flex-col justify-between bg-ink p-8 text-white lg:flex xl:p-10">
            <Link href="/" className="text-3xl font-bold tracking-tight">
              {SITE_NAME}<span className="text-[#35C477]">.</span>
            </Link>

            <div>
              <p className="mb-4 text-xs font-semibold uppercase tracking-[0.25em] text-[#35C477] xl:text-sm">
                Join the Malta community
              </p>

              <p className="max-w-md text-3xl font-bold leading-tight xl:text-4xl">
                Your next favorite thing is waiting.
              </p>

              <p className="mt-5 max-w-sm leading-7 text-gray-400">
                Create your account and enjoy a simpler way to discover
                products, explore offers, and shop with {SITE_NAME}.
              </p>
            </div>

            <p className="text-sm text-gray-400">
              © 2026 {SITE_NAME}. All rights reserved.
            </p>
          </div>

          <div className="w-full px-5 py-8 sm:px-8 sm:py-8 lg:py-4 xl:px-10">
            <Link
              href="/"
              className="text-2xl font-bold tracking-tight lg:hidden"
            >
              {SITE_NAME}<span className="text-green-700">.</span>
            </Link>

            <div className="mb-6 mt-6 lg:mb-3 lg:mt-0">
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-green-700 sm:text-sm lg:mb-1">
                Get started
              </p>

              <h1 className="text-3xl font-bold tracking-tight">
                Create Account
              </h1>

              <p className="mt-2 text-sm leading-6 text-gray-600 lg:mt-1">
                Create your {SITE_NAME} account and start shopping today.
              </p>
            </div>

            <form onSubmit={handleRegister} noValidate>
              {/* Disabled while submitting: no edits or second submit while the account is created. */}
              <fieldset disabled={loading} className="min-w-0 space-y-3 lg:space-y-1">
                <div>
                  <label htmlFor="name" className={labelClass}>
                    Full Name
                  </label>
                  <input
                    id="name"
                    type="text"
                    autoComplete="name"
                    autoCapitalize="words"
                    enterKeyHint="next"
                    maxLength={100}
                    value={name}
                    onChange={(e) => update("name", e.target.value)}
                    onBlur={check("name")}
                    aria-invalid={errors.name ? true : undefined}
                    aria-describedby="name-error"
                    placeholder="Enter your full name"
                    className={inputClass(!!errors.name)}
                  />
                  <FieldMessage id="name-error" message={errors.name} />
                </div>

                <div>
                  <label htmlFor="email" className={labelClass}>
                    Email Address
                  </label>
                  <input
                    id="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="next"
                    value={email}
                    onChange={(e) => update("email", e.target.value)}
                    onBlur={check("email")}
                    aria-invalid={errors.email ? true : undefined}
                    aria-describedby="email-error"
                    placeholder="you@example.com"
                    className={inputClass(!!errors.email)}
                  />
                  <FieldMessage id="email-error" message={errors.email} />
                </div>

                <div>
                  <label htmlFor="password" className={labelClass}>
                    Password
                  </label>

                  <div className="relative">
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      enterKeyHint="next"
                      value={password}
                      onChange={(e) => update("password", e.target.value)}
                      onBlur={check("password")}
                      aria-invalid={errors.password ? true : undefined}
                      aria-describedby="password-error"
                      placeholder="Create a password"
                      className={`${inputClass(!!errors.password)} pr-12`}
                    />

                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label="Show password"
                      aria-pressed={showPassword}
                      aria-controls="password"
                      className={toggleClass}
                    >
                      {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                    </button>
                  </div>

                  {/* Only after the user leaves the field or submits; it names everything still missing
                      (lib/password-policy, the same rules as the backend) and clears once the password is valid. */}
                  <FieldMessage id="password-error" message={errors.password} />
                </div>

                <div>
                  <label htmlFor="confirmPassword" className={labelClass}>
                    Confirm Password
                  </label>

                  <div className="relative">
                    <input
                      id="confirmPassword"
                      type={showConfirm ? "text" : "password"}
                      autoComplete="new-password"
                      enterKeyHint="go"
                      value={confirmPassword}
                      onChange={(e) => update("confirmPassword", e.target.value)}
                      onBlur={check("confirmPassword")}
                      aria-invalid={confirmError ? true : undefined}
                      aria-describedby="confirm-password-error"
                      placeholder="Confirm your password"
                      className={`${inputClass(!!confirmError)} pr-12`}
                    />

                    <button
                      type="button"
                      onClick={() => setShowConfirm(!showConfirm)}
                      aria-label="Show password"
                      aria-pressed={showConfirm}
                      aria-controls="confirmPassword"
                      className={toggleClass}
                    >
                      {showConfirm ? <EyeOff size={19} /> : <Eye size={19} />}
                    </button>
                  </div>
                  <FieldMessage id="confirm-password-error" message={confirmError} />
                </div>

                <button
                  id="register-submit"
                  type="submit"
                  aria-busy={loading || undefined}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-green-700 px-5 py-3.5 text-sm font-semibold lg:py-3 text-white transition-colors hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading && <Loader2 size={18} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}
                  {loading ? "Creating Account..." : "Create Account"}
                  {!loading && <ArrowRight size={18} />}
                </button>

                <p className="text-center text-xs leading-5 text-gray-600">
                  By creating an account you agree to our{" "}
                  <Link href="/terms" className="font-medium text-green-800 underline">
                    Terms &amp; Conditions
                  </Link>{" "}
                  and{" "}
                  <Link href="/privacy" className="font-medium text-green-800 underline">
                    Privacy Policy
                  </Link>
                  .
                </p>
              </fieldset>

              {/* Errors that belong to no field (rate limit, network, server). Below the button, so the
                  button doesn't move when one appears. */}
              {formError && (
                <p role="alert" className="mt-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                  {formError}
                </p>
              )}
            </form>

            <p className="mt-6 text-center text-sm text-gray-600 lg:mt-3">
              Already have an account?{" "}
              <Link href={withNext("/login", locationSearch)} className="font-semibold text-green-700 hover:underline">
                Login
              </Link>
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
