
"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { loginPath } from "@/lib/navigation";
import {
  UserRound,
  ShieldCheck,
  LockKeyhole,
  Save,
  CheckCircle,
  AlertCircle,
} from "lucide-react";

import ChangePasswordForm from "@/components/account/ChangePasswordForm";
import { useAuth } from "@/context/AuthContext";
import { apiErrorMessage } from "@/lib/api/client";
import { PROFILE_NAME_MAX, profileNameError } from "@/lib/profile";
import {
  confirmTwoFactorDisable,
  confirmTwoFactorEnable,
  requestTwoFactorDisable,
  requestTwoFactorEnable,
} from "@/services/auth.services";

export default function AdminSettingsPage() {
  const router = useRouter();
  const { user, isLoading, endedByLogout } = useAuth();

  useEffect(() => {
    if (!isLoading && (!user || user.role !== "admin")) {
      router.replace(user ? "/" : endedByLogout ? "/login" : loginPath("/admin/settings"));
    }
  }, [user, isLoading, router, endedByLogout]);

  if (isLoading || !user || user.role !== "admin") {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-sm text-gray-600">Loading settings...</p>
      </div>
    );
  }

  return <AdminSettingsForm user={user} />;
}

function AdminSettingsForm({
  user,
}: {
  user: NonNullable<ReturnType<typeof useAuth>["user"]>;
}) {
  const { updateProfile, refreshUser } = useAuth();

  const [name, setName] = useState(() => user.username || "");
  const [profileSaving, setProfileSaving] = useState(false);

  // Real 2FA state comes from the account. Changing it takes an emailed code.
  const twoFactorEnabled = user.twoFactorEnabled;
  const [twoFactorStep, setTwoFactorStep] = useState<"idle" | "code">("idle");
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [twoFactorBusy, setTwoFactorBusy] = useState(false);
  const [twoFactorMessage, setTwoFactorMessage] = useState("");
  const [twoFactorError, setTwoFactorError] = useState("");

  const startTwoFactorChange = async () => {
    if (twoFactorBusy) return;
    setTwoFactorError("");
    setTwoFactorMessage("");
    setTwoFactorBusy(true);
    try {
      await (twoFactorEnabled ? requestTwoFactorDisable() : requestTwoFactorEnable());
      setTwoFactorStep("code");
      setTwoFactorMessage(
        "If a code can be sent right now, it's on its way to your email. It expires in 10 minutes."
      );
    } catch (err) {
      setTwoFactorError(apiErrorMessage(err));
    } finally {
      setTwoFactorBusy(false);
    }
  };

  const confirmTwoFactorChange = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (twoFactorBusy) return;
    setTwoFactorError("");
    if (!/^\d{6}$/.test(twoFactorCode.trim())) {
      setTwoFactorError("Enter the 6-digit code from your email.");
      return;
    }
    setTwoFactorBusy(true);
    const wasEnabled = twoFactorEnabled;
    try {
      const code = twoFactorCode.trim();
      await (wasEnabled ? confirmTwoFactorDisable(code) : confirmTwoFactorEnable(code));
    } catch (err) {
      setTwoFactorError(apiErrorMessage(err));
      setTwoFactorBusy(false);
      return;
    }

    // The change is saved. A failed reload only delays the switch, so it isn't reported as an error.
    setTwoFactorStep("idle");
    setTwoFactorCode("");
    setTwoFactorMessage(
      wasEnabled ? "Two-factor authentication is off." : "Two-factor authentication is on."
    );
    try {
      await refreshUser();
    } catch {
      setTwoFactorMessage(
        `${wasEnabled ? "Two-factor authentication is off." : "Two-factor authentication is on."} Reload the page to see the switch update.`
      );
    } finally {
      setTwoFactorBusy(false);
    }
  };


  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState("");


  const handleProfileSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (profileSaving) return;

    setProfileMessage("");
    setProfileError("");

    const invalid = profileNameError(name);
    if (invalid) {
      setProfileError(invalid);
      return;
    }

    setProfileSaving(true);
    try {
      await updateProfile(name);
      setName(name.trim());
      setProfileMessage("Your name has been updated.");
    } catch (err) {
      setProfileError(apiErrorMessage(err));
    } finally {
      setProfileSaving(false);
    }
  };


  return (
    <div className="mx-auto max-w-5xl space-y-7">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">
          Admin Settings
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Manage your administrator profile and security preferences.
        </p>
      </div>

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="flex items-center gap-3 border-b border-gray-100 p-5">
          <div className="rounded-lg bg-green-50 p-2.5 text-green-700">
            <UserRound size={21} />
          </div>

          <div>
            <h2 className="font-semibold text-gray-900">
              Profile Information
            </h2>
            <p className="text-sm text-gray-600">
              Update your administrator details.
            </p>
          </div>
        </div>

        <form onSubmit={handleProfileSubmit} className="space-y-5 p-5">
          <div className="flex flex-col items-center gap-3 rounded-xl bg-gray-50 p-5 sm:flex-row">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-green-700 text-2xl font-bold text-white">
              {name.trim().charAt(0).toUpperCase() || "A"}
            </div>

            <div className="text-center sm:text-left">
              <p className="font-semibold text-gray-900">
                {name || "Administrator"}
              </p>
              <p className="text-sm text-gray-600">{user.email}</p>
              <span className="mt-2 inline-block rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700">
                Administrator
              </span>
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label="Full Name" htmlFor="admin-name">
              <input
                id="admin-name"
                autoComplete="name"
                maxLength={PROFILE_NAME_MAX}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Enter your name"
                className="settings-input"
                required
              />
            </FormField>

            <FormField label="Email Address" htmlFor="admin-email">
              <input
                id="admin-email"
                value={user.email}
                readOnly
                className="settings-input cursor-not-allowed bg-gray-50 text-gray-600"
              />
            </FormField>
          </div>

          {profileMessage && (
            <Message type="success" message={profileMessage} />
          )}

          {profileError && (
            <Message type="error" message={profileError} />
          )}

          <div className="flex justify-end border-t border-gray-100 pt-5">
            <button
              type="submit"
              disabled={profileSaving || name.trim() === user.username}
              className="inline-flex items-center gap-2 rounded-lg bg-green-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Save size={17} />
              {profileSaving ? "Saving..." : "Save Profile"}
            </button>
          </div>
        </form>
      </section>

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="flex items-center gap-3 border-b border-gray-100 p-5">
          <div className="rounded-lg bg-blue-50 p-2.5 text-blue-700">
            <LockKeyhole size={21} />
          </div>

          <div>
            <h2 className="font-semibold text-gray-900">
              Change Password
            </h2>
            <p className="text-sm text-gray-600">
              Update your administrator password.
            </p>
          </div>
        </div>

        <div className="p-5">
          <ChangePasswordForm idPrefix="admin-pw" />
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="flex items-center gap-3 border-b border-gray-100 p-5">
          <div className="rounded-lg bg-purple-50 p-2.5 text-purple-700">
            <ShieldCheck size={21} />
          </div>

          <div>
            <h2 className="font-semibold text-gray-900">
              Two-Factor Authentication
            </h2>
            <p className="text-sm text-gray-600">
              Additional security for your administrator account.
            </p>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
          <div>
            <p className="font-medium text-gray-900">
              Enable two-factor authentication
            </p>
            <p className="mt-1 max-w-xl text-sm text-gray-600">
              Add an extra verification step when signing in to your admin
              account.
            </p>

            {twoFactorMessage && (
              <p className="mt-3 text-xs text-gray-600">{twoFactorMessage}</p>
            )}
            {twoFactorError && (
              <p role="alert" className="mt-3 text-xs text-red-700">
                {twoFactorError}
              </p>
            )}

            {twoFactorStep === "code" && (
              <form onSubmit={confirmTwoFactorChange} className="mt-4 flex flex-wrap items-center gap-3">
                <label htmlFor="two-factor-settings-code" className="sr-only">
                  Verification code
                </label>
                <input
                  id="two-factor-settings-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={twoFactorCode}
                  onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="123456"
                  className="w-36 rounded-lg border border-gray-500 px-3 py-2 text-sm tracking-[0.3em] text-gray-700 outline-none focus:border-green-700"
                />
                <button
                  type="submit"
                  disabled={twoFactorBusy}
                  className="rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {twoFactorEnabled ? "Turn off" : "Turn on"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTwoFactorStep("idle");
                    setTwoFactorCode("");
                    setTwoFactorError("");
                    setTwoFactorMessage("");
                  }}
                  className="text-sm text-gray-600 hover:text-gray-900"
                >
                  Cancel
                </button>
              </form>
            )}
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={twoFactorEnabled}
            disabled={twoFactorBusy || twoFactorStep === "code"}
            onClick={startTwoFactorChange}
            className={`relative h-7 w-12 shrink-0 rounded-full transition disabled:cursor-not-allowed disabled:opacity-60 ${
              twoFactorEnabled ? "bg-green-700" : "bg-gray-300"
            }`}
            aria-label="Toggle two-factor authentication"
          >
            <span
              className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${
                twoFactorEnabled ? "left-6" : "left-1"
              }`}
            />
          </button>
        </div>

        <div className="border-t border-gray-100 bg-gray-50 px-5 py-3">
          <p className="flex items-center gap-2 text-xs text-gray-600">
            <CheckCircle size={15} className="text-green-700" />
            {twoFactorEnabled
              ? "Two-factor authentication is on: logging in asks for an emailed code."
              : "Two-factor authentication is currently disabled."}
          </p>
        </div>
      </section>
    </div>
  );
}

function FormField({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-2 block text-sm font-medium text-gray-700">
        {label}
      </label>
      {children}
    </div>
  );
}

function Message({
  type,
  message,
}: {
  type: "success" | "error";
  message: string;
}) {
  return (
    <div
      className={`flex items-center gap-2 rounded-lg p-3 text-sm ${
        type === "success"
          ? "bg-green-50 text-green-700"
          : "bg-red-50 text-red-700"
      }`}
    >
      {type === "success" ? (
        <CheckCircle size={17} />
      ) : (
        <AlertCircle size={17} />
      )}
      {message}
    </div>
  );
}
