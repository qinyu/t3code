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

const fakeDiskutil = (bundleName: string, failAttach = false) => `#!/bin/bash
if [ "$1" = "unmount" ] || [ "$1" = "eject" ]; then exit 0; fi
if [ "$1" != "image" ] || [ "$2" != "attach" ]; then exit 1; fi
if [ "${failAttach ? "1" : "0"}" = "1" ]; then
  echo "attach failed" >&2
  exit 1
fi
mount=""
while [ "$#" -gt 0 ]; do
  if [ "$1" = "--mountPoint" ]; then mount="$2"; shift 2; continue; fi
  shift
done
mkdir -p "$mount/${bundleName}/Contents"
echo new > "$mount/${bundleName}/Contents/new"
`;

describe("fork DMG install helper", () => {
  it("replaces a Codeup app after the pid exits and opens the Codeup bundle", async () => {
    const root = await NodeFSP.mkdtemp(NodePath.join(NodeOS.tmpdir(), "fork-helper-test-"));
    const helperPath = NodePath.join(root, "install.sh");
    await NodeFSP.writeFile(helperPath, FORK_DMG_INSTALL_HELPER);
    NodeChildProcess.execFileSync("bash", ["-n", helperPath]);
    expect(FORK_DMG_INSTALL_HELPER).toContain(
      'diskutil image attach --readOnly --nobrowse --mountPoint "$MOUNT" "$DMG"',
    );
    expect(FORK_DMG_INSTALL_HELPER).not.toContain("hdiutil attach");

    const bin = NodePath.join(root, "bin");
    const parent = NodePath.join(root, "Applications");
    const appPath = NodePath.join(parent, "T3 Code (Codeup).app");
    const dmgPath = NodePath.join(root, "update.dmg");
    const logPath = NodePath.join(root, "helper.log");
    const opened = NodePath.join(root, "opened");
    await NodeFSP.mkdir(bin);
    await NodeFSP.mkdir(NodePath.join(appPath, "Contents"), { recursive: true });
    await NodeFSP.writeFile(NodePath.join(appPath, "Contents", "old"), "old");
    await NodeFSP.writeFile(dmgPath, "dmg");
    await NodeFSP.writeFile(NodePath.join(bin, "diskutil"), fakeDiskutil("T3 Code (Codeup).app"), {
      mode: 0o755,
    });
    await NodeFSP.writeFile(NodePath.join(bin, "ditto"), `#!/bin/bash\ncp -R "$1" "$2"\n`, {
      mode: 0o755,
    });
    await NodeFSP.writeFile(NodePath.join(bin, "xattr"), `#!/bin/bash\nexit 0\n`, { mode: 0o755 });
    await NodeFSP.writeFile(NodePath.join(bin, "open"), `#!/bin/bash\necho "$1" > "${opened}"\n`, {
      mode: 0o755,
    });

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
    expect(NodeFS.readFileSync(logPath, "utf8")).toContain("installed");
    await NodeFSP.rm(root, { recursive: true, force: true });
  });

  it("waits until processes inside the Codeup bundle exit", async () => {
    const root = await NodeFSP.mkdtemp(NodePath.join(NodeOS.tmpdir(), "fork-helper-wait-"));
    const helperPath = NodePath.join(root, "install.sh");
    await NodeFSP.writeFile(helperPath, FORK_DMG_INSTALL_HELPER);
    const bin = NodePath.join(root, "bin");
    const parent = NodePath.join(root, "Applications");
    const appPath = NodePath.join(parent, "T3 Code (Codeup).app");
    const helperBin = NodePath.join(
      appPath,
      "Contents",
      "Frameworks",
      "T3 Code (Codeup) Helper.app",
      "Contents",
      "MacOS",
      "T3 Code (Codeup) Helper",
    );
    const logPath = NodePath.join(root, "w.log");
    const opened = NodePath.join(root, "opened");
    await NodeFSP.mkdir(bin);
    await NodeFSP.mkdir(NodePath.dirname(helperBin), { recursive: true });
    await NodeFSP.writeFile(NodePath.join(appPath, "Contents", "old"), "old");
    await NodeFSP.copyFile("/bin/sleep", helperBin);
    await NodeFSP.writeFile(NodePath.join(bin, "diskutil"), fakeDiskutil("T3 Code (Codeup).app"), {
      mode: 0o755,
    });
    await NodeFSP.writeFile(NodePath.join(bin, "ditto"), `#!/bin/bash\ncp -R "$1" "$2"\n`, {
      mode: 0o755,
    });
    await NodeFSP.writeFile(NodePath.join(bin, "xattr"), `#!/bin/bash\nexit 0\n`, { mode: 0o755 });
    await NodeFSP.writeFile(NodePath.join(bin, "open"), `#!/bin/bash\necho "$1" > "${opened}"\n`, {
      mode: 0o755,
    });

    const bundleProcess = NodeChildProcess.spawn(helperBin, ["30"], { stdio: "ignore" });
    const bundleExited = new Promise<void>((resolve, reject) => {
      bundleProcess.once("error", reject);
      bundleProcess.once("exit", () => resolve());
    });
    const helper = NodeChildProcess.spawn(
      "bash",
      [helperPath, "999999", NodePath.join(root, "update.dmg"), appPath, logPath],
      { env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } },
    );
    const finished = new Promise<number | null>((resolve, reject) => {
      helper.once("error", reject);
      helper.once("exit", (code) => resolve(code));
    });
    const logReady = await new Promise<string>((resolve, reject) => {
      const check = () => {
        if (!NodeFS.existsSync(logPath)) return;
        const text = NodeFS.readFileSync(logPath, "utf8");
        if (
          text.includes("waiting for bundle processes") ||
          text.includes("mount attempt") ||
          text.includes("installed")
        ) {
          watcher.close();
          resolve(text);
        }
      };
      const watcher = NodeFS.watch(root, check);
      watcher.once("error", reject);
      check();
    });
    expect(logReady).toContain("waiting for bundle processes");
    expect(logReady).not.toContain("mount attempt");
    expect(NodeFS.existsSync(NodePath.join(appPath, "Contents", "new"))).toBe(false);
    expect(NodeFS.readFileSync(NodePath.join(appPath, "Contents", "old"), "utf8").trim()).toBe(
      "old",
    );
    bundleProcess.kill("SIGTERM");
    await bundleExited;
    expect(await finished).toBe(0);
    expect(NodeFS.readFileSync(NodePath.join(appPath, "Contents", "new"), "utf8").trim()).toBe(
      "new",
    );
    await NodeFSP.rm(root, { recursive: true, force: true });
  });

  it("reopens the current Codeup app when the DMG mount fails", async () => {
    const root = await NodeFSP.mkdtemp(NodePath.join(NodeOS.tmpdir(), "fork-helper-mount-"));
    const helperPath = NodePath.join(root, "install.sh");
    await NodeFSP.writeFile(helperPath, FORK_DMG_INSTALL_HELPER);
    const bin = NodePath.join(root, "bin");
    const parent = NodePath.join(root, "Applications");
    const appPath = NodePath.join(parent, "T3 Code (Codeup).app");
    const opened = NodePath.join(root, "opened");
    const logPath = NodePath.join(root, "helper.log");
    await NodeFSP.mkdir(bin);
    await NodeFSP.mkdir(NodePath.join(appPath, "Contents"), { recursive: true });
    await NodeFSP.writeFile(NodePath.join(appPath, "Contents", "old"), "old");
    await NodeFSP.writeFile(
      NodePath.join(bin, "diskutil"),
      fakeDiskutil("T3 Code (Codeup).app", true),
      { mode: 0o755 },
    );
    await NodeFSP.writeFile(NodePath.join(bin, "open"), `#!/bin/bash\necho "$1" > "${opened}"\n`, {
      mode: 0o755,
    });

    const result = NodeChildProcess.spawnSync(
      "bash",
      [helperPath, "999999", NodePath.join(root, "update.dmg"), appPath, logPath],
      { env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } },
    );
    expect(result.status).not.toBe(0);
    expect(NodeFS.readFileSync(NodePath.join(appPath, "Contents", "old"), "utf8").trim()).toBe(
      "old",
    );
    expect(NodeFS.readFileSync(opened, "utf8").trim()).toBe(appPath);
    expect(NodeFS.readFileSync(logPath, "utf8")).toContain("mount attempt 3 failed");
    await NodeFSP.rm(root, { recursive: true, force: true });
  });

  it("rolls back when the staged replace fails and refuses Nightly", async () => {
    const root = await NodeFSP.mkdtemp(NodePath.join(NodeOS.tmpdir(), "fork-helper-rollback-"));
    const helperPath = NodePath.join(root, "install.sh");
    await NodeFSP.writeFile(helperPath, FORK_DMG_INSTALL_HELPER);
    const bin = NodePath.join(root, "bin");
    const parent = NodePath.join(root, "Applications");
    const appPath = NodePath.join(parent, "T3 Code (Codeup).app");
    const nightly = NodePath.join(parent, "T3 Code (Nightly).app");
    const opened = NodePath.join(root, "opened");
    await NodeFSP.mkdir(bin);
    await NodeFSP.mkdir(NodePath.join(appPath, "Contents"), { recursive: true });
    await NodeFSP.writeFile(NodePath.join(appPath, "Contents", "old"), "old");
    await NodeFSP.mkdir(nightly);
    await NodeFSP.writeFile(NodePath.join(bin, "diskutil"), fakeDiskutil("T3 Code (Codeup).app"), {
      mode: 0o755,
    });
    await NodeFSP.writeFile(NodePath.join(bin, "ditto"), `#!/bin/bash\ncp -R "$1" "$2"\n`, {
      mode: 0o755,
    });
    await NodeFSP.writeFile(NodePath.join(bin, "xattr"), `#!/bin/bash\nexit 0\n`, { mode: 0o755 });
    await NodeFSP.writeFile(NodePath.join(bin, "open"), `#!/bin/bash\necho "$1" > "${opened}"\n`, {
      mode: 0o755,
    });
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
    expect(NodeFS.readFileSync(opened, "utf8").trim()).toBe(appPath);
    await NodeFSP.rm(root, { recursive: true, force: true });
  });
});
