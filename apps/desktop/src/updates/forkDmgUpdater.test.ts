// oxlint-disable effecttsgo/node-builtin-import -- The helper and download tests use a real temp directory.
import * as NodeChildProcess from "node:child_process";
import * as NodeCrypto from "node:crypto";
import * as NodeFS from "node:fs";
import * as NodeFSP from "node:fs/promises";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

import { describe, expect, it } from "vite-plus/test";

import { FORK_DMG_INSTALL_HELPER, resolveForkUpdateBuildConfig } from "./forkDmgUpdate.ts";
import { checkForkDmgUpdate, downloadForkDmgUpdate } from "./forkDmgUpdater.ts";

const dmgName = "T3-Code-arm64.dmg";
const dmgBytes = Buffer.from("fork-dmg-bytes");
const dmgHash = NodeCrypto.createHash("sha256").update(dmgBytes).digest("hex");

const offer = {
  tagName: "v0.1.18-nightly.20261220.7000-codeup",
  version: "0.1.18-nightly.20261220.7000",
  assetName: dmgName,
  assetUrl: "https://github.com/qinyu/t3code/releases/download/t/T3-Code-arm64.dmg",
  sumsUrl: "https://github.com/qinyu/t3code/releases/download/t/SHA256SUMS.txt",
  releaseNotes: "",
};

describe("fork update check", () => {
  it("reads qinyu/t3code prereleases and does not request latest-mac.yml", async () => {
    const config = resolveForkUpdateBuildConfig(
      "qinyu/t3code",
      "v0.1.18-nightly.20261219.6465-codeup",
    );
    if (config === null) throw new Error("expected fork update config");
    const urls: string[] = [];
    const offer = await checkForkDmgUpdate({
      config,
      currentVersion: "0.1.17",
      platform: "darwin",
      arch: "arm64",
      fetch: async (url) => {
        urls.push(url);
        return new Response(
          JSON.stringify([
            {
              tag_name: "v0.1.18-nightly.20261220.7000-codeup",
              prerelease: true,
              draft: false,
              body: "notes",
              assets: [
                {
                  name: "T3-Code-0.1.17-arm64.dmg",
                  browser_download_url:
                    "https://github.com/qinyu/t3code/releases/download/v0.1.18-nightly.20261220.7000-codeup/T3-Code-0.1.17-arm64.dmg",
                },
                {
                  name: "SHA256SUMS.txt",
                  browser_download_url:
                    "https://github.com/qinyu/t3code/releases/download/v0.1.18-nightly.20261220.7000-codeup/SHA256SUMS.txt",
                },
              ],
            },
          ]),
          { status: 200 },
        );
      },
    });
    expect(urls).toEqual(["https://api.github.com/repos/qinyu/t3code/releases?per_page=30"]);
    expect(urls.some((url) => url.includes("latest-mac.yml"))).toBe(false);
    expect(offer?.tagName).toBe("v0.1.18-nightly.20261220.7000-codeup");
  });
});

describe("fork DMG download verification", () => {
  it("keeps a matching DMG and deletes the temp dir on mismatch or missing sums", async () => {
    const tempRoot = await NodeFSP.mkdtemp(NodePath.join(NodeOS.tmpdir(), "fork-dmg-test-"));
    const fetchOk = async (url: string) => {
      if (url.endsWith("SHA256SUMS.txt")) {
        return new Response(`${dmgHash}  ${dmgName}\n`, { status: 200 });
      }
      return new Response(dmgBytes, {
        status: 200,
        headers: { "content-length": String(dmgBytes.byteLength) },
      });
    };
    const downloaded = await downloadForkDmgUpdate({ offer, tempRoot, fetch: fetchOk });
    expect(NodeFS.readFileSync(downloaded.dmgPath)).toEqual(dmgBytes);

    await expect(
      downloadForkDmgUpdate({
        offer,
        tempRoot,
        fetch: async (url) =>
          url.endsWith("SHA256SUMS.txt")
            ? new Response(`${"b".repeat(64)}  ${dmgName}\n`, { status: 200 })
            : new Response(dmgBytes, { status: 200 }),
      }),
    ).rejects.toThrow(/SHA-256/);

    await expect(
      downloadForkDmgUpdate({
        offer,
        tempRoot,
        fetch: async (url) =>
          url.endsWith("SHA256SUMS.txt")
            ? new Response("not found", { status: 404 })
            : new Response(dmgBytes, { status: 200 }),
      }),
    ).rejects.toThrow(/SHA256SUMS/);

    const leftovers = (await NodeFSP.readdir(tempRoot)).filter((name) =>
      name.startsWith("t3code-fork-update-"),
    );
    expect(leftovers).toHaveLength(1);
    await NodeFSP.rm(tempRoot, { recursive: true, force: true });
  });
});

