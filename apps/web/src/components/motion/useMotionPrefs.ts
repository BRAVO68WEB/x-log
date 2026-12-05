"use client";

import { useEffect, useState } from "react";
import { usePrefersReducedMotion } from "@/components/motion/usePrefersReducedMotion";

export interface MotionPrefs {
  ready: boolean;
  reduced: boolean;
  hidden: boolean;
  saveData: boolean;
  webgl2: boolean;
  coarsePointer: boolean;
  smallScreen: boolean;
}

const initialPrefs: MotionPrefs = {
  ready: false,
  reduced: false,
  hidden: false,
  saveData: false,
  webgl2: false,
  coarsePointer: false,
  smallScreen: false,
};

let webgl2Cache: boolean | null = null;

function detectWebgl2(): boolean {
  if (webgl2Cache !== null) return webgl2Cache;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2");
    webgl2Cache = Boolean(gl);
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    webgl2Cache = false;
  }
  return webgl2Cache;
}

type NetworkInformation = { saveData?: boolean };

export function useMotionPrefs(): MotionPrefs {
  const reduced = usePrefersReducedMotion();
  const [prefs, setPrefs] = useState<MotionPrefs>(initialPrefs);

  useEffect(() => {
    const coarse = window.matchMedia("(pointer: coarse)");
    const small = window.matchMedia("(max-width: 767px)");
    const connection = (navigator as Navigator & { connection?: NetworkInformation }).connection;

    const read = () => {
      setPrefs({
        ready: true,
        reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        hidden: document.hidden,
        saveData: Boolean(connection?.saveData),
        webgl2: detectWebgl2(),
        coarsePointer: coarse.matches,
        smallScreen: small.matches,
      });
    };

    read();
    coarse.addEventListener("change", read);
    small.addEventListener("change", read);
    const onVisibility = () => {
      setPrefs((current) => ({ ...current, hidden: document.hidden }));
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      coarse.removeEventListener("change", read);
      small.removeEventListener("change", read);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return {
    ...prefs,
    reduced: prefs.ready ? prefs.reduced || reduced : reduced,
  };
}
