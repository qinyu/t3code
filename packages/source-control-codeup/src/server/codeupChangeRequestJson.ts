import {
  type PullRequestActor,
  type PullRequestCheck,
  type PullRequestChecksState,
  type PullRequestComment,
  type PullRequestCommit,
  type PullRequestMergeability,
  type PullRequestReviewDecision,
  type PullRequestReviewThread,
  type PullRequestState,
} from "@t3tools/contracts";
import * as Schema from "effect/Schema";

export const CodeupActor = Schema.Struct({
  userId: Schema.optional(Schema.NullOr(Schema.String)),
  username: Schema.optional(Schema.NullOr(Schema.String)),
  name: Schema.optional(Schema.NullOr(Schema.String)),
  avatarUrl: Schema.optional(Schema.NullOr(Schema.String)),
  avatar: Schema.optional(Schema.NullOr(Schema.String)),
  reviewOpinionStatus: Schema.optional(Schema.NullOr(Schema.String)),
  hasReviewed: Schema.optional(Schema.Boolean),
});

export const CodeupChangeRequestDetail = Schema.Struct({
  localId: Schema.Number,
  title: Schema.String,
  // List payloads use `state`; detail payloads use `status`.
  status: Schema.optional(Schema.NullOr(Schema.String)),
  state: Schema.optional(Schema.NullOr(Schema.String)),
  sourceBranch: Schema.optional(Schema.NullOr(Schema.String)),
  sourceRef: Schema.optional(Schema.NullOr(Schema.String)),
  targetBranch: Schema.String,
  description: Schema.optional(Schema.NullOr(Schema.String)),
  workInProgress: Schema.optional(Schema.Boolean),
  webUrl: Schema.optional(Schema.String),
  detailUrl: Schema.optional(Schema.String),
  createTime: Schema.optional(Schema.NullOr(Schema.String)),
  createdAt: Schema.optional(Schema.NullOr(Schema.String)),
  updateTime: Schema.optional(Schema.NullOr(Schema.String)),
  updatedAt: Schema.optional(Schema.NullOr(Schema.String)),
  mergedRevision: Schema.optional(Schema.NullOr(Schema.String)),
  sourceCommitId: Schema.optional(Schema.NullOr(Schema.String)),
  projectId: Schema.optional(Schema.Union([Schema.Number, Schema.String])),
  ahead: Schema.optional(Schema.Number),
  behind: Schema.optional(Schema.Number),
  conflictCheckStatus: Schema.optional(Schema.String),
  hasConflict: Schema.optional(Schema.Boolean),
  allRequirementsPass: Schema.optional(Schema.Boolean),
  supportMergeFastForwardOnly: Schema.optional(Schema.Boolean),
  supportMergeFFOnly: Schema.optional(Schema.Boolean),
  author: Schema.optional(Schema.NullOr(CodeupActor)),
  reviewers: Schema.optional(Schema.Array(CodeupActor)),
  totalCommentCount: Schema.optional(Schema.Number),
  unResolvedCommentCount: Schema.optional(Schema.Number),
});

export const CodeupRepository = Schema.Struct({
  id: Schema.optional(Schema.Union([Schema.Number, Schema.String])),
  accessLevel: Schema.optional(Schema.Union([Schema.Number, Schema.String])),
  pathWithNamespace: Schema.optional(Schema.String),
  defaultBranch: Schema.optional(Schema.NullOr(Schema.String)),
  httpUrlToRepo: Schema.optional(Schema.String),
  sshUrlToRepo: Schema.optional(Schema.String),
  webUrl: Schema.optional(Schema.String),
});

export const CodeupComment = Schema.Struct({
  commentBizId: Schema.optional(Schema.String),
  bizId: Schema.optional(Schema.String),
  id: Schema.optional(Schema.Union([Schema.String, Schema.Number])),
  content: Schema.optional(Schema.String),
  commentType: Schema.optional(Schema.String),
  comment_type: Schema.optional(Schema.String),
  filePath: Schema.optional(Schema.NullOr(Schema.String)),
  file_path: Schema.optional(Schema.NullOr(Schema.String)),
  lineNumber: Schema.optional(Schema.NullOr(Schema.Number)),
  line_number: Schema.optional(Schema.NullOr(Schema.Number)),
  resolved: Schema.optional(Schema.Boolean),
  parentCommentBizId: Schema.optional(Schema.NullOr(Schema.String)),
  parent_comment_biz_id: Schema.optional(Schema.NullOr(Schema.String)),
  author: Schema.optional(Schema.NullOr(CodeupActor)),
  createTime: Schema.optional(Schema.NullOr(Schema.String)),
  createdAt: Schema.optional(Schema.NullOr(Schema.String)),
});

