import { compareSemverVersions } from "@t3tools/shared/semver";

declare const __T3CODE_FORK_UPDATE_REPO__: string | undefined;
declare const __T3CODE_FORK_RELEASE_TAG__: string | undefined;

const FORK_UPDATE_BUNDLE_NAME = "T3 Code (Codeup).app";
export const FORK_UPDATE_SHA256SUMS_NAME = "SHA256SUMS.txt";
const FORK_UPDATE_HELPER_WAIT_SECONDS = 120;

const GITHUB_REPOSITORY_SEGMENT = /^[A-Za-z0-9._-]+$/u;
const SHA256_HEX = /^[a-fA-F0-9]{64}$/u;

export interface ForkUpdateBuildConfig {
  readonly owner: string;
  readonly repo: string;
  readonly repository: string;
  readonly releaseTag: string;
}

export interface ForkReleaseAsset {
  readonly name: string;
  readonly browserDownloadUrl: string;
}

export interface ForkGithubRelease {
  readonly tagName: string;
  readonly prerelease: boolean;
  readonly draft: boolean;
  readonly body: string;
  readonly assets: ReadonlyArray<ForkReleaseAsset>;
}

export interface ForkDmgOffer {
  readonly tagName: string;
  readonly version: string;
  readonly assetName: string;
  readonly assetUrl: string;
  readonly sumsUrl: string;
  readonly releaseNotes: string;
}

const FORK_UPDATE_WINDOWS_PRODUCT = "T3 Code (Codeup)";
const FORK_UPDATE_WINDOWS_EXE = "T3 Code (Codeup).exe";

export function resolveForkUpdateBuildConfig(
  repoValue: string | undefined,
  releaseTagValue: string | undefined,
): ForkUpdateBuildConfig | null {
  const repository = repoValue?.trim() ?? "";
  const releaseTag = releaseTagValue?.trim() ?? "";
  const [owner, repo, ...rest] = repository.split("/");
  if (
    !owner ||
    !repo ||
    rest.length > 0 ||
    owner === "." ||
    owner === ".." ||
    repo === "." ||
    repo === ".." ||
    !GITHUB_REPOSITORY_SEGMENT.test(owner) ||
    !GITHUB_REPOSITORY_SEGMENT.test(repo) ||
    !releaseTag.endsWith("-codeup")
  ) {
    return null;
  }
  return { owner, repo, repository, releaseTag };
}

export function readForkUpdateBuildConfig(): ForkUpdateBuildConfig | null {
  return resolveForkUpdateBuildConfig(
    typeof __T3CODE_FORK_UPDATE_REPO__ === "undefined" ? undefined : __T3CODE_FORK_UPDATE_REPO__,
    typeof __T3CODE_FORK_RELEASE_TAG__ === "undefined" ? undefined : __T3CODE_FORK_RELEASE_TAG__,
  );
}

export function isAllowedForkUpdateUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  const host = url.hostname.toLowerCase();
  return (
    host === "github.com" || host === "api.github.com" || host.endsWith(".githubusercontent.com")
  );
}

export function forkReleaseVersion(tagName: string): string {
  return tagName
    .trim()
    .replace(/^v/u, "")
    .replace(/-codeup$/u, "");
}

/** Comparison strips `v` and `-codeup`. Display restores the published tag. */
export function forkUpdateDisplayVersion(version: string, releaseTag: string): string {
  const trimmed = version.trim();
  if (!trimmed.includes("-nightly.") && !trimmed.endsWith("-codeup")) {
    return releaseTag.startsWith("v") ? releaseTag : `v${releaseTag}`;
  }
  return `v${forkReleaseVersion(trimmed)}-codeup`;
}

export function forkOfferIsNewerThanBuild(offerVersion: string, releaseTag: string): boolean {
  return compareSemverVersions(offerVersion, forkReleaseVersion(releaseTag)) > 0;
}

function isForkCodeupTag(tagName: string): boolean {
  return tagName.trim().endsWith("-codeup");
}

function isArm64DmgName(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.endsWith(".dmg") && (lower.includes("arm64") || lower.includes("aarch64"));
}

