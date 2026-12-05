import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";

const webRoot = join(import.meta.dir, "../..");

function source(path: string): string {
  return readFileSync(join(webRoot, path), "utf8");
}

const shellEntrypoints = [
  "src/app/layout.tsx",
  "src/components/Navbar.tsx",
  "src/components/Footer.tsx",
  "src/components/index.ts",
];

describe("webgl boundary", () => {
  test("shell entrypoints do not import the WebGL registry copies", () => {
    for (const path of shellEntrypoints) {
      expect(source(path)).not.toContain("components/reactbits");
    }
  });

  test("canvas effects load with next/dynamic and ssr disabled", () => {
    const loaders = [
      "src/components/brand/BrandMark.tsx",
      "src/components/Backgrounds/LoginGlyphs.tsx",
      "src/components/Backgrounds/LandingField.tsx",
      "src/components/Backgrounds/ProfileAscii.tsx",
    ];
    for (const path of loaders) {
      const text = source(path);
      expect(text).toContain('from "next/dynamic"');
      expect(text).toContain("ssr: false");
      expect(text).not.toMatch(/import \w+ from "@\/components\/reactbits\//);
    }
  });
});
