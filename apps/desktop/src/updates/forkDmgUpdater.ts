// oxlint-disable effecttsgo/node-builtin-import -- Hashing, exclusive temp files, and the detached helper are Node I/O around Electron net.fetch.
import * as NodeChildProcess from "node:child_process";
import * as NodeCrypto from "node:crypto";
import * as NodeFS from "node:fs";
import * as NodeFSP from "node:fs/promises";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

import * as Electron from "electron";

import {
  expectedSha256ForFile,
  FORK_DMG_INSTALL_HELPER,
  FORK_UPDATE_SHA256SUMS_NAME,
  forkDmgInstallHelperArgs,
  forkUpdateTargetRejection,
  forkWindowsNsisInstallDirectory,
  forkWindowsNsisInstallerArgs,
  forkWindowsUpdateTargetRejection,
  isAllowedForkUpdateUrl,
  parseSha256Sums,
  resolveForkUpdateBuildConfig,
  resolveMacAppBundlePath,
  selectForkUpdateOffer,
  sha256Matches,
  type ForkDmgOffer,
  type ForkGithubRelease,
  type ForkUpdateBuildConfig,
} from "./forkDmgUpdate.ts";

declare const __T3CODE_FORK_UPDATE_REPO__: string | undefined;
declare const __T3CODE_FORK_RELEASE_TAG__: string | undefined;

export type ForkUpdateFetch = (url: string) => Promise<Response>;

export function readForkUpdateBuildConfig(): ForkUpdateBuildConfig | null {
  return resolveForkUpdateBuildConfig(
    typeof __T3CODE_FORK_UPDATE_REPO__ === "undefined" ? undefined : __T3CODE_FORK_UPDATE_REPO__,
    typeof __T3CODE_FORK_RELEASE_TAG__ === "undefined" ? undefined : __T3CODE_FORK_RELEASE_TAG__,
  );
}

async function electronForkFetch(url: string): Promise<Response> {
  if (!isAllowedForkUpdateUrl(url)) {
    throw new Error("Update URL is not on the GitHub HTTPS allowlist.");
  }
  const response = await Electron.net.fetch(url, { redirect: "follow" });
  const finalUrl = response.url || url;
  if (!isAllowedForkUpdateUrl(finalUrl)) {
    throw new Error("Update download redirected off the GitHub HTTPS allowlist.");
  }
  return response;
}

function githubReleasesUrl(config: ForkUpdateBuildConfig): string {
  return `https://api.github.com/repos/${config.owner}/${config.repo}/releases?per_page=30`;
}

function parseGithubReleases(payload: unknown): ForkGithubRelease[] {
  if (!Array.isArray(payload)) throw new Error("GitHub releases response was not a list.");
  return payload.flatMap((entry) => {
    if (typeof entry !== "object" || entry === null) return [];
    const release = entry as {
      tag_name?: unknown;
      prerelease?: unknown;
      draft?: unknown;
      body?: unknown;
      assets?: unknown;
    };
    if (typeof release.tag_name !== "string") return [];
    const assets = Array.isArray(release.assets)
      ? release.assets.flatMap((asset) => {
          if (typeof asset !== "object" || asset === null) return [];
          const item = asset as { name?: unknown; browser_download_url?: unknown };
          if (typeof item.name !== "string" || typeof item.browser_download_url !== "string") {
            return [];
          }
          return [{ name: item.name, browserDownloadUrl: item.browser_download_url }];
        })
      : [];
    return [
      {
        tagName: release.tag_name,
        prerelease: release.prerelease === true,
        draft: release.draft === true,
        body: typeof release.body === "string" ? release.body : "",
        assets,
      },
    ];
  });
}

export async function checkForkDmgUpdate(input: {
  readonly config: ForkUpdateBuildConfig;
  readonly currentVersion: string;
  readonly platform: string;
  readonly arch: string;
  readonly fetch?: ForkUpdateFetch;
}): Promise<ForkDmgOffer | null> {
  const fetchImpl = input.fetch ?? electronForkFetch;
  const response = await fetchImpl(githubReleasesUrl(input.config));
  if (response.status === 403 || response.status === 429) {
    throw new Error("GitHub rate-limited the fork update check.");
  }
  if (!response.ok) {
    throw new Error(`GitHub update check failed (${response.status}).`);
  }
  return selectForkUpdateOffer(
    parseGithubReleases(await response.json()),
    input.currentVersion,
    input.platform,
    input.arch,
  );
}

async function downloadToFile(input: {
  readonly url: string;
  readonly destination: string;
  readonly fetch: ForkUpdateFetch;
  readonly onProgress?: (percent: number) => void;
}): Promise<string> {
  const response = await input.fetch(input.url);
  if (!response.ok || response.body === null) {
    throw new Error(`Download failed (${response.status}).`);
  }
  const total = Number(response.headers.get("content-length") ?? "0");
  const hash = NodeCrypto.createHash("sha256");
  let received = 0;
  const file = NodeFS.createWriteStream(input.destination);
  const reader = response.body.getReader();
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      const bytes = chunk.value;
      hash.update(bytes);
      received += bytes.byteLength;
      if (!file.write(Buffer.from(bytes))) {
        await new Promise<void>((resolve) => file.once("drain", resolve));
      }
      if (total > 0) input.onProgress?.(Math.min(100, (received / total) * 100));
    }
    await new Promise<void>((resolve, reject) => {
      file.end((error: Error | null | undefined) => (error ? reject(error) : resolve()));
    });
  } catch (error) {
    file.destroy();
    throw error;
  }
  input.onProgress?.(100);
  return hash.digest("hex");
}

