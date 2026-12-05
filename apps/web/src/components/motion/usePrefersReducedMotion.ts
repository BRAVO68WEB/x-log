"use client";

import { useSyncExternalStore } from "react";
import { useReducedMotion } from "framer-motion";

function subscribe(): () => void {
  return () => {};
}

function mountedOnClient(): boolean {
  return true;
}

function mountedOnServer(): boolean {
  return false;
}

/**
 * True only after hydration, and only when the user asked for reduced motion.
 * The server snapshot stays false so the first paint matches. The stylesheet
 * already stops decorative CSS when the media query matches.
 */
export function usePrefersReducedMotion(): boolean {
  const mounted = useSyncExternalStore(subscribe, mountedOnClient, mountedOnServer);
  const preference = useReducedMotion();
  return mounted && preference === true;
}