export const CodeupCommentList = Schema.Union([
  Schema.Array(CodeupComment),
  Schema.Struct({ result: Schema.Array(CodeupComment) }),
  Schema.Struct({ comments: Schema.Array(CodeupComment) }),
]);

export const CodeupPatchSet = Schema.Struct({
  patchSetBizId: Schema.optional(Schema.String),
  relatedMergeItemType: Schema.optional(Schema.String),
  commitId: Schema.optional(Schema.String),
  createTime: Schema.optional(Schema.NullOr(Schema.String)),
  versionNo: Schema.optional(Schema.Number),
});

export const CodeupPatchSetList = Schema.Union([
  Schema.Array(CodeupPatchSet),
  Schema.Struct({ result: Schema.Array(CodeupPatchSet) }),
]);

export const CodeupCompareDiff = Schema.Struct({
  diff: Schema.optional(Schema.String),
  oldPath: Schema.optional(Schema.String),
  newPath: Schema.optional(Schema.String),
  newFile: Schema.optional(Schema.Boolean),
  deletedFile: Schema.optional(Schema.Boolean),
  renamedFile: Schema.optional(Schema.Boolean),
});

export const CodeupCompare = Schema.Struct({
  diffs: Schema.optional(Schema.Array(CodeupCompareDiff)),
  commits: Schema.optional(
    Schema.Array(
      Schema.Struct({
        id: Schema.optional(Schema.String),
        shortId: Schema.optional(Schema.String),
        title: Schema.optional(Schema.String),
        message: Schema.optional(Schema.String),
        authoredDate: Schema.optional(Schema.NullOr(Schema.String)),
        committedDate: Schema.optional(Schema.NullOr(Schema.String)),
        authorName: Schema.optional(Schema.NullOr(Schema.String)),
      }),
    ),
  ),
});

export const CodeupCiCheckItem = Schema.Struct({
  taskName: Schema.optional(Schema.String),
  state: Schema.optional(Schema.String),
  buildUrl: Schema.optional(Schema.String),
  targetUrl: Schema.optional(Schema.String),
  context: Schema.optional(Schema.String),
  description: Schema.optional(Schema.String),
  required: Schema.optional(Schema.Boolean),
});

export const CodeupCiCheckList = Schema.Struct({
  checkList: Schema.optional(Schema.Array(CodeupCiCheckItem)),
  check_list: Schema.optional(Schema.Array(CodeupCiCheckItem)),
  commitStatuses: Schema.optional(Schema.Array(CodeupCiCheckItem)),
  commit_statuses: Schema.optional(Schema.Array(CodeupCiCheckItem)),
  status: Schema.optional(Schema.String),
});

export const CodeupPlatformUser = Schema.Struct({
  id: Schema.optional(Schema.Union([Schema.String, Schema.Number])),
  name: Schema.optional(Schema.String),
  username: Schema.optional(Schema.String),
  email: Schema.optional(Schema.String),
});

export function commentsOf(
  list: typeof CodeupCommentList.Type,
): ReadonlyArray<typeof CodeupComment.Type> {
  if (Array.isArray(list)) return list;
  const record = list as {
    readonly result?: ReadonlyArray<typeof CodeupComment.Type>;
    readonly comments?: ReadonlyArray<typeof CodeupComment.Type>;
  };
  return record.result ?? record.comments ?? [];
}

export function patchSetsOf(
  list: typeof CodeupPatchSetList.Type,
): ReadonlyArray<typeof CodeupPatchSet.Type> {
  if (Array.isArray(list)) return list;
  return (list as { readonly result: ReadonlyArray<typeof CodeupPatchSet.Type> }).result;
}