export async function downloadForkDmgUpdate(input: {
  readonly offer: ForkDmgOffer;
  readonly tempRoot: string;
  readonly fetch?: ForkUpdateFetch;
  readonly onProgress?: (percent: number) => void;
}): Promise<{ readonly directory: string; readonly dmgPath: string }> {
  const fetchImpl = input.fetch ?? electronForkFetch;
  const directory = await NodeFSP.mkdtemp(NodePath.join(input.tempRoot, "t3code-fork-update-"));
  const sumsPath = NodePath.join(directory, FORK_UPDATE_SHA256SUMS_NAME);
  const dmgPath = NodePath.join(directory, input.offer.assetName);
  try {
    const sumsResponse = await fetchImpl(input.offer.sumsUrl);
    if (!sumsResponse.ok) throw new Error("SHA256SUMS.txt is missing.");
    const sumsText = await sumsResponse.text();
    await NodeFSP.writeFile(sumsPath, sumsText);
    const sums = parseSha256Sums(sumsText);
    if (sums === null) throw new Error("SHA256SUMS.txt is malformed.");
    const expected = expectedSha256ForFile(sums, input.offer.assetName);
    if (expected === null) throw new Error("SHA256SUMS.txt has no entry for the update package.");
    const actual = await downloadToFile({
      url: input.offer.assetUrl,
      destination: dmgPath,
      fetch: fetchImpl,
      ...(input.onProgress === undefined ? {} : { onProgress: input.onProgress }),
    });
    if (!sha256Matches(expected, actual)) {
      throw new Error("The downloaded update package failed SHA-256 verification.");
    }
    return { directory, dmgPath };
  } catch (error) {
    await NodeFSP.rm(directory, { recursive: true, force: true });
    throw error;
  }
}

function currentForkUpdateTarget(input: {
  readonly executablePath: string;
  readonly isPackaged: boolean;
  readonly isDevelopment: boolean;
}): { readonly bundlePath: string; readonly rejection: string | null } {
  const bundlePath = resolveMacAppBundlePath(input.executablePath) ?? input.executablePath;
  let parentWritable = false;
  try {
    NodeFS.accessSync(NodePath.dirname(bundlePath), NodeFS.constants.W_OK);
    parentWritable = true;
  } catch {
    parentWritable = false;
  }
  return {
    bundlePath,
    rejection: forkUpdateTargetRejection({
      bundlePath,
      isPackaged: input.isPackaged,
      isDevelopment: input.isDevelopment,
      parentWritable,
    }),
  };
}

export async function installForkDmgUpdate(input: {
  readonly dmgPath: string;
  readonly executablePath: string;
  readonly isPackaged: boolean;
  readonly isDevelopment: boolean;
  readonly tempRoot: string;
  readonly pid?: number;
  readonly logPath?: string;
}): Promise<void> {
  const target = currentForkUpdateTarget(input);
  if (target.rejection !== null) throw new Error(target.rejection);
  const helperDir = await NodeFSP.mkdtemp(NodePath.join(input.tempRoot, "t3code-fork-helper-"));
  const helperPath = NodePath.join(helperDir, "install.sh");
  await NodeFSP.writeFile(helperPath, FORK_DMG_INSTALL_HELPER, { mode: 0o700 });
  const logPath =
    input.logPath ?? NodePath.join(NodeOS.homedir(), "Library/Logs/T3CodeForkUpdater.log");
  const child = NodeChildProcess.spawn(
    "bash",
    [
      helperPath,
      ...forkDmgInstallHelperArgs({
        pid: input.pid ?? process.pid,
        dmgPath: input.dmgPath,
        appPath: target.bundlePath,
        logPath,
      }),
    ],
    { detached: true, stdio: "ignore" },
  );
  child.unref();
}

export async function installForkWindowsNsisUpdate(input: {
  readonly installerPath: string;
  readonly executablePath: string;
  readonly isPackaged: boolean;
  readonly isDevelopment: boolean;
}): Promise<void> {
  let installDirWritable = false;
  const installDirectory = forkWindowsNsisInstallDirectory(input.executablePath);
  try {
    NodeFS.accessSync(installDirectory, NodeFS.constants.W_OK);
    installDirWritable = true;
  } catch {
    installDirWritable = false;
  }
  const rejection = forkWindowsUpdateTargetRejection({
    executablePath: input.executablePath,
    isPackaged: input.isPackaged,
    isDevelopment: input.isDevelopment,
    installDirWritable,
  });
  if (rejection !== null) throw new Error(rejection);
  if (
    !input.installerPath.toLowerCase().endsWith(".exe") ||
    !NodeFS.existsSync(input.installerPath)
  ) {
    throw new Error("Fork updates can only launch a Windows NSIS installer.");
  }
  const child = NodeChildProcess.spawn(
    input.installerPath,
    [...forkWindowsNsisInstallerArgs(installDirectory)],
    { detached: true, stdio: "ignore", windowsHide: true },
  );
  child.unref();
}

export function forkUpdateTempRoot(): string {
  try {
    return Electron.app.getPath("temp");
  } catch {
    return NodeOS.tmpdir();
  }
}

export function quitAfterForkInstall(): void {
  Electron.app.quit();
}
