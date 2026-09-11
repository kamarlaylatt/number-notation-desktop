import { describe, expect, it } from "vitest";

import {
  ApiError,
  apiErrorToMessage,
  buildDonationFormData,
  describeErrorBody,
  joinApiUrl,
  normalizeBaseUrl,
} from "@/lib/api";

describe("normalizeBaseUrl", () => {
  it("treats unset, empty and whitespace-only values as not configured", () => {
    expect(normalizeBaseUrl(undefined)).toBe("");
    expect(normalizeBaseUrl("")).toBe("");
    expect(normalizeBaseUrl("   ")).toBe("");
  });

  it("strips one or more trailing slashes", () => {
    expect(normalizeBaseUrl("https://api.example.com/")).toBe("https://api.example.com");
    expect(normalizeBaseUrl("https://api.example.com///")).toBe("https://api.example.com");
  });

  it("keeps a path prefix and trims surrounding whitespace", () => {
    expect(normalizeBaseUrl("  https://api.example.com/v1/  ")).toBe("https://api.example.com/v1");
  });
});

describe("joinApiUrl", () => {
  const base = "https://api.example.com";

  it("adds exactly one slash whether or not the path has a leading one", () => {
    expect(joinApiUrl(base, "/api/songs")).toBe("https://api.example.com/api/songs");
    expect(joinApiUrl(base, "api/songs")).toBe("https://api.example.com/api/songs");
  });

  it("omits the query string entirely when there is nothing to send", () => {
    expect(joinApiUrl(base, "/api/songs")).toBe("https://api.example.com/api/songs");
    expect(joinApiUrl(base, "/api/songs", {})).toBe("https://api.example.com/api/songs");
    expect(joinApiUrl(base, "/api/songs", { q: undefined })).toBe(
      "https://api.example.com/api/songs",
    );
  });

  it("serializes and encodes query values, dropping only undefined ones", () => {
    expect(joinApiUrl(base, "/api/songs", { page: 2, all: false, search: "a b&c" })).toBe(
      "https://api.example.com/api/songs?page=2&all=false&search=a+b%26c",
    );
  });
});

describe("describeErrorBody", () => {
  const json = "application/json; charset=utf-8";

  it("passes through the backend's { message } shape", () => {
    expect(describeErrorBody(401, json, '{"message":"Unauthorized"}')).toBe("Unauthorized");
  });

  it("falls back to a generic line for an HTML body (the unhandled-500 case)", () => {
    expect(describeErrorBody(500, "text/html; charset=utf-8", "<!DOCTYPE html><pre>Error")).toBe(
      "Request failed (500)",
    );
  });

  it("never throws on an empty, malformed or unexpected body", () => {
    expect(describeErrorBody(500, json, "")).toBe("Request failed (500)");
    expect(describeErrorBody(500, json, "{oops")).toBe("Request failed (500)");
    expect(describeErrorBody(404, json, '{"error":"nope"}')).toBe("Request failed (404)");
    expect(describeErrorBody(404, json, '{"message":"   "}')).toBe("Request failed (404)");
    expect(describeErrorBody(404, json, "null")).toBe("Request failed (404)");
    expect(describeErrorBody(404, null, '{"message":"Song not found"}')).toBe("Song not found");
  });

  it("caps a runaway server message so it can't become the whole toast", () => {
    const long = "x".repeat(500);
    expect(describeErrorBody(500, json, JSON.stringify({ message: long })).length).toBe(200);
  });
});

describe("ApiError", () => {
  it("survives instanceof checks and carries its status and body", () => {
    const err = new ApiError("http", "Unauthorized", { status: 401, body: { message: "Unauthorized" } });
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe("ApiError");
    expect(err.kind).toBe("http");
    expect(err.status).toBe(401);
    expect(err.body).toEqual({ message: "Unauthorized" });
  });
});

describe("apiErrorToMessage", () => {
  it("gives each failure kind its own sentence", () => {
    const messages = (["not-configured", "network", "timeout", "malformed"] as const).map((kind) =>
      apiErrorToMessage(new ApiError(kind, "raw")),
    );
    expect(new Set(messages).size).toBe(messages.length);
    expect(messages.every((m) => m.length > 0 && m !== "raw")).toBe(true);
  });

  it("shows the server's own message for an http failure", () => {
    expect(apiErrorToMessage(new ApiError("http", "Song not found", { status: 404 }))).toBe(
      "Song not found",
    );
  });

  it("falls back to String() for anything that isn't an ApiError", () => {
    expect(apiErrorToMessage(new Error("boom"))).toBe("Error: boom");
    expect(apiErrorToMessage("boom")).toBe("boom");
  });
});

describe("buildDonationFormData", () => {
  const screenshot = new File(["fake-bytes"], "proof.png", { type: "image/png" });

  it("sets every required field, keyed exactly as the backend expects", () => {
    const formData = buildDonationFormData({
      name: "Kamar",
      amount: "5000 MMK",
      description: "Thanks!",
      donationMethodId: 3,
      screenshot,
    });

    expect(formData.get("name")).toBe("Kamar");
    expect(formData.get("amount")).toBe("5000 MMK");
    expect(formData.get("description")).toBe("Thanks!");
    expect(formData.get("donationMethodId")).toBe("3");
    expect(formData.get("screenshot")).toBe(screenshot);
    expect(formData.has("email")).toBe(false);
  });

  it("omits email entirely rather than sending an empty string when not given", () => {
    const formData = buildDonationFormData({
      name: "Kamar",
      amount: "5000 MMK",
      email: "",
      description: "Thanks!",
      donationMethodId: 1,
      screenshot,
    });

    expect(formData.has("email")).toBe(false);
  });

  it("includes email when given", () => {
    const formData = buildDonationFormData({
      name: "Kamar",
      amount: "5000 MMK",
      email: "kamar@gmail.com",
      description: "Thanks!",
      donationMethodId: 2,
      screenshot,
    });

    expect(formData.get("email")).toBe("kamar@gmail.com");
  });
});