export function changeRequestSourceBranch(
  row: Pick<typeof CodeupChangeRequestDetail.Type, "sourceBranch" | "sourceRef">,
): string {
  const branch = row.sourceBranch?.trim();
  if (branch) return branch;
  const ref = row.sourceRef?.trim();
  if (!ref) return "HEAD";
  const heads = /^refs\/heads\/(.+)$/u.exec(ref);
  return heads?.[1] ?? ref;
}

export function supportMergeFastForwardOnly(
  row: Pick<
    typeof CodeupChangeRequestDetail.Type,
    "supportMergeFastForwardOnly" | "supportMergeFFOnly"
  >,
): boolean | undefined {
  return row.supportMergeFastForwardOnly ?? row.supportMergeFFOnly;
}

export function ciChecksOf(
  list: typeof CodeupCiCheckList.Type,
): ReadonlyArray<typeof CodeupCiCheckItem.Type> {
  return [
    ...(list.checkList ?? list.check_list ?? []),
    ...(list.commitStatuses ?? list.commit_statuses ?? []),
  ];
}

const UNKNOWN_TIME = "1970-01-01T00:00:00.000Z";

export function commentId(comment: typeof CodeupComment.Type): string {
  return (
    comment.commentBizId ??
    comment.bizId ??
    (comment.id === undefined ? "comment" : String(comment.id))
  );
}

export function mapComment(
  comment: typeof CodeupComment.Type,
  changeRequestUrl: string,
): PullRequestComment {
  const type = comment.commentType ?? comment.comment_type ?? "GLOBAL_COMMENT";
  const path = comment.filePath ?? comment.file_path ?? null;
  return {
    id: commentId(comment),
    kind: type === "INLINE_COMMENT" ? "review-comment" : "issue-comment",
    author: mapActor(comment.author),
    body: comment.content ?? "",
    createdAt: comment.createTime ?? comment.createdAt ?? UNKNOWN_TIME,
    url: changeRequestUrl,
    path,
    reviewState: null,
  };
}

export function mapReviewThreads(
  comments: ReadonlyArray<typeof CodeupComment.Type>,
): ReadonlyArray<PullRequestReviewThread> {
  const roots = comments.filter((comment) => {
    const type = comment.commentType ?? comment.comment_type;
    return (
      type === "INLINE_COMMENT" && !(comment.parentCommentBizId ?? comment.parent_comment_biz_id)
    );
  });
  return roots.map((root) => {
    const id = commentId(root);
    const replies = comments.filter(
      (comment) => (comment.parentCommentBizId ?? comment.parent_comment_biz_id) === id,
    );
    const path = root.filePath ?? root.file_path ?? "unknown";
    const line = root.lineNumber ?? root.line_number ?? null;
    const threadComments = [root, ...replies].map((comment) => ({
      id: commentId(comment),
      author: mapActor(comment.author),
      body: comment.content ?? "",
      createdAt: comment.createTime ?? comment.createdAt ?? UNKNOWN_TIME,
      url: null,
    }));
    return {
      id,
      path,
      line,
      side: "right" as const,
      isResolved: root.resolved === true,
      isOutdated: false,
      comments: threadComments,
      commentCount: threadComments.length,
    };
  });
}

export function mapCommits(compare: typeof CodeupCompare.Type): ReadonlyArray<PullRequestCommit> {
  return (compare.commits ?? []).flatMap((commit) => {
    const oid = commit.id?.trim();
    if (!oid) return [];
    return [
      {
        oid,
        messageHeadline: commit.title ?? commit.message?.split("\n")[0] ?? oid.slice(0, 8),
        committedDate: commit.committedDate ?? commit.authoredDate ?? UNKNOWN_TIME,
      },
    ];
  });
}

export function comparePatch(compare: typeof CodeupCompare.Type): string {
  return (compare.diffs ?? [])
    .map((diff) => {
      if (diff.diff && diff.diff.trim() !== "") return diff.diff;
      const oldPath = diff.oldPath ?? "/dev/null";
      const newPath = diff.newPath ?? "/dev/null";
      return `diff --git a/${oldPath} b/${newPath}\n--- a/${oldPath}\n+++ b/${newPath}\n`;
    })
    .join("\n");
}

