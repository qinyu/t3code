import { describe, expect, it } from "vite-plus/test";

import { readForkAboutRelease } from "./forkAbout.ts";

describe("fork About identity", () => {
  it("reads the baked unofficial Codeup repository and tag", () => {
    expect(readForkAboutRelease("qinyu/t3code", "v0.1.18-nightly.20261219.6465-codeup")).toEqual({
      repository: "qinyu/t3code",
      tag: "v0.1.18-nightly.20261219.6465-codeup",
    });
    expect(readForkAboutRelease("", "")).toBeNull();
    expect(readForkAboutRelease("qinyu/t3code", "v0.1.18")).toBeNull();
  });
});
