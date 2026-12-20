export interface ForkAboutRelease {
  readonly repository: string;
  readonly tag: string;
}

export function readForkAboutRelease(
  repository = import.meta.env.T3CODE_FORK_UPDATE_REPO?.trim() ?? "",
  tag = import.meta.env.T3CODE_FORK_RELEASE_TAG?.trim() ?? "",
): ForkAboutRelease | null {
  if (!/^[^/\s]+\/[^/\s]+$/u.test(repository) || !tag.endsWith("-codeup")) return null;
  return { repository, tag };
}

/** Comparison strips `v` and `-codeup`. Display keeps the published tag. */
export function forkCodeupDisplayTag(versionOrTag: string): string {
  const bare = versionOrTag
    .trim()
    .replace(/^v/u, "")
    .replace(/-codeup$/u, "");
  return `v${bare}-codeup`;
}

export function desktopUpdateDisplayVersion(
  version: string,
  forkRelease: ForkAboutRelease | null = readForkAboutRelease(),
): string {
  if (forkRelease === null) return version;
  // The packaged app version is only 0.1.18; the baked tag is the installed identity.
  if (!version.includes("-nightly.") && !version.trim().endsWith("-codeup")) {
    return forkRelease.tag.startsWith("v") ? forkRelease.tag : `v${forkRelease.tag}`;
  }
  return forkCodeupDisplayTag(version);
}
