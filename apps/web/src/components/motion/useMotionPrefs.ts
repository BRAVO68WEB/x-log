"use client";

import { useEffect, useState } from "react";

export interface MotionPrefs {
  reduced: boolean;
  hidden: boolean;
  saveData: boolean;
  webgl2: boolean;
  ready: boolean;
}

const initial: MotionPrefs = {
  reduced: false,
  hidden: false,
  saveData: false,
  webgl2: false,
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
    const update = () => {
      const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
      setState({
        reduced: reduce.matches,
        hidden: document.hidden,
        saveData: Boolean(connection?.saveData),
        webgl2: detectWebGL2(),
        ready: true,
      });
    };
    update();
    reduce.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      reduce.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  return state;
}
