import { describe, expect, it } from "vite-plus/test";

import {
  expectedSha256ForFile,
  forkDmgInstallHelperArgs,
  forkOfferIsNewerThanBuild,
  forkReleaseVersion,
  forkUpdateDisplayVersion,
  forkUpdateTargetRejection,
  forkWindowsNsisInstallDirectory,
  forkWindowsNsisInstallerArgs,
  forkWindowsUpdateTargetRejection,
  isAllowedForkUpdateUrl,
  parseSha256Sums,
  resolveForkUpdateBuildConfig,
  selectForkDmgOffer,
  selectForkUpdateOffer,
  sha256Matches,
  shouldUseForkUpdates,
  type ForkGithubRelease,
} from "./forkDmgUpdate.ts";

const dmg = "T3-Code-0.1.18-nightly.20261220.7000-arm64.dmg";
const hash = "a".repeat(64);

const release = (
  tagName: string,
  extras: Partial<ForkGithubRelease> & { readonly assets?: ForkGithubRelease["assets"] } = {},
): ForkGithubRelease => ({
  tagName,
  prerelease: true,
  draft: false,
  body: "notes",
  assets: extras.assets ?? [
    {
      name: dmg.replace(
        "20261220.7000",
        tagName.includes("7000") ? "20261220.7000" : "20261219.6465",
      ),
      browserDownloadUrl: `https://github.com/qinyu/t3code/releases/download/${tagName}/app-arm64.dmg`,
    },
    {
      name: "SHA256SUMS.txt",
      browserDownloadUrl: `https://github.com/qinyu/t3code/releases/download/${tagName}/SHA256SUMS.txt`,
    },
  ],
  ...extras,
});

