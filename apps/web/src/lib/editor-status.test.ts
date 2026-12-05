import { describe, expect, test } from "bun:test";
import { editorStatusLabel } from "./editor-status";

const formatTime = () => "3:04 PM";

describe("editorStatusLabel", () => {
  test("prefers the in-flight save", () => {
    expect(
      editorStatusLabel(
        { saving: true, savedAt: new Date("2026-01-01T00:00:00Z"), published: true },
        formatTime
      )
    ).toBe("Saving");
  });

  test("shows the last save time", () => {
    expect(
      editorStatusLabel(
        { saving: false, savedAt: new Date("2026-01-01T00:00:00Z"), published: false },
        formatTime
      )
    ).toBe("Saved 3:04 PM");
  });

  test("falls back to publication state", () => {
    expect(editorStatusLabel({ saving: false, savedAt: null, published: false }, formatTime)).toBe(
      "Unpublished"
    );
    expect(editorStatusLabel({ saving: false, savedAt: null, published: true }, formatTime)).toBe(
      "Published"
    );
  });
});