function isWindowsX64NsisName(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    lower.endsWith(".exe") &&
    !lower.endsWith(".exe.blockmap") &&
    lower.includes("x64") &&
    !lower.includes("arm64") &&
    !lower.includes("aarch64")
  );
}

function forkUpdatesSupportedOn(platform: string, arch: string): boolean {
  if (platform === "darwin") return arch === "arm64";
  if (platform === "win32") return arch === "x64";
  return false;
}

export function shouldUseForkUpdates(
  config: ForkUpdateBuildConfig | null,
  mockUpdates: boolean,
  feedUrl: string | undefined,
  platform: string,
  arch: string,
): boolean {
  return (
    config !== null &&
    !mockUpdates &&
    feedUrl === undefined &&
    forkUpdatesSupportedOn(platform, arch)
  );
}

function forkUpdateAssetMatches(name: string, platform: string, arch: string): boolean {
  if (platform === "darwin" && arch === "arm64") return isArm64DmgName(name);
  if (platform === "win32" && arch === "x64") return isWindowsX64NsisName(name);
  return false;
}

function pathFileName(filePath: string): string {
  return filePath.replace(/\\/gu, "/").split("/").filter(Boolean).at(-1) ?? "";
}

function pathParentName(filePath: string): string {
  const parts = filePath.replace(/\\/gu, "/").split("/").filter(Boolean);
  return parts.at(-2) ?? "";
}

export function parseSha256Sums(text: string): ReadonlyMap<string, string> | null {
  const sums = new Map<string, string>();
  for (const rawLine of text.split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (line.length === 0 || line.startsWith("#")) continue;
    const match = /^([a-fA-F0-9]{64})[ \t]+\*?(.+)$/u.exec(line);
    if (!match?.[1] || !match[2]) return null;
    const fileName = match[2].trim().split(/[/\\]/u).at(-1) ?? "";
    if (fileName.length === 0) return null;
    sums.set(fileName, match[1].toLowerCase());
  }
  return sums.size === 0 ? null : sums;
}

export function expectedSha256ForFile(
  sums: ReadonlyMap<string, string>,
  fileName: string,
): string | null {
  return sums.get(fileName) ?? null;
}

export function sha256Matches(expected: string, actual: string): boolean {
  return (
    SHA256_HEX.test(expected) &&
    SHA256_HEX.test(actual) &&
    expected.toLowerCase() === actual.toLowerCase()
  );
}

export function selectForkUpdateOffer(
  releases: ReadonlyArray<ForkGithubRelease>,
  currentVersion: string,
  platform: string,
  arch: string,
): ForkDmgOffer | null {
  if (!forkUpdatesSupportedOn(platform, arch)) return null;
  let selected: ForkDmgOffer | null = null;
  for (const release of releases) {
    if (release.draft || !release.prerelease || !isForkCodeupTag(release.tagName)) continue;
    const asset = release.assets.find((entry) =>
      forkUpdateAssetMatches(entry.name, platform, arch),
    );
    const sums = release.assets.find((entry) => entry.name === FORK_UPDATE_SHA256SUMS_NAME);
    if (!asset || !sums) continue;
    if (
      !isAllowedForkUpdateUrl(asset.browserDownloadUrl) ||
      !isAllowedForkUpdateUrl(sums.browserDownloadUrl)
    ) {
      continue;
    }
    const version = forkReleaseVersion(release.tagName);
    if (compareSemverVersions(version, forkReleaseVersion(currentVersion)) <= 0) continue;
    if (selected === null || compareSemverVersions(version, selected.version) > 0) {
      selected = {
        tagName: release.tagName,
        version,
        assetName: asset.name,
        assetUrl: asset.browserDownloadUrl,
        sumsUrl: sums.browserDownloadUrl,
        releaseNotes: release.body,
      };
    }
  }
  return selected;
}

export function selectForkDmgOffer(
  releases: ReadonlyArray<ForkGithubRelease>,
  currentVersion: string,
): ForkDmgOffer | null {
  return selectForkUpdateOffer(releases, currentVersion, "darwin", "arm64");
}

export function resolveMacAppBundlePath(executablePath: string): string | null {
  return /^(.+\.app)\/Contents\/MacOS\/[^/]+$/u.exec(executablePath)?.[1] ?? null;
}