describe("fork DMG update selection", () => {
  it("enables only a GitHub repo plus a -codeup release tag", () => {
    expect(
      resolveForkUpdateBuildConfig("qinyu/t3code", "v0.1.18-nightly.20261219.6465-codeup"),
    ).toEqual({
      owner: "qinyu",
      repo: "t3code",
      repository: "qinyu/t3code",
      releaseTag: "v0.1.18-nightly.20261219.6465-codeup",
    });
    expect(resolveForkUpdateBuildConfig("", "v1-codeup")).toBeNull();
    expect(resolveForkUpdateBuildConfig("qinyu/t3code", "v1")).toBeNull();
    expect(resolveForkUpdateBuildConfig("qinyu/t3code/extra", "v1-codeup")).toBeNull();
  });

  it("uses the fork channel when the build is baked, even if an updater feed file remains", () => {
    const config = resolveForkUpdateBuildConfig(
      "qinyu/t3code",
      "v0.1.18-nightly.20261219.6465-codeup",
    );
    expect(shouldUseForkUpdates(config, false, undefined, "darwin", "arm64")).toBe(true);
    expect(shouldUseForkUpdates(config, false, undefined, "win32", "x64")).toBe(true);
    expect(shouldUseForkUpdates(null, false, undefined, "darwin", "arm64")).toBe(false);
    expect(shouldUseForkUpdates(config, true, undefined, "darwin", "arm64")).toBe(false);
  });

  it("picks the newest *-codeup prerelease that ships an arm64 DMG", () => {
    const offer = selectForkDmgOffer(
      [
        release("v0.1.18-nightly.20261219.6500", {
          assets: [
            {
              name: "T3-Code-x64.dmg",
              browserDownloadUrl: "https://github.com/qinyu/t3code/releases/download/x/x64.dmg",
            },
            {
              name: "SHA256SUMS.txt",
              browserDownloadUrl:
                "https://github.com/qinyu/t3code/releases/download/x/SHA256SUMS.txt",
            },
          ],
        }),
        release("v0.1.18", { prerelease: false }),
        release("v0.1.18-nightly.20261219.6400-codeup"),
        release("v0.1.18-nightly.20261220.7000-codeup"),
        release("v0.1.18-nightly.20261221.8000-codeup", { draft: true }),
      ],
      "0.1.18-nightly.20261219.6465",
    );
    expect(offer?.tagName).toBe("v0.1.18-nightly.20261220.7000-codeup");
    expect(offer?.version).toBe("0.1.18-nightly.20261220.7000");
  });

  it("offers a newer *-codeup DMG and SHA256SUMS to the installed 0.1.17 Beta", () => {
    const offer = selectForkDmgOffer([release("v0.1.18-nightly.20261220.7000-codeup")], "0.1.17");
    expect(offer?.tagName).toBe("v0.1.18-nightly.20261220.7000-codeup");
    expect(offer?.assetName.endsWith(".dmg")).toBe(true);
    expect(offer?.sumsUrl.endsWith("/SHA256SUMS.txt")).toBe(true);
  });

  it("compares later nightlies against the baked release tag, not a stable app version", () => {
    const offer = selectForkDmgOffer(
      [release("v0.1.18-nightly.20261220.7000-codeup")],
      "v0.1.18-nightly.20261219.6465-codeup",
    );
    expect(offer?.tagName).toBe("v0.1.18-nightly.20261220.7000-codeup");
    expect(
      selectForkDmgOffer([release("v0.1.18-nightly.20261220.7000-codeup")], "0.1.18"),
    ).toBeNull();
    expect(forkReleaseVersion("v0.1.18-nightly.20261219.6465-codeup")).toBe(
      "0.1.18-nightly.20261219.6465",
    );
    expect(forkUpdateDisplayVersion("0.1.18", "v0.1.18-nightly.20261219.6491-codeup")).toBe(
      "v0.1.18-nightly.20261219.6491-codeup",
    );
    expect(
      forkUpdateDisplayVersion(
        "0.1.18-nightly.20261220.6504",
        "v0.1.18-nightly.20261219.6491-codeup",
      ),
    ).toBe("v0.1.18-nightly.20261220.6504-codeup");
    expect(
      forkOfferIsNewerThanBuild(
        "0.1.18-nightly.20261220.7000",
        "v0.1.18-nightly.20261219.6465-codeup",
      ),
    ).toBe(true);
    expect(forkOfferIsNewerThanBuild("0.1.18-nightly.20261220.7000", "0.1.18")).toBe(false);
  });

  it("ignores releases that are not newer than the running build", () => {
    expect(
      selectForkDmgOffer(
        [release("v0.1.18-nightly.20261219.6465-codeup")],
        "0.1.18-nightly.20261219.6465",
      ),
    ).toBeNull();
  });
});

describe("SHA256SUMS.txt", () => {
  it("reads a matching DMG line and rejects missing or malformed files", () => {
    const sums = parseSha256Sums(`${hash}  ${dmg}\nbbbb  ignored\n`);
    expect(sums).toBeNull();
    const parsed = parseSha256Sums(`# comment\n${hash} *${dmg}\n`);
    expect(parsed).not.toBeNull();
    expect(expectedSha256ForFile(parsed!, dmg)).toBe(hash);
    expect(expectedSha256ForFile(parsed!, "other.dmg")).toBeNull();
    expect(parseSha256Sums("")).toBeNull();
    expect(sha256Matches(hash, hash.toUpperCase())).toBe(true);
    expect(sha256Matches(hash, "b".repeat(64))).toBe(false);
  });
});

describe("fork update URL allowlist", () => {
  it("allows GitHub HTTPS hosts and rejects everything else", () => {
    expect(isAllowedForkUpdateUrl("https://api.github.com/repos/qinyu/t3code/releases")).toBe(true);
    expect(
      isAllowedForkUpdateUrl("https://github.com/qinyu/t3code/releases/download/t/a.dmg"),
    ).toBe(true);
    expect(isAllowedForkUpdateUrl("https://objects.githubusercontent.com/foo")).toBe(true);
    expect(isAllowedForkUpdateUrl("http://github.com/qinyu/t3code")).toBe(false);
    expect(isAllowedForkUpdateUrl("https://evil.example/github.com")).toBe(false);
    expect(isAllowedForkUpdateUrl("https://github.com.evil.test/x")).toBe(false);
  });
});