describe("fork Windows NSIS download verification", () => {
  it("rejects a missing sums line or hash mismatch and deletes the temp dir", async () => {
    const exeName = "T3-Code-x64.exe";
    const exeBytes = Buffer.from("fork-nsis-bytes");
    const windowsOffer = {
      ...offer,
      assetName: exeName,
      assetUrl: "https://github.com/qinyu/t3code/releases/download/t/T3-Code-x64.exe",
    };
    const tempRoot = await NodeFSP.mkdtemp(NodePath.join(NodeOS.tmpdir(), "fork-nsis-test-"));

    await expect(
      downloadForkDmgUpdate({
        offer: windowsOffer,
        tempRoot,
        fetch: async (url) =>
          url.endsWith("SHA256SUMS.txt")
            ? new Response(`${"b".repeat(64)}  ${exeName}\n`, { status: 200 })
            : new Response(exeBytes, { status: 200 }),
      }),
    ).rejects.toThrow(/SHA-256/);

    await expect(
      downloadForkDmgUpdate({
        offer: windowsOffer,
        tempRoot,
        fetch: async (url) =>
          url.endsWith("SHA256SUMS.txt")
            ? new Response(`${"a".repeat(64)}  other.exe\n`, { status: 200 })
            : new Response(exeBytes, { status: 200 }),
      }),
    ).rejects.toThrow(/no entry/);

    const leftovers = (await NodeFSP.readdir(tempRoot)).filter((name) =>
      name.startsWith("t3code-fork-update-"),
    );
    expect(leftovers).toHaveLength(0);
    await NodeFSP.rm(tempRoot, { recursive: true, force: true });
  });
});

