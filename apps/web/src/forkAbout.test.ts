import { describe, expect, it } from "vite-plus/test";

import {
  desktopUpdateDisplayVersion,
  forkCodeupDisplayTag,
  readForkAboutRelease,
} from "./forkAbout.ts";

describe("fork About identity", () => {
  it("reads the baked unofficial Codeup repository and tag", () => {
    expect(readForkAboutRelease("qinyu/t3code", "v0.1.18-nightly.20261219.6465-codeup")).toEqual({
      repository: "qinyu/t3code",
      tag: "v0.1.18-nightly.20261219.6465-codeup",
    });
    expect(readForkAboutRelease("", "")).toBeNull();
    expect(readForkAboutRelease("qinyu/t3code", "v0.1.18")).toBeNull();
  });

  it("shows the full -codeup tag while comparison can keep the stripped version", () => {
    const installed = {
      repository: "qinyu/t3code",
      tag: "v0.1.18-nightly.20261219.6491-codeup",
    };
    expect(forkCodeupDisplayTag("0.1.18-nightly.20261220.6504")).toBe(
      "v0.1.18-nightly.20261220.6504-codeup",
    );
    expect(desktopUpdateDisplayVersion("0.1.18", installed)).toBe(installed.tag);
    expect(desktopUpdateDisplayVersion("0.1.18-nightly.20261220.6504", installed)).toBe(
      "v0.1.18-nightly.20261220.6504-codeup",
    );
    expect(desktopUpdateDisplayVersion("0.1.18-nightly.20261220.6504", null)).toBe(
      "0.1.18-nightly.20261220.6504",
    );
  });
});