export function compareDiffStat(compare: typeof CodeupCompare.Type): {
  readonly additions: number;
  readonly deletions: number;
  readonly changedFiles: number;
} {
  let additions = 0;
  let deletions = 0;
  for (const file of compare.diffs ?? []) {
    for (const line of (file.diff ?? "").split("\n")) {
      if (line.startsWith("+") && !line.startsWith("+++")) additions += 1;
      else if (line.startsWith("-") && !line.startsWith("---")) deletions += 1;
    }
  }
  return { additions, deletions, changedFiles: (compare.diffs ?? []).length };
}

export function platformUserLogin(user: typeof CodeupPlatformUser.Type): string | null {
  const login = user.username?.trim() || user.name?.trim();
  return login || null;
}

/** Codeup mirrors GitLab access levels: 30+ can push/merge. */
export function repositoryAllowsWrite(
  accessLevel: string | number | null | undefined,
): boolean {
  if (accessLevel === null || accessLevel === undefined) return true;
  const level = typeof accessLevel === "number" ? accessLevel : Number(accessLevel);
  if (!Number.isFinite(level)) return true;
  return level >= 30;
}

export function repositoryNumericId(
  repository: Pick<typeof CodeupRepository.Type, "id">,
): string | null {
  if (repository.id === undefined) return null;
  const id = String(repository.id).trim();
  return id === "" ? null : id;
}

export function listPageNumber(resumeAfter: string | undefined): number {
  const page = Number(resumeAfter ?? "1");
  return Number.isInteger(page) && page > 0 ? page : 1;
}

export function changeRequestHeadSha(
  row: Pick<typeof CodeupChangeRequestDetail.Type, "mergedRevision" | "sourceCommitId">,
  sourcePatchCommit?: string | null,
): string | undefined {
  const sha =
    row.mergedRevision?.trim() || row.sourceCommitId?.trim() || sourcePatchCommit?.trim() || "";
  return sha === "" ? undefined : sha;
}

export function latestSourcePatchSet(
  patchSets: ReadonlyArray<typeof CodeupPatchSet.Type>,
): typeof CodeupPatchSet.Type | null {
  const sources = patchSets.filter(
    (patch) => patch.relatedMergeItemType === "MERGE_SOURCE" || patch.relatedMergeItemType == null,
  );
  const pool = sources.length > 0 ? sources : patchSets;
  return pool.toSorted((left, right) => (right.versionNo ?? 0) - (left.versionNo ?? 0))[0] ?? null;
}

export function latestTargetPatchSet(
  patchSets: ReadonlyArray<typeof CodeupPatchSet.Type>,
): typeof CodeupPatchSet.Type | null {
  const targets = patchSets.filter((patch) => patch.relatedMergeItemType === "MERGE_TARGET");
  return targets.toSorted((left, right) => (right.versionNo ?? 0) - (left.versionNo ?? 0))[0] ?? null;
}

export function patchSetBizId(patch: typeof CodeupPatchSet.Type): string | null {
  return patch.patchSetBizId?.trim() || null;
}

export type CodeupChangeRequestStatus =
  | "UNDER_DEV"
  | "UNDER_REVIEW"
  | "TO_BE_MERGED"
  | "CLOSED"
  | "MERGED"
  | string;

export function changeRequestStatus(
  row: Pick<typeof CodeupChangeRequestDetail.Type, "status" | "state">,
): CodeupChangeRequestStatus {
  const value = row.status?.trim() || row.state?.trim();
  return value || "UNDER_REVIEW";
}

export function mapChangeRequestState(status: CodeupChangeRequestStatus): PullRequestState {
  switch (status) {
    case "MERGED":
      return "merged";
    case "CLOSED":
      return "closed";
    case "UNDER_DEV":
    case "UNDER_REVIEW":
    case "TO_BE_MERGED":
      return "open";
    default:
      return "open";
  }
}

export function mapIsDraft(input: {
  readonly status?: CodeupChangeRequestStatus | undefined;
  readonly workInProgress?: boolean | undefined;
}): boolean {
  return input.workInProgress === true || input.status === "UNDER_DEV";
}

