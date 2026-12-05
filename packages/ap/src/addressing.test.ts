import { describe, expect, test } from "bun:test";
import {
  activityPubDistribution,
  addressingForVisibility,
  createArticleObjectSync,
  createDeleteActivity,
} from "./index";

describe("activityPubDistribution", () => {
  test("public posts are in the outbox and delivered", () => {
    expect(activityPubDistribution("public")).toEqual({
      visibility: "public",
      inPublicOutbox: true,
      anonymousObject: true,
      deliver: true,
    });
    expect(activityPubDistribution(undefined).visibility).toBe("public");
  });

  test("unlisted posts are fetchable by id but absent from the public outbox", () => {
    expect(activityPubDistribution("unlisted")).toEqual({
      visibility: "unlisted",
      inPublicOutbox: false,
      anonymousObject: true,
      deliver: true,
    });
  });

  test("private and followers-only posts never leave the instance", () => {
    for (const visibility of ["private", "followers"]) {
      expect(activityPubDistribution(visibility)).toEqual({
        visibility: "private",
        inPublicOutbox: false,
        anonymousObject: false,
        deliver: false,
      });
    }
  });
});

describe("addressingForVisibility", () => {
  const followers = "https://example.com/ap/users/ada/followers";
  const Public = "https://www.w3.org/ns/activitystreams#Public";

  test("public addresses Public and cc followers", () => {
    expect(addressingForVisibility("public", followers)).toEqual({
      to: [Public],
      cc: [followers],
    });
  });

  test("unlisted addresses followers and cc Public", () => {
    expect(addressingForVisibility("unlisted", followers)).toEqual({
      to: [followers],
      cc: [Public],
    });
  });

  test("private addresses followers only", () => {
    expect(addressingForVisibility("private", followers)).toEqual({
      to: [followers],
      cc: [],
    });
  });

  test("article and delete activities keep that audience", () => {
    const article = createArticleObjectSync(
      "1",
      "https://example.com/ap/users/ada",
      "Hello",
      "<p>Hi</p>",
      new Date("2026-01-01T00:00:00.000Z"),
      [],
      "example.com",
      undefined,
      null,
      { visibility: "unlisted", followersUrl: followers }
    );
    expect(article.to).toEqual([followers]);
    expect(article.cc).toEqual([Public]);

    const del = createDeleteActivity(
      "https://example.com/ap/activities/d",
      "https://example.com/ap/users/ada",
      article.id,
      followers,
      "private"
    );
    expect(del.type).toBe("Delete");
    expect(del.to).toEqual([followers]);
    expect(del.cc).toEqual([]);
  });
});
