import { gunzipSync, gzipSync } from "node:zlib";
import { describe, expect, test } from "bun:test";
import { decodeProxyBody } from "./proxy-body";

describe("decodeProxyBody", () => {
  test("leaves plain JSON unchanged", () => {
    const body = Buffer.from('{"instance_name":"xLog"}');
    expect(decodeProxyBody(body, null).toString()).toBe(body.toString());
  });

  test("gunzips a body whose encoding header was stripped", () => {
    const json = Buffer.from('{"instance_name":"xLog"}');
    const gzip = gzipSync(json);
    expect(decodeProxyBody(gzip, null).toString()).toBe(json.toString());
    expect(gunzipSync(gzip).toString()).toBe(json.toString());
  });

  test("returns the original bytes when a gzip header is stale", () => {
    const json = Buffer.from('{"ok":true}');
    expect(decodeProxyBody(json, "gzip").toString()).toBe(json.toString());
  });
});
