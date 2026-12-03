import { describe, expect, it } from "vitest";
import { describeRecentFile, recentFileDisplayName } from "@/lib/recent-files";

describe("describeRecentFile", () => {
  it("splits a desktop path into its filename and the path itself", () => {
    expect(describeRecentFile("/home/me/Songs/Great God.sn")).toEqual({
      fileName: "Great God.sn",
      location: "/home/me/Songs/Great God.sn",
    });
  });

  it("takes the last segment of a backslash path too", () => {
    expect(describeRecentFile("C:\\Users\\me\\Songs\\Great God.sn").fileName).toBe(
      "Great God.sn"
    );
  });

  it("recovers the filename and folder from an externalstorage document id", () => {
    expect(
      describeRecentFile(
        "content://com.android.externalstorage.documents/document/primary%3ADownload%2FGreat%20God.sn"
      )
    ).toEqual({ fileName: "Great God.sn", location: "Internal storage › Download" });
  });

  it("labels a file at the volume root without a folder segment", () => {
    expect(
      describeRecentFile(
        "content://com.android.externalstorage.documents/document/primary%3AGreat%20God.sn"
      )
    ).toEqual({ fileName: "Great God.sn", location: "Internal storage" });
  });

  it("labels the home volume and secondary volumes as Documents and SD card", () => {
    expect(
      describeRecentFile(
        "content://com.android.externalstorage.documents/document/home%3AGreat%20God.sn"
      ).location
    ).toBe("Documents");
    expect(
      describeRecentFile(
        "content://com.android.externalstorage.documents/document/1B0F-3A2E%3AGreat%20God.sn"
      ).location
    ).toBe("SD card");
  });

  it("finds the document id after the tree segment in a hybrid URI", () => {
    expect(
      describeRecentFile(
        "content://com.android.externalstorage.documents/tree/primary%3ADownload/document/primary%3ADownload%2FGreat%20God.sn"
      )
    ).toEqual({ fileName: "Great God.sn", location: "Internal storage › Download" });
  });

  it("recovers no filename from the Downloads provider's opaque MediaStore id", () => {
    expect(
      describeRecentFile(
        "content://com.android.providers.downloads.documents/document/msf%3A10866"
      )
    ).toEqual({ fileName: null, location: "Downloads" });
  });

  it("labels media and Drive providers instead of echoing their authorities", () => {
    expect(
      describeRecentFile("content://com.android.providers.media.documents/document/document%3A42")
        .location
    ).toBe("Media storage");
    expect(
      describeRecentFile(
        "content://com.google.android.apps.docs.storage/document/acc%3D1%3Bdoc%3Dabc"
      ).location
    ).toBe("Google Drive");
  });

  it("falls back to a generic label for unknown providers", () => {
    expect(describeRecentFile("content://com.example.other.provider/document/x").location).toBe(
      "Android storage"
    );
  });

  it("treats a tree-only URI as a nameless location", () => {
    expect(
      describeRecentFile("content://com.android.externalstorage.documents/tree/primary%3ADownload")
    ).toEqual({ fileName: null, location: "Device storage" });
  });

  it("does not throw on a malformed percent escape", () => {
    expect(() =>
      describeRecentFile("content://com.android.providers.downloads.documents/document/msf%3A1%")
    ).not.toThrow();
  });
});

describe("recentFileDisplayName", () => {
  it("returns the filename when one is recoverable", () => {
    expect(recentFileDisplayName("/home/me/Songs/Great God.sn")).toBe("Great God.sn");
  });

  it("falls back to the location label when the URI carries no filename", () => {
    expect(
      recentFileDisplayName("content://com.android.providers.downloads.documents/document/msf%3A1")
    ).toBe("Downloads");
  });
});
