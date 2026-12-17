import { describe, expect, it } from "vitest";

import {
  APP_DOWNLOAD_TARGETS,
  classifyDownloadLink,
  normalizeDownloadUrl,
} from "./app-downloads";

describe("normalizeDownloadUrl", () => {
  it("treats unset and blank values as not configured", () => {
    expect(normalizeDownloadUrl(undefined)).toBeNull();
    expect(normalizeDownloadUrl(null)).toBeNull();
    expect(normalizeDownloadUrl("")).toBeNull();
    expect(normalizeDownloadUrl("   \n")).toBeNull();
  });

  it("trims surrounding whitespace from a pasted env value", () => {
    expect(normalizeDownloadUrl("  https://example.com/app.apk\n")).toBe(
      "https://example.com/app.apk"
    );
  });

  it("accepts http and https URLs unchanged", () => {
    expect(normalizeDownloadUrl("http://localhost:1420/x")).toBe("http://localhost:1420/x");
    expect(
      normalizeDownloadUrl("https://play.google.com/store/apps/details?id=com.example")
    ).toBe("https://play.google.com/store/apps/details?id=com.example");
  });

  it("rejects non-http schemes, relative paths, and unparsable text", () => {
    expect(normalizeDownloadUrl("ftp://example.com/app")).toBeNull();
    expect(normalizeDownloadUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeDownloadUrl("/download")).toBeNull();
    expect(normalizeDownloadUrl("not a url")).toBeNull();
  });
});

describe("classifyDownloadLink", () => {
  it("recognizes the Play Store and App Store by exact host", () => {
    expect(
      classifyDownloadLink("https://play.google.com/store/apps/details?id=com.example")
    ).toBe("google-play");
    expect(classifyDownloadLink("https://apps.apple.com/app/example/id123")).toBe(
      "app-store"
    );
    expect(classifyDownloadLink("https://itunes.apple.com/app/example/id123")).toBe(
      "app-store"
    );
  });

  it("treats any other host as a direct (non-store) link", () => {
    expect(classifyDownloadLink("https://example.com/app.apk")).toBe("direct");
    expect(classifyDownloadLink("https://example.com/releases/v1/app.dmg")).toBe(
      "direct"
    );
    // Lookalike hosts must not pass as a store.
    expect(classifyDownloadLink("https://play.google.com.evil.example/x")).toBe(
      "direct"
    );
    expect(classifyDownloadLink("https://apps.apple.com.evil.example/x")).toBe(
      "direct"
    );
  });

  it("degrades unparsable input to direct instead of throwing", () => {
    expect(classifyDownloadLink("not a url")).toBe("direct");
    expect(classifyDownloadLink("")).toBe("direct");
  });
});

describe("APP_DOWNLOAD_TARGETS", () => {
  it("lists each platform once, in display order", () => {
    expect(APP_DOWNLOAD_TARGETS.map((t) => t.platform)).toEqual([
      "android",
      "ios",
      "windows",
      "macos",
      "linux",
      "web",
    ]);
  });

  it("every configured URL is a normalized http(s) URL or null", () => {
    for (const target of APP_DOWNLOAD_TARGETS) {
      if (target.url !== null) {
        expect(normalizeDownloadUrl(target.url)).toBe(target.url);
      }
    }
  });
});
