import { describe, expect, test } from "bun:test";
import { fieldPixelRatio, staggerDelay } from "./motion";
import { pageShellClass } from "./page-shell";

describe("staggerDelay", () => {
  test("caps a long feed at six steps", () => {
    expect(staggerDelay(0)).toBe(0);
    expect(staggerDelay(6)).toBe(0.36);
    expect(staggerDelay(40)).toBe(0.36);
  });

  test("ignores a bad index", () => {
    expect(staggerDelay(Number.NaN)).toBe(0);
    expect(staggerDelay(-2)).toBe(0);
  });
});

describe("fieldPixelRatio", () => {
  test("drops to 1 on a small screen or save-data", () => {
    expect(fieldPixelRatio({ saveData: true, smallScreen: false, interactive: true })).toBe(1);
    expect(fieldPixelRatio({ saveData: false, smallScreen: true, interactive: true })).toBe(1);
    expect(fieldPixelRatio({ saveData: false, smallScreen: false, interactive: true })).toBe(1.25);
    expect(fieldPixelRatio({ saveData: false, smallScreen: false, interactive: false })).toBe(1);
  });
});

describe("pageShellClass", () => {
  test("keeps scan surfaces wide and reading surfaces measured", () => {
    expect(pageShellClass("feed")).toContain("max-w-7xl");
    expect(pageShellClass("profile")).toContain("max-w-6xl");
    expect(pageShellClass("read")).toContain("max-w-6xl");
    expect(pageShellClass("write")).toContain("max-w-7xl");
    expect(pageShellClass("list")).toContain("max-w-3xl");
    expect(pageShellClass("form")).toContain("max-w-4xl");
    expect(pageShellClass("admin")).toContain("max-w-7xl");
  });
});
