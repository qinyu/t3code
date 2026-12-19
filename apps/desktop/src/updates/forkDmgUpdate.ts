import { compareSemverVersions } from "@t3tools/shared/semver";

const FORK_UPDATE_BUNDLE_NAME = "T3 Code (Beta).app";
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
  readonly dmgName: string;
  readonly dmgUrl: string;
  readonly sumsUrl: string;
  readonly releaseNotes: string;
}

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

function forkReleaseVersion(tagName: string): string {
  return tagName
    .trim()
    .replace(/^v/u, "")
    .replace(/-codeup$/u, "");
}

function isForkCodeupTag(tagName: string): boolean {
  return tagName.trim().endsWith("-codeup");
}

function isArm64DmgName(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.endsWith(".dmg") && (lower.includes("arm64") || lower.includes("aarch64"));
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

export function selectForkDmgOffer(
  releases: ReadonlyArray<ForkGithubRelease>,
  currentVersion: string,
): ForkDmgOffer | null {
  let selected: ForkDmgOffer | null = null;
  for (const release of releases) {
    if (release.draft || !release.prerelease || !isForkCodeupTag(release.tagName)) continue;
    const dmg = release.assets.find((asset) => isArm64DmgName(asset.name));
    const sums = release.assets.find((asset) => asset.name === FORK_UPDATE_SHA256SUMS_NAME);
    if (!dmg || !sums) continue;
    if (
      !isAllowedForkUpdateUrl(dmg.browserDownloadUrl) ||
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
        dmgName: dmg.name,
        dmgUrl: dmg.browserDownloadUrl,
        sumsUrl: sums.browserDownloadUrl,
        releaseNotes: release.body,
      };
    }
  }
  return selected;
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
    return "Fork updates can only replace a packaged T3 Code (Beta).app.";
  }
  const bundlePath = input.bundlePath.replace(/\/+$/u, "");
  const bundleName = bundlePath.split("/").at(-1) ?? "";
  if (bundleName === "T3 Code (Nightly).app" || bundlePath.includes("/T3 Code (Nightly).app")) {
    return "Fork updates refuse to modify T3 Code (Nightly).app.";
  }
  if (bundleName !== FORK_UPDATE_BUNDLE_NAME) {
    return "Fork updates can only replace T3 Code (Beta).app.";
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

export function forkDmgInstallHelperArgs(input: {
  readonly pid: number;
  readonly dmgPath: string;
  readonly appPath: string;
  readonly logPath: string;
}): readonly [string, string, string, string] {
  return [String(input.pid), input.dmgPath, input.appPath, input.logPath];
}

// Argv-only helper: wait for the running pid, mount the DMG read-only, stage beside the
// current bundle, replace with rollback, clear quarantine, then reopen. Timeout never
// touches the .app.
export const FORK_DMG_INSTALL_HELPER = `#!/bin/bash
set -euo pipefail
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
  "T3 Code (Beta).app") ;;
  *)
    echo "refusing unexpected bundle"
    exit 1
    ;;
esac
elapsed=0
while kill -0 "$PID" 2>/dev/null; do
  if [ "$elapsed" -ge ${FORK_UPDATE_HELPER_WAIT_SECONDS} ]; then
    echo "timed out waiting for pid $PID; leaving app unchanged"
    exit 1
  fi
  sleep 1
  elapsed=$((elapsed + 1))
done
MOUNT="$(mktemp -d "\${TMPDIR:-/tmp}/t3code-fork-dmg.XXXXXX")"
cleanup() {
  hdiutil detach "$MOUNT" -quiet >/dev/null 2>&1 || hdiutil detach "$MOUNT" -force -quiet >/dev/null 2>&1 || true
  rm -rf "$MOUNT"
}
trap cleanup EXIT
hdiutil attach -nobrowse -readonly -mountpoint "$MOUNT" "$DMG"
SRC=""
for candidate in "$MOUNT"/*.app; do
  if [ -d "$candidate" ]; then
    SRC="$candidate"
    break
  fi
done
if [ -z "$SRC" ] || [ "$(basename "$SRC")" != "T3 Code (Beta).app" ]; then
  echo "dmg is missing T3 Code (Beta).app"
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
