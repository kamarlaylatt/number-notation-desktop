import { describe, expect, it } from "vitest";

import { detectPlatform, isMobilePlatform } from "./platform";

describe("detectPlatform", () => {
  it("classifies Android before Linux (Android UAs contain both)", () => {
    const ua =
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36";
    expect(detectPlatform(ua)).toBe("android");
  });

  it("classifies desktop operating systems", () => {
    expect(
      detectPlatform("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
    ).toBe("windows");
    expect(
      detectPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36")
    ).toBe("macos");
    expect(detectPlatform("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36")).toBe("linux");
  });

  it("classifies iPhone/iPad as iOS, not macOS, despite the 'Mac OS X' substring", () => {
    const iphone =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15";
    expect(detectPlatform(iphone)).toBe("ios");
    const ipad =
      "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15";
    expect(detectPlatform(ipad)).toBe("ios");
  });

  it("falls back to other for unknown or empty user agents", () => {
    expect(detectPlatform("")).toBe("other");
    expect(detectPlatform("SomeRandomBot/1.0")).toBe("other");
  });
});

describe("isMobilePlatform", () => {
  it("is true for Android and iOS/iPadOS user agents", () => {
    expect(
      isMobilePlatform(
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36"
      )
    ).toBe(true);
    expect(
      isMobilePlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15")
    ).toBe(true);
    expect(
      isMobilePlatform("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15")
    ).toBe(true);
  });

  it("is false for desktop and unknown user agents", () => {
    expect(
      isMobilePlatform("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
    ).toBe(false);
    expect(
      isMobilePlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36")
    ).toBe(false);
    expect(isMobilePlatform("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36")).toBe(false);
    expect(isMobilePlatform("")).toBe(false);
  });
});
