"use client";

import { useEffect, useState } from "react";

export interface MotionPrefs {
  reduced: boolean;
  hidden: boolean;
  saveData: boolean;
  webgl2: boolean;
  coarsePointer: boolean;
  smallScreen: boolean;
  ready: boolean;
}

const initial: MotionPrefs = {
  reduced: false,
  hidden: false,
  saveData: false,
  webgl2: false,
  coarsePointer: false,
  smallScreen: false,
  ready: false,
};

function detectWebGL2() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2"));
  } catch {
    return false;
  }
}

export function useMotionPrefs(): MotionPrefs {
  const [state, setState] = useState<MotionPrefs>(initial);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const coarse = window.matchMedia("(pointer: coarse)");
    const small = window.matchMedia("(max-width: 640px)");
    const update = () => {
      const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
      setState({
        reduced: reduce.matches,
        hidden: document.hidden,
        saveData: Boolean(connection?.saveData),
        webgl2: detectWebGL2(),
        coarsePointer: coarse.matches,
        smallScreen: small.matches,
        ready: true,
      });
    };
    update();
    reduce.addEventListener("change", update);
    coarse.addEventListener("change", update);
    small.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      reduce.removeEventListener("change", update);
      coarse.removeEventListener("change", update);
      small.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  return state;
}
