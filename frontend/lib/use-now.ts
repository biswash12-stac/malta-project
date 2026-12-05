"use client";

import { useSyncExternalStore } from "react";

// The current time, refreshed every 30 seconds while something on the page uses it. A shared clock
// read through useSyncExternalStore, so rendering stays pure (no Date.now() during render).
const TICK_MS = 30_000;
let current = 0;
let timer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  if (!timer) {
    current = Date.now();
    timer = setInterval(() => {
      current = Date.now();
      listeners.forEach((notify) => notify());
    }, TICK_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
};

const getSnapshot = () => {
  if (current === 0) current = Date.now();
  return current;
};

// 0 on the server: pages that use it render their time-dependent parts only in the browser.
export const useNow = () => useSyncExternalStore(subscribe, getSnapshot, () => 0);