export function forkUpdateTargetRejection(input: {
  readonly bundlePath: string;
  readonly isPackaged: boolean;
  readonly isDevelopment: boolean;
  readonly parentWritable: boolean;
}): string | null {
  if (!input.isPackaged || input.isDevelopment) {
    return "Fork updates can only replace a packaged T3 Code (Codeup).app.";
  }
  const bundlePath = input.bundlePath.replace(/\/+$/u, "");
  const bundleName = bundlePath.split("/").at(-1) ?? "";
  if (bundleName === "T3 Code (Nightly).app" || bundlePath.includes("/T3 Code (Nightly).app")) {
    return "Fork updates refuse to modify T3 Code (Nightly).app.";
  }
  if (bundleName !== FORK_UPDATE_BUNDLE_NAME) {
    return "Fork updates can only replace T3 Code (Codeup).app.";
  }
  if (
    bundlePath.includes("/apps/desktop/") ||
    bundlePath.includes("/node_modules/") ||
    bundlePath.includes("/dist-electron/")
  ) {
    return "Fork updates refuse to replace a development app path.";
  }
  if (!input.parentWritable) {
    return "The current app location is not writable.";
  }
  return null;
}

export function forkWindowsUpdateTargetRejection(input: {
  readonly executablePath: string;
  readonly isPackaged: boolean;
  readonly isDevelopment: boolean;
  readonly installDirWritable: boolean;
}): string | null {
  if (!input.isPackaged || input.isDevelopment) {
    return "Fork updates can only replace a packaged T3 Code (Codeup) install.";
  }
  const executablePath = input.executablePath.replace(/[\\/]+$/u, "");
  const normalized = executablePath.replace(/\\/gu, "/");
  if (
    normalized.includes("/T3 Code (Nightly)/") ||
    pathFileName(executablePath) === "T3 Code (Nightly).exe" ||
    pathParentName(executablePath) === "T3 Code (Nightly)"
  ) {
    return "Fork updates refuse to modify T3 Code (Nightly).";
  }
  if (
    pathFileName(executablePath) !== FORK_UPDATE_WINDOWS_EXE ||
    pathParentName(executablePath) !== FORK_UPDATE_WINDOWS_PRODUCT
  ) {
    return "Fork updates can only replace a T3 Code (Codeup) Windows install.";
  }
  if (
    normalized.includes("/apps/desktop/") ||
    normalized.includes("/node_modules/") ||
    normalized.includes("/dist-electron/")
  ) {
    return "Fork updates refuse to replace a development app path.";
  }
  if (!input.installDirWritable) {
    return "The current app location is not writable.";
  }
  return null;
}

export function forkWindowsNsisInstallDirectory(executablePath: string): string {
  const trimmed = executablePath.replace(/[\\/]+$/u, "");
  const separator = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  return separator === -1 ? trimmed : trimmed.slice(0, separator);
}

// Matches electron-updater NsisUpdater.doInstall: --updated, silent /S, --force-run.
// /D= must stay last so NSIS upgrades the current Codeup directory instead of a Nightly install.
export function forkWindowsNsisInstallerArgs(installDirectory: string): readonly string[] {
  return ["--updated", "/S", "--force-run", `/D=${installDirectory}`];
}

export function forkDmgInstallHelperArgs(input: {
  readonly pid: number;
  readonly dmgPath: string;
  readonly appPath: string;
  readonly logPath: string;
}): readonly [string, string, string, string] {
  return [String(input.pid), input.dmgPath, input.appPath, input.logPath];
}

