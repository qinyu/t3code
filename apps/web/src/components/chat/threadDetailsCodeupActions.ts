export type CodeupMergeBlockReason = "conflict" | "review" | "not-ready";

export function isCodeupPullRequest(provider: string | null | undefined): boolean {
  return provider === "codeup";
}

export function codeupReportUrl(
  checks: ReadonlyArray<{ readonly url?: string | null }>,
): string | null {
  for (const check of checks) {
    const url = check.url?.trim() ?? "";
    if (url.startsWith("https://") || url.startsWith("http://")) return url;
  }
  return null;
}

export function codeupCanApprove(detail: {
  readonly state: string;
  readonly isDraft: boolean;
  readonly capabilities: { readonly review: { readonly verdicts: ReadonlyArray<string> } };
  readonly viewerPermissions: { readonly verdicts: ReadonlyArray<string> };
}): boolean {
  return (
    detail.state === "open" &&
    !detail.isDraft &&
    detail.capabilities.review.verdicts.includes("approve") &&
    detail.viewerPermissions.verdicts.includes("approve")
  );
}

export function codeupMergeBlockReason(detail: {
  readonly state: string;
  readonly isDraft: boolean;
  readonly mergeability: string;
  readonly reviewDecision?: string | null | undefined;
  readonly mergeCapabilities: { readonly merge: boolean };
  readonly checks: ReadonlyArray<{ readonly status: string }>;
}): CodeupMergeBlockReason | null {
  if (detail.state !== "open" || detail.isDraft) return null;
  if (detail.mergeability === "conflicting") return "conflict";
  if (
    detail.reviewDecision === "review-required" ||
    detail.reviewDecision === "changes-requested"
  ) {
    return "review";
  }
  if (
    detail.checks.some(
      (check) =>
        check.status === "failure" ||
        check.status === "cancelled" ||
        check.status === "pending" ||
        check.status === "action-required",
    )
  ) {
    return "not-ready";
  }
  if (!detail.mergeCapabilities.merge || detail.mergeability !== "mergeable") return "not-ready";
  return null;
}
