import { describe, expect, test } from "bun:test";
import { appearanceIsLight, themeFieldColors } from "./theme-field";
import { landingFieldMode, profileIsInstanceLanding } from "./landing-field";
import { canManageFollowerDelivery } from "./delivery-control";
import { brandMarkIsInteractive, shouldMountBrandWebgl } from "./brand-mark";

describe("themeFieldColors", () => {
  test("uses aurora swatches and stays dark", () => {
    const field = themeFieldColors("aurora");
    expect(field.lightMode).toBe(false);
    expect(field.colors.slice(0, 4)).toEqual(["#360185", "#8F0177", "#DE1A58", "#F4B342"]);
    expect(field.baseColor).toBe("#8F0177");
  });

  test("uses the ink swatch as the base on a light theme", () => {
    const field = themeFieldColors("xlog-default");
    expect(field.lightMode).toBe(true);
    expect(field.baseColor).toBe("#26251e");
  });

  test("appends a foreground token once", () => {
    const field = themeFieldColors("aurora", { foreground: "hsl(39 100% 95%)" });
    expect(field.colors.at(-1)).toBe("hsl(39 100% 95%)");
    const again = themeFieldColors("aurora", { foreground: "#F4B342" });
    expect(again.colors.filter((color) => color === "#F4B342")).toHaveLength(1);
  });

  test("treats system appearance as the OS scheme", () => {
    expect(appearanceIsLight("system", false)).toBe(true);
    expect(appearanceIsLight("system", true)).toBe(false);
    expect(appearanceIsLight("light", true)).toBe(true);
    expect(appearanceIsLight("dark", false)).toBe(false);
  });
});

describe("landingFieldMode", () => {
  test("defaults to the static geometry field", () => {
    expect(landingFieldMode(undefined)).toBe("geometry");
    expect(landingFieldMode("geometry")).toBe("geometry");
    expect(landingFieldMode(" MAGNET ")).toBe("magnet");
  });
});

describe("profileIsInstanceLanding", () => {
  test("is true only for the primary profile when the flag is on", () => {
    const summary = {
      use_profile_as_landing: true,
      primary_profile: { username: "ada" },
    };
    expect(profileIsInstanceLanding(summary, "ada")).toBe(true);
    expect(profileIsInstanceLanding(summary, "grace")).toBe(false);
    expect(
      profileIsInstanceLanding({ ...summary, use_profile_as_landing: false }, "ada")
    ).toBe(false);
  });
});

describe("canManageFollowerDelivery", () => {
  test("allows the profile owner and an admin", () => {
    expect(canManageFollowerDelivery({ username: "ada", role: "author" }, "ada")).toBe(true);
    expect(canManageFollowerDelivery({ username: "root", role: "admin" }, "ada")).toBe(true);
    expect(canManageFollowerDelivery({ username: "grace", role: "author" }, "ada")).toBe(false);
    expect(canManageFollowerDelivery(null, "ada")).toBe(false);
  });
});

describe("brand mark", () => {
  test("keeps the full neon treatment on the hero only", () => {
    expect(brandMarkIsInteractive("hero")).toBe(true);
    expect(brandMarkIsInteractive("nav")).toBe(false);
    expect(brandMarkIsInteractive("footer")).toBe(false);
    expect(brandMarkIsInteractive("tile")).toBe(false);
  });

  test("mounts WebGL only after a capable client allows motion", () => {
    expect(shouldMountBrandWebgl({ ready: true, reduced: false, webgl2: true })).toBe(true);
    expect(shouldMountBrandWebgl({ ready: false, reduced: false, webgl2: true })).toBe(false);
    expect(shouldMountBrandWebgl({ ready: true, reduced: true, webgl2: true })).toBe(false);
    expect(shouldMountBrandWebgl({ ready: true, reduced: false, webgl2: false })).toBe(false);
  });
});
