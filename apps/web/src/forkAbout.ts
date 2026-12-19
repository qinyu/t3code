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