export function mapMergeability(input: {
  readonly conflictCheckStatus?: string | undefined;
  readonly hasConflict?: boolean | undefined;
  readonly allRequirementsPass?: boolean | undefined;
  readonly status?: CodeupChangeRequestStatus | undefined;
}): PullRequestMergeability {
  if (input.hasConflict === true || input.conflictCheckStatus === "HAS_CONFLICT") {
    return "conflicting";
  }
  if (input.conflictCheckStatus === "CHECKING") return "unknown";
  if (input.status === "TO_BE_MERGED" && input.allRequirementsPass === true) return "mergeable";
  if (input.conflictCheckStatus === "NO_CONFLICT" || input.hasConflict === false) {
    return "mergeable";
  }
  return "unknown";
}

export function mapReviewDecision(
  reviewers:
    | ReadonlyArray<{ readonly reviewOpinionStatus?: string | null | undefined }>
    | undefined,
): PullRequestReviewDecision | null {
  if (!reviewers || reviewers.length === 0) return null;
  if (reviewers.some((reviewer) => reviewer.reviewOpinionStatus === "NOT_PASS")) {
    return "changes-requested";
  }
  const approved = reviewers.filter((reviewer) => reviewer.reviewOpinionStatus === "PASS");
  return approved.length > 0 ? "approved" : null;
}

export function mapActor(
  input:
    | {
        readonly userId?: string | null | undefined;
        readonly username?: string | null | undefined;
        readonly name?: string | null | undefined;
        readonly avatarUrl?: string | null | undefined;
        readonly avatar?: string | null | undefined;
      }
    | null
    | undefined,
): PullRequestActor | null {
  if (!input) return null;
  const login = input.username?.trim() || input.name?.trim();
  if (!login) return null;
  return {
    login,
    name: input.name?.trim() || null,
    avatarUrl: input.avatarUrl ?? input.avatar ?? null,
  };
}

export function mapCheckStatus(state: string | undefined): PullRequestCheck["status"] {
  switch ((state ?? "").toUpperCase()) {
    case "PASS":
    case "SUCCESS":
      return "success";
    case "FAIL":
    case "FAILED":
    case "FAILURE":
      return "failure";
    case "RUNNING":
    case "PENDING":
    case "IN_PROGRESS":
      return "pending";
    default:
      return "neutral";
  }
}

export function mapChecksState(
  checks: ReadonlyArray<Pick<PullRequestCheck, "status">>,
): PullRequestChecksState | null {
  if (checks.length === 0) return null;
  const statuses = new Set(checks.map((check) => check.status));
  if (statuses.has("failure") || statuses.has("cancelled")) return "failing";
  if (statuses.has("pending") || statuses.has("action-required")) return "pending";
  return statuses.has("success") ? "passing" : null;
}

export function mapCiCheck(input: {
  readonly taskName?: string | undefined;
  readonly state?: string | undefined;
  readonly buildUrl?: string | undefined;
  readonly targetUrl?: string | undefined;
  readonly context?: string | undefined;
  readonly description?: string | undefined;
  readonly required?: boolean | undefined;
}): PullRequestCheck {
  return {
    name: input.taskName ?? input.context ?? "check",
    status: mapCheckStatus(input.state),
    description: input.description ?? null,
    url: input.buildUrl ?? input.targetUrl ?? null,
    ...(input.required === undefined ? {} : { required: input.required }),
  };
}

export function mapMergeType(
  method: "merge" | "squash" | "rebase" | undefined,
  supportMergeFastForwardOnly?: boolean,
): string {
  if (supportMergeFastForwardOnly === true) return "ff-only";
  switch (method) {
    case "squash":
      return "squash";
    case "rebase":
      return "rebase";
    case "merge":
    default:
      return "no-fast-forward";
  }
}

export function mapReviewVerdict(
  verdict: "comment" | "approve" | "request-changes",
): string | null {
  switch (verdict) {
    case "approve":
      return "PASS";
    case "request-changes":
      return "NOT_PASS";
    case "comment":
      return null;
    default: {
      const _exhaustive: never = verdict;
      return _exhaustive;
    }
  }
}
