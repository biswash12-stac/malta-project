"use client";

// Change the signed-in user's password (POST /auth/change-password). Used on the customer account page
// and in the admin settings. The backend checks the current password and the full policy.
import { useRef, useState, type FormEvent } from "react";

import {
  changePasswordErrors,
  changePasswordServerErrors,
  type ChangePasswordErrors,
  type ChangePasswordField,
} from "@/lib/change-password";
import { changePassword } from "@/services/auth.services";

const FIELDS: { field: ChangePasswordField; label: string; autoComplete: string }[] = [
  { field: "current", label: "Current password", autoComplete: "current-password" },
  { field: "next", label: "New password", autoComplete: "new-password" },
  { field: "confirm", label: "Confirm new password", autoComplete: "new-password" },
];

export default function ChangePasswordForm({ idPrefix = "pw" }: { idPrefix?: string }) {
  const [values, setValues] = useState({ current: "", next: "", confirm: "" });
  const [errors, setErrors] = useState<ChangePasswordErrors>({});
  const [formError, setFormError] = useState("");
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false); // a fast double click can't send two changes
  const idOf = (field: ChangePasswordField) => `${idPrefix}-${field}`;

  const focusFirst = (found: ChangePasswordErrors) => {
    const first = FIELDS.find(({ field }) => found[field]);
    if (first) window.setTimeout(() => document.getElementById(idOf(first.field))?.focus(), 0);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting.current) return;
    setDone(false);
    setFormError("");
    const found = changePasswordErrors(values);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      focusFirst(found);
      return;
    }
    submitting.current = true;
    setSaving(true);
    try {
      await changePassword(values.current, values.next);
      setValues({ current: "", next: "", confirm: "" });
      setDone(true);
    } catch (err) {
      const { fields, form } = changePasswordServerErrors(err);
      setErrors(fields);
      setFormError(form);
      // A rejected current password is cleared, so the next try starts fresh.
      if (fields.current) setValues((v) => ({ ...v, current: "" }));
      focusFirst(fields);
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <fieldset disabled={saving} className="space-y-5">
        {FIELDS.map(({ field, label, autoComplete }) => (
          <div key={field}>
            <label htmlFor={idOf(field)} className="mb-2 block text-sm font-medium text-gray-700">
              {label}
            </label>
            <input
              id={idOf(field)}
              type="password"
              autoComplete={autoComplete}
              value={values[field]}
              onChange={(e) => {
                setValues((v) => ({ ...v, [field]: e.target.value }));
                setDone(false);
                if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
              }}
              aria-invalid={errors[field] ? true : undefined}
              aria-describedby={errors[field] ? `${idOf(field)}-error` : undefined}
              className={`w-full rounded-lg border bg-white px-4 py-3 text-sm text-gray-800 outline-none transition ${
                errors[field] ? "border-red-600 focus:border-red-600" : "border-gray-200 focus:border-black"
              }`}
            />
            {errors[field] && (
              <p id={`${idOf(field)}-error`} className="mt-1 text-xs text-red-700">
                {errors[field]}
              </p>
            )}
          </div>
        ))}
        <p className="text-xs text-gray-600">
          At least 8 characters, with an uppercase letter, a number and a special character. Other devices
          are signed out.
        </p>
      </fieldset>

      <div aria-live="polite">
        {formError && (
          <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {formError}
          </p>
        )}
        {done && (
          <p className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">
            Your password has been changed. Other devices have been signed out.
          </p>
        )}
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-gray-800 disabled:opacity-60"
        >
          {saving ? "Changing…" : "Change password"}
        </button>
      </div>
    </form>
  );
}