describe("fork DMG install helper", () => {
  it("parses with bash -n and replaces a Beta app after the pid exits", async () => {
    const root = await NodeFSP.mkdtemp(NodePath.join(NodeOS.tmpdir(), "fork-helper-test-"));
    const helperPath = NodePath.join(root, "install.sh");
    await NodeFSP.writeFile(helperPath, FORK_DMG_INSTALL_HELPER);
    NodeChildProcess.execFileSync("bash", ["-n", helperPath]);

    const bin = NodePath.join(root, "bin");
    const parent = NodePath.join(root, "Applications");
    const appPath = NodePath.join(parent, "T3 Code (Beta).app");
    const dmgPath = NodePath.join(root, "update.dmg");
    const logPath = NodePath.join(root, "helper.log");
    const opened = NodePath.join(root, "opened");
    await NodeFSP.mkdir(bin);
    await NodeFSP.mkdir(NodePath.join(appPath, "Contents"), { recursive: true });
    await NodeFSP.writeFile(NodePath.join(appPath, "Contents", "old"), "old");
    await NodeFSP.writeFile(dmgPath, "dmg");
    await NodeFSP.writeFile(
      NodePath.join(bin, "hdiutil"),
      `#!/bin/bash
if [ "$1" = "detach" ]; then exit 0; fi
mount=""
while [ "$#" -gt 0 ]; do
  if [ "$1" = "-mountpoint" ]; then mount="$2"; shift 2; continue; fi
  shift
done
mkdir -p "$mount/T3 Code (Beta).app/Contents"
echo new > "$mount/T3 Code (Beta).app/Contents/new"
`,
      { mode: 0o755 },
    );
    await NodeFSP.writeFile(NodePath.join(bin, "ditto"), `#!/bin/bash\ncp -R "$1" "$2"\n`, {
      mode: 0o755,
    });
    await NodeFSP.writeFile(NodePath.join(bin, "xattr"), `#!/bin/bash\nexit 0\n`, { mode: 0o755 });
    await NodeFSP.writeFile(NodePath.join(bin, "open"), `#!/bin/bash\necho "$1" > "${opened}"\n`, {
      mode: 0o755,
    });

    const dead = NodeChildProcess.spawnSync("true");
    expect(dead.status).toBe(0);
    const result = NodeChildProcess.spawnSync(
      "bash",
      [helperPath, "999999", dmgPath, appPath, logPath],
      { env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } },
    );
    expect(result.status).toBe(0);
    expect(NodeFS.readFileSync(NodePath.join(appPath, "Contents", "new"), "utf8").trim()).toBe(
      "new",
    );
    expect(NodeFS.existsSync(NodePath.join(parent, ".t3code-fork-update-backup.app"))).toBe(false);
    expect(NodeFS.readFileSync(opened, "utf8").trim()).toBe(appPath);
    await NodeFSP.rm(root, { recursive: true, force: true });
  });

  it("rolls back when the staged replace fails and refuses Nightly", async () => {
    const root = await NodeFSP.mkdtemp(NodePath.join(NodeOS.tmpdir(), "fork-helper-rollback-"));
    const helperPath = NodePath.join(root, "install.sh");
    await NodeFSP.writeFile(helperPath, FORK_DMG_INSTALL_HELPER);
    const bin = NodePath.join(root, "bin");
    const parent = NodePath.join(root, "Applications");
    const appPath = NodePath.join(parent, "T3 Code (Beta).app");
    const nightly = NodePath.join(parent, "T3 Code (Nightly).app");
    await NodeFSP.mkdir(bin);
    await NodeFSP.mkdir(NodePath.join(appPath, "Contents"), { recursive: true });
    await NodeFSP.writeFile(NodePath.join(appPath, "Contents", "old"), "old");
    await NodeFSP.mkdir(nightly);
    await NodeFSP.writeFile(
      NodePath.join(bin, "hdiutil"),
      `#!/bin/bash
if [ "$1" = "detach" ]; then exit 0; fi
mount=""
while [ "$#" -gt 0 ]; do
  if [ "$1" = "-mountpoint" ]; then mount="$2"; shift 2; continue; fi
  shift
done
mkdir -p "$mount/T3 Code (Beta).app/Contents"
echo new > "$mount/T3 Code (Beta).app/Contents/new"
`,
      { mode: 0o755 },
    );
    await NodeFSP.writeFile(NodePath.join(bin, "ditto"), `#!/bin/bash\ncp -R "$1" "$2"\n`, {
      mode: 0o755,
    });
    await NodeFSP.writeFile(NodePath.join(bin, "xattr"), `#!/bin/bash\nexit 0\n`, { mode: 0o755 });
    await NodeFSP.writeFile(NodePath.join(bin, "open"), `#!/bin/bash\nexit 0\n`, { mode: 0o755 });
    await NodeFSP.writeFile(
      NodePath.join(bin, "mv"),
      `#!/bin/bash
if [ "$2" = "${appPath}" ] && [ -d "$1" ] && [[ "$1" == *staging.app ]]; then
  exit 1
fi
/bin/mv "$@"
`,
      { mode: 0o755 },
    );

    const refused = NodeChildProcess.spawnSync(
      "bash",
      [helperPath, "999999", NodePath.join(root, "x.dmg"), nightly, NodePath.join(root, "n.log")],
      { env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } },
    );
    expect(refused.status).not.toBe(0);

    const rolled = NodeChildProcess.spawnSync(
      "bash",
      [helperPath, "999999", NodePath.join(root, "x.dmg"), appPath, NodePath.join(root, "r.log")],
      { env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } },
    );
    expect(rolled.status).not.toBe(0);
    expect(NodeFS.readFileSync(NodePath.join(appPath, "Contents", "old"), "utf8").trim()).toBe(
      "old",
    );
    await NodeFSP.rm(root, { recursive: true, force: true });
  });
});
