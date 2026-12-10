"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, UserRound } from "lucide-react";

import { useAuth, type User } from "@/context/AuthContext";
import { userInitials } from "@/lib/user-initials";

const LOGOUT_ERROR = "Couldn't log out. Check your connection and try again.";
// Delay before a mouse leaving the circle or the menu closes it, so a slightly diagonal move
// towards the menu doesn't shut it.
const CLOSE_DELAY_MS = 180;

// logout() throws when the backend can't be reached (it alone clears the httpOnly cookies), so the
// menu only closes and leaves the page once the session has really ended.
function useLogout(onDone: () => void) {
  const { logout } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const logOut = async () => {
    setError(null);
    setBusy(true);
    try {
      await logout();
      onDone();
      router.push("/login");
    } catch {
      setError(LOGOUT_ERROR);
    } finally {
      setBusy(false);
    }
  };

  return { logOut, busy, error };
}

export function InitialsBadge({ user, className = "" }: { user: User; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full bg-green-700 font-bold uppercase text-white ${className}`}
    >
      {userInitials(user)}
    </span>
  );
}

// Desktop and phone header: the circle with the user's initials and its menu.
export default function AccountMenu({ user }: { user: User }) {
  const [open, setOpen] = useState(false);
  // Set when the keyboard opens the menu: focus then moves to its first item.
  const focusFirst = useRef(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPointer = useRef<string>("");
  const menuId = useId();
  const buttonId = useId();
  const { logOut, busy, error } = useLogout(() => setOpen(false));

  // A route change closes the menu (adjusting state while rendering, as the navbar's phone menu does).
  const pathname = usePathname();
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setOpen(false);
  }

  const cancelClose = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };
  const items = () => Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

  useEffect(() => cancelClose, []);

  useEffect(() => {
    if (!open) return;
    if (focusFirst.current) {
      focusFirst.current = false;
      items()[0]?.focus();
    }
    const handlePointer = (event: PointerEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const openWithKeyboard = () => {
    focusFirst.current = true;
    setOpen(true);
  };

  const handleButtonKey = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      openWithKeyboard();
    }
  };

  // Up, Down, Home and End move between the items; Tab leaves the menu and closes it.
  const handleMenuKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const list = items();
    const index = list.indexOf(document.activeElement as HTMLElement);
    const move = (next: number) => {
      event.preventDefault();
      list[(next + list.length) % list.length]?.focus();
    };
    if (event.key === "ArrowDown") move(index + 1);
    else if (event.key === "ArrowUp") move(index - 1);
    else if (event.key === "Home") move(0);
    else if (event.key === "End") move(list.length - 1);
    else if (event.key === "Tab") setOpen(false);
  };

  const name = user.username.trim();
  const initials = userInitials(user);

  return (
    <div
      ref={wrapperRef}
      className="relative"
      onPointerEnter={(event) => {
        if (event.pointerType !== "mouse") return;
        cancelClose();
        setOpen(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== "mouse") return;
        cancelClose();
        closeTimer.current = setTimeout(() => setOpen(false), CLOSE_DELAY_MS);
      }}
    >
      <button
        ref={buttonRef}
        id={buttonId}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        // The visible initials start the name (WCAG 2.5.3), so a voice user can say what they see.
        aria-label={`${initials}, account menu for ${name || user.email}`}
        onPointerDown={(event) => {
          lastPointer.current = event.pointerType;
        }}
        onClick={() => {
          // A mouse has already opened it by hovering, so a click keeps it open; touch and the
          // keyboard (Enter, Space) toggle it, and the keyboard also moves focus into the menu.
          if (lastPointer.current === "mouse") setOpen(true);
          else if (open) setOpen(false);
          else if (lastPointer.current) setOpen(true);
          else openWithKeyboard();
          lastPointer.current = "";
        }}
        onKeyDown={handleButtonKey}
        className={`navbar-icon flex h-10 w-10 items-center justify-center rounded-full ring-2 ring-offset-2 ring-offset-black transition ${
          open ? "ring-[#35C477]" : "ring-white/25 hover:ring-[#35C477]"
        }`}
      >
        <InitialsBadge user={user} className="h-10 w-10 text-sm" />
      </button>

      {open && (
        // pt-2 is the bridge: the panel starts right at the circle's edge, so moving the mouse
        // down into it never crosses a gap that would close the menu.
        <div className="absolute right-0 top-full z-50 pt-2">
          <div className="w-64 overflow-hidden rounded-xl border border-gray-200 bg-white text-gray-900 shadow-xl shadow-black/20">
            <div className="border-b border-gray-200 px-4 py-3">
              {name && <p className="truncate text-sm font-semibold">{name}</p>}
              <p className="truncate text-xs text-gray-600">{user.email}</p>
            </div>

            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              aria-labelledby={buttonId}
              onKeyDown={handleMenuKey}
              className="p-2 space-y-2" // Added padding and spacing for the buttons
            >
              <Link
                href="/account"
                role="menuitem"
                tabIndex={-1}
                onClick={() => setOpen(false)}
                className="flex w-full items-center justify-center gap-3 rounded-xl bg-blue-500 px-4 py-2.5 text-sm font-medium text-white outline-none transition hover:bg-blue-600 focus-visible:bg-blue-600"
              >
                <UserRound size={17} aria-hidden="true" />
                My Profile
              </Link>
              
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={logOut}
                disabled={busy}
                className="flex w-full items-center justify-center gap-3 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-medium text-white outline-none transition hover:bg-emerald-600 focus-visible:bg-emerald-600 disabled:cursor-wait disabled:opacity-60"
              >
                <LogOut size={17} aria-hidden="true" />
                {busy ? "Logging out..." : "Logout"}
              </button>
            </div>

            {error && (
              <p role="alert" className="border-t border-gray-200 px-4 py-2.5 text-xs text-red-700">
                {error}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// The account section at the bottom of the phone menu panel.
export function MobileAccountSection({ user, onDone }: { user: User; onDone: () => void }) {
  const { logOut, busy, error } = useLogout(onDone);
  const name = user.username.trim();

  return (
    <div className="pt-5">
      {/* No top border: the last menu link above already draws the dividing line. */}
      <div className="flex min-w-0 items-center gap-3">
        <InitialsBadge user={user} className="h-11 w-11 text-base" />
        <div className="min-w-0">
          {name && <p className="truncate font-semibold text-slate-900">{name}</p>}
          <p className="truncate text-sm text-slate-600">{user.email}</p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Link
          href="/account"
          onClick={onDone}
          className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-500 text-sm font-semibold text-white transition hover:bg-blue-600"
        >
          <UserRound size={17} aria-hidden="true" />
          My Profile
        </Link>
        <button
          type="button"
          onClick={logOut}
          disabled={busy}
          className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-500 text-sm font-semibold text-white transition hover:bg-emerald-600 disabled:cursor-wait disabled:opacity-60"
        >
          <LogOut size={17} aria-hidden="true" />
          {busy ? "Logging out..." : "Logout"}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}