describe("fork update target guard", () => {
  const packaged = {
    isPackaged: true,
    isDevelopment: false,
    parentWritable: true,
  };

  it("allows only a writable packaged T3 Code (Codeup).app", () => {
    expect(
      forkUpdateTargetRejection({
        ...packaged,
        bundlePath: "/Applications/T3 Code (Codeup).app",
      }),
    ).toBeNull();
  });

  it("refuses Nightly, development paths, and unwritable parents", () => {
    expect(
      forkUpdateTargetRejection({
        ...packaged,
        bundlePath: "/Applications/T3 Code (Nightly).app",
      }),
    ).toMatch(/Nightly/);
    expect(
      forkUpdateTargetRejection({
        ...packaged,
        bundlePath: "/Applications/T3 Code (Beta).app",
      }),
    ).toMatch(/Codeup/);
    expect(
      forkUpdateTargetRejection({
        ...packaged,
        isDevelopment: true,
        bundlePath: "/Applications/T3 Code (Codeup).app",
      }),
    ).toMatch(/packaged/);
    expect(
      forkUpdateTargetRejection({
        ...packaged,
        bundlePath: "/repo/apps/desktop/T3 Code (Codeup).app",
      }),
    ).toMatch(/development/);
    expect(
      forkUpdateTargetRejection({
        ...packaged,
        parentWritable: false,
        bundlePath: "/Applications/T3 Code (Codeup).app",
      }),
    ).toMatch(/not writable/);
  });
});

describe("fork Windows NSIS update selection", () => {
  const exe = "T3-Code-0.1.18-nightly.20261220.7000-x64.exe";
  const windowsRelease = (
    tagName: string,
    extras: Partial<ForkGithubRelease> & { readonly assets?: ForkGithubRelease["assets"] } = {},
  ): ForkGithubRelease => ({
    tagName,
    prerelease: true,
    draft: false,
    body: "notes",
    assets: extras.assets ?? [
      {
        name: exe,
        browserDownloadUrl: `https://github.com/qinyu/t3code/releases/download/${tagName}/${exe}`,
      },
      {
        name: "SHA256SUMS.txt",
        browserDownloadUrl: `https://github.com/qinyu/t3code/releases/download/${tagName}/SHA256SUMS.txt`,
      },
    ],
    ...extras,
  });

  it("picks the newest *-codeup prerelease that ships a Windows x64 NSIS exe", () => {
    const offer = selectForkUpdateOffer(
      [
        windowsRelease("v0.1.18-nightly.20261219.6500", {
          assets: [
            {
              name: "T3-Code-0.1.18-nightly.20261219.6500-arm64.exe",
              browserDownloadUrl: "https://github.com/qinyu/t3code/releases/download/x/arm64.exe",
            },
            {
              name: "SHA256SUMS.txt",
              browserDownloadUrl:
                "https://github.com/qinyu/t3code/releases/download/x/SHA256SUMS.txt",
            },
          ],
        }),
        windowsRelease("v0.1.18-nightly.20261220.7000-codeup"),
        release("v0.1.18-nightly.20261221.8000-codeup"),
      ],
      "0.1.18-nightly.20261219.6465",
      "win32",
      "x64",
    );
    expect(offer?.tagName).toBe("v0.1.18-nightly.20261220.7000-codeup");
    expect(offer?.assetName).toBe(exe);
  });

  it("ignores arm64 installers, non-HTTPS assets, and releases without SHA256SUMS", () => {
    expect(
      selectForkUpdateOffer(
        [
          windowsRelease("v0.1.18-nightly.20261220.7000-codeup", {
            assets: [
              {
                name: exe,
                browserDownloadUrl: `http://github.com/qinyu/t3code/releases/download/t/${exe}`,
              },
              {
                name: "SHA256SUMS.txt",
                browserDownloadUrl:
                  "https://github.com/qinyu/t3code/releases/download/t/SHA256SUMS.txt",
              },
            ],
          }),
        ],
        "0.1.18-nightly.20261219.6465",
        "win32",
        "x64",
      ),
    ).toBeNull();
    expect(
      selectForkUpdateOffer(
        [
          windowsRelease("v0.1.18-nightly.20261220.7000-codeup", {
            assets: [
              {
                name: exe,
                browserDownloadUrl: `https://github.com/qinyu/t3code/releases/download/t/${exe}`,
              },
            ],
          }),
        ],
        "0.1.18-nightly.20261219.6465",
        "win32",
        "x64",
      ),
    ).toBeNull();
  });
});