// Argv-only helper: leave the quitting app session, wait until the bundle is idle,
// mount with diskutil, replace with rollback, then reopen. A failure after the old
// app has exited reopens whatever bundle is still on disk.
export const FORK_DMG_INSTALL_HELPER = `#!/bin/bash
set -euo pipefail
if [ "\${T3CODE_FORK_HELPER_SESSION:-}" != "1" ]; then
  export T3CODE_FORK_HELPER_SESSION=1
  exec /usr/bin/perl -MPOSIX -e 'defined(POSIX::setsid()) or die "setsid failed\\n"; exec @ARGV or die "exec failed\\n"' -- /bin/bash "$0" "$@"
fi
trap '' HUP
if [ "$#" -ne 4 ]; then
  echo "expected pid dmg app log" >&2
  exit 2
fi
PID="$1"
DMG="$2"
APP_PATH="$3"
LOG="$4"
mkdir -p "$(dirname "$LOG")"
exec >>"$LOG" 2>&1
echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) start pid=$PID app=$APP_PATH"
case "$(basename "$APP_PATH")" in
  "T3 Code (Nightly).app")
    echo "refusing Nightly bundle"
    exit 1
    ;;
  "T3 Code (Codeup).app") ;;
  *)
    echo "refusing unexpected bundle"
    exit 1
    ;;
esac
APP_EXITED=0
MOUNT=""
bundle_busy() {
  kill -0 "$PID" 2>/dev/null && return 0
  # Bundle names contain parentheses, so match the path as a literal.
  local listing line
  listing="$(ps -ww -axo command=)" || return 0
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in
      *"$APP_PATH/Contents/"*) return 0 ;;
    esac
  done <<EOF
$listing
EOF
  return 1
}
reopen_current() {
  if [ -d "$APP_PATH" ]; then
    open "$APP_PATH" || true
    echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) reopened $APP_PATH"
  fi
}
cleanup() {
  status=$?
  if [ -n "$MOUNT" ]; then
    diskutil unmount "$MOUNT" >/dev/null 2>&1 || diskutil eject "$MOUNT" >/dev/null 2>&1 || true
    rm -rf "$MOUNT"
  fi
  if [ "$status" -ne 0 ] && [ "$APP_EXITED" -eq 1 ]; then
    reopen_current
  fi
}
trap cleanup EXIT
elapsed=0
waiting_logged=0
while bundle_busy; do
  if [ "$waiting_logged" -eq 0 ]; then
    echo "waiting for bundle processes"
    waiting_logged=1
  fi
  if [ "$elapsed" -ge ${FORK_UPDATE_HELPER_WAIT_SECONDS} ]; then
    echo "timed out waiting for $APP_PATH; leaving app unchanged"
    exit 1
  fi
  sleep 1
  elapsed=$((elapsed + 1))
done
APP_EXITED=1
MOUNT="$(mktemp -d "\${TMPDIR:-/tmp}/t3code-fork-dmg.XXXXXX")"
attach_dmg() {
  local attempt
  for attempt in 1 2 3; do
    echo "mount attempt $attempt"
    if diskutil image attach --readOnly --nobrowse --mountPoint "$MOUNT" "$DMG"; then
      return 0
    fi
    echo "mount attempt $attempt failed"
    diskutil unmount "$MOUNT" >/dev/null 2>&1 || true
    if [ "$attempt" -lt 3 ]; then
      sleep 1
    fi
  done
  return 1
}
if ! attach_dmg; then
  echo "mount failed"
  exit 1
fi
SRC=""
for candidate in "$MOUNT"/*.app; do
  if [ -d "$candidate" ]; then
    SRC="$candidate"
    break
  fi
done
if [ -z "$SRC" ] || [ "$(basename "$SRC")" != "T3 Code (Codeup).app" ]; then
  echo "dmg is missing T3 Code (Codeup).app"
  exit 1
fi
PARENT="$(dirname "$APP_PATH")"
STAGE="$PARENT/.t3code-fork-update-staging.app"
BACKUP="$PARENT/.t3code-fork-update-backup.app"
rm -rf "$STAGE" "$BACKUP"
ditto "$SRC" "$STAGE"
xattr -dr com.apple.quarantine "$STAGE" >/dev/null 2>&1 || true
if [ -e "$APP_PATH" ]; then
  mv "$APP_PATH" "$BACKUP"
fi
if ! mv "$STAGE" "$APP_PATH"; then
  echo "replace failed; rolling back"
  if [ -e "$BACKUP" ]; then
    mv "$BACKUP" "$APP_PATH" || true
  fi
  exit 1
fi
xattr -dr com.apple.quarantine "$APP_PATH" >/dev/null 2>&1 || true
rm -rf "$BACKUP"
open "$APP_PATH"
echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) installed"
`;
