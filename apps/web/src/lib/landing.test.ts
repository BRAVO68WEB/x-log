import { describe, expect, test } from "bun:test";
import { instanceApiCandidates } from "./landing";

describe("instanceApiCandidates", () => {
  test("uses only configured API URLs", () => {
    expect(
      instanceApiCandidates({
        BACKEND_API_URL: "https://api.example",
        NEXT_PUBLIC_API_URL: "https://public.example/",
      })
    ).toEqual([
      "https://api.example/api/public/instance",
      "https://public.example/api/public/instance",
    ]);
  });

  test("does not accept a request origin", () => {
    const urls = instanceApiCandidates({
      BACKEND_API_URL: "http://127.0.0.1:8080",
    });
    expect(urls).toEqual(["http://127.0.0.1:8080/api/public/instance"]);
    expect(urls.some((url) => url.includes("evil.example"))).toBe(false);
  });

  test("dedupes identical configured URLs", () => {
    expect(
      instanceApiCandidates({
        BACKEND_API_URL: "https://api.example/",
        NEXT_PUBLIC_API_URL: "https://api.example",
      })
    ).toEqual(["https://api.example/api/public/instance"]);
  });
});