describe("SHA256SUMS.txt Windows package", () => {
  it("rejects a missing or mismatched Windows installer hash", () => {
    const exe = "T3-Code-0.1.18-nightly.20261220.7000-x64.exe";
    const parsed = parseSha256Sums(`${hash}  ${dmg}\n`);
    expect(parsed).not.toBeNull();
    expect(expectedSha256ForFile(parsed!, exe)).toBeNull();
    expect(sha256Matches(hash, "c".repeat(64))).toBe(false);
  });
});

describe("fork Windows update target guard", () => {
  const packaged = {
    isPackaged: true,
    isDevelopment: false,
    installDirWritable: true,
  };

  it("allows only a writable packaged T3 Code (Codeup) install", () => {
    expect(
      forkWindowsUpdateTargetRejection({
        ...packaged,
        executablePath:
          "C:\\Users\\me\\AppData\\Local\\Programs\\T3 Code (Codeup)\\T3 Code (Codeup).exe",
      }),
    ).toBeNull();
  });

  it("refuses Nightly, official T3 Code, and development paths", () => {
    expect(
      forkWindowsUpdateTargetRejection({
        ...packaged,
        executablePath:
          "C:\\Users\\me\\AppData\\Local\\Programs\\T3 Code (Nightly)\\T3 Code (Nightly).exe",
      }),
    ).toMatch(/Nightly/);
    expect(
      forkWindowsUpdateTargetRejection({
        ...packaged,
        executablePath: "C:\\Users\\me\\AppData\\Local\\Programs\\T3 Code\\T3 Code.exe",
      }),
    ).toMatch(/Codeup/);
    expect(
      forkWindowsUpdateTargetRejection({
        ...packaged,
        isDevelopment: true,
        executablePath:
          "C:\\Users\\me\\AppData\\Local\\Programs\\T3 Code (Codeup)\\T3 Code (Codeup).exe",
      }),
    ).toMatch(/packaged/);
  });
});

describe("Windows NSIS argv", () => {
  it("passes --updated, /S, --force-run, and /D as separate arguments", () => {
    const installDirectory = "C:\\Users\\me\\AppData\\Local\\Programs\\T3 Code (Codeup)";
    expect(forkWindowsNsisInstallDirectory(`${installDirectory}\\T3 Code (Codeup).exe`)).toBe(
      installDirectory,
    );
    expect(forkWindowsNsisInstallerArgs(installDirectory)).toEqual([
      "--updated",
      "/S",
      "--force-run",
      `/D=${installDirectory}`,
    ]);
  });
});

describe("helper argv", () => {
  it("passes pid, dmg, app, and log as separate arguments", () => {
    expect(
      forkDmgInstallHelperArgs({
        pid: 42,
        dmgPath: "/tmp/update dir/app.dmg",
        appPath: "/Applications/T3 Code (Codeup).app",
        logPath: "/Users/me/Library/Logs/T3CodeForkUpdater.log",
      }),
    ).toEqual([
      "42",
      "/tmp/update dir/app.dmg",
      "/Applications/T3 Code (Codeup).app",
      "/Users/me/Library/Logs/T3CodeForkUpdater.log",
    ]);
  });
});
