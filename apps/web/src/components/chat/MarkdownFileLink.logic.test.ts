import { describe, expect, it } from "vite-plus/test";

import { shouldUseMarkdownFileBrowserPrimaryAction } from "./MarkdownFileLink.logic";

const panelFile = {
  canOpenInEditor: true,
  canOpenInBrowser: true,
  canOpenInPanel: true,
};

describe("shouldUseMarkdownFileBrowserPrimaryAction", () => {
  it("opens a local HTML file in the browser even when the file panel can show it", () => {
    expect(
      shouldUseMarkdownFileBrowserPrimaryAction({ ...panelFile, filePath: "/repo/index.html" }),
    ).toBe(true);
    expect(
      shouldUseMarkdownFileBrowserPrimaryAction({ ...panelFile, filePath: "C:\\repo\\page.HTM" }),
    ).toBe(true);
  });

  it("keeps source files on the file panel", () => {
    expect(
      shouldUseMarkdownFileBrowserPrimaryAction({ ...panelFile, filePath: "/repo/src/main.ts" }),
    ).toBe(false);
    expect(
      shouldUseMarkdownFileBrowserPrimaryAction({ ...panelFile, filePath: "/repo/README.md" }),
    ).toBe(false);
    expect(
      shouldUseMarkdownFileBrowserPrimaryAction({ ...panelFile, filePath: "/repo/photo.png" }),
    ).toBe(false);
  });

  it("leaves PDF primary clicks on the existing panel path", () => {
    expect(
      shouldUseMarkdownFileBrowserPrimaryAction({ ...panelFile, filePath: "/repo/report.pdf" }),
    ).toBe(false);
  });

  it("falls back when the integrated browser is unavailable", () => {
    expect(
      shouldUseMarkdownFileBrowserPrimaryAction({
        ...panelFile,
        canOpenInBrowser: false,
        filePath: "/repo/index.html",
      }),
    ).toBe(false);
  });

  it("still uses the browser when it is the only available action", () => {
    expect(
      shouldUseMarkdownFileBrowserPrimaryAction({
        canOpenInEditor: false,
        canOpenInBrowser: true,
        canOpenInPanel: false,
        filePath: "/tmp/note.txt",
      }),
    ).toBe(true);
  });
});
