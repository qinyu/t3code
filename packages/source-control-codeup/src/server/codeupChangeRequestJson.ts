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

const text = Schema.optional(Schema.NullOr(Schema.String));
const flag = Schema.optional(Schema.Boolean);
const count = Schema.optional(Schema.Number);

export const CodeupActor = Schema.Struct({
  username: text,
  name: text,
  avatarUrl: text,
  avatar: text,
  reviewOpinionStatus: text,
});

export const CodeupChangeRequestDetail = Schema.Struct({
  localId: Schema.Number,
  title: Schema.String,
  // List payloads use `state`; detail payloads use `status`.
  status: text,
  state: text,
  sourceBranch: text,
  sourceRef: text,
  targetBranch: Schema.String,
  description: text,
  workInProgress: flag,
  webUrl: Schema.optional(Schema.String),
  detailUrl: Schema.optional(Schema.String),
  createTime: text,
  createdAt: text,
  updateTime: text,
  updatedAt: text,
  mergedRevision: text,
  sourceCommitId: text,
  projectId: Schema.optional(Schema.Union([Schema.Number, Schema.String])),
  behind: count,
  conflictCheckStatus: Schema.optional(Schema.String),
  hasConflict: flag,
  allRequirementsPass: flag,
  supportMergeFastForwardOnly: flag,
  supportMergeFFOnly: flag,
  author: Schema.optional(Schema.NullOr(CodeupActor)),
  reviewers: Schema.optional(Schema.Array(CodeupActor)),
  totalCommentCount: count,
});

export const CodeupChangeRequestList = Schema.Union([
  Schema.Array(CodeupChangeRequestDetail),
  Schema.Struct({ items: Schema.Array(CodeupChangeRequestDetail) }),
  Schema.Struct({ result: Schema.Array(CodeupChangeRequestDetail) }),
]);

export const CodeupRepository = Schema.Struct({
  id: Schema.optional(Schema.Union([Schema.Number, Schema.String])),
  accessLevel: Schema.optional(Schema.Union([Schema.Number, Schema.String])),
  pathWithNamespace: Schema.optional(Schema.String),
  defaultBranch: text,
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
  filePath: text,
  file_path: text,
  lineNumber: Schema.optional(Schema.NullOr(Schema.Number)),
  line_number: Schema.optional(Schema.NullOr(Schema.Number)),
  resolved: flag,
  parentCommentBizId: text,
  parent_comment_biz_id: text,
  author: Schema.optional(Schema.NullOr(CodeupActor)),
  createTime: text,
  createdAt: text,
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
  versionNo: count,
});

export const CodeupPatchSetList = Schema.Union([
  Schema.Array(CodeupPatchSet),
  Schema.Struct({ result: Schema.Array(CodeupPatchSet) }),
]);

export const CodeupCompareDiff = Schema.Struct({
  diff: Schema.optional(Schema.String),
  oldPath: Schema.optional(Schema.String),
  newPath: Schema.optional(Schema.String),
  deletedFile: flag,
});

export const CodeupCompare = Schema.Struct({
  diffs: Schema.optional(Schema.Array(CodeupCompareDiff)),
  commits: Schema.optional(
    Schema.Array(
      Schema.Struct({
        id: Schema.optional(Schema.String),
        title: Schema.optional(Schema.String),
        message: Schema.optional(Schema.String),
        authoredDate: text,
        committedDate: text,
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
  required: flag,
});

export const CodeupCiCheckList = Schema.Struct({
  checkList: Schema.optional(Schema.Array(CodeupCiCheckItem)),
  check_list: Schema.optional(Schema.Array(CodeupCiCheckItem)),
  commitStatuses: Schema.optional(Schema.Array(CodeupCiCheckItem)),
  commit_statuses: Schema.optional(Schema.Array(CodeupCiCheckItem)),
});

export const CodeupPlatformUser = Schema.Struct({
  name: Schema.optional(Schema.String),
  username: Schema.optional(Schema.String),
});

export const decodeCodeupPlatformUserJson = Schema.decodeEffect(
  Schema.fromJsonString(CodeupPlatformUser),
);

const UNKNOWN_TIME = "1970-01-01T00:00:00.000Z";

const either = <T>(camel: T | undefined, snake: T | undefined): T | undefined => camel ?? snake;

function unwrapRows<T>(
  list:
    | ReadonlyArray<T>
    | { readonly items: ReadonlyArray<T> }
    | { readonly result: ReadonlyArray<T> }
    | { readonly comments: ReadonlyArray<T> },
): ReadonlyArray<T> {
  if (Array.isArray(list)) return list;
  const record = list as {
    readonly items?: ReadonlyArray<T>;
    readonly result?: ReadonlyArray<T>;
    readonly comments?: ReadonlyArray<T>;
  };
  return record.items ?? record.result ?? record.comments ?? [];
}

export { unwrapRows as listRows };

export function changeRequestUrl(
  host: string,
  repository: string,
  number: number,
  row: Pick<typeof CodeupChangeRequestDetail.Type, "webUrl" | "detailUrl">,
): string {
  return row.webUrl ?? row.detailUrl ?? `https://${host}/${repository}/change/${number}`;
}

export function changeRequestSourceBranch(
  row: Pick<typeof CodeupChangeRequestDetail.Type, "sourceBranch" | "sourceRef">,
): string {
  const branch = row.sourceBranch?.trim();
  if (branch) return branch;
  const ref = row.sourceRef?.trim();
  if (!ref) return "HEAD";
  return /^refs\/heads\/(.+)$/u.exec(ref)?.[1] ?? ref;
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

function commentId(comment: typeof CodeupComment.Type): string {
  return (
    comment.commentBizId ??
    comment.bizId ??
    (comment.id === undefined ? "comment" : String(comment.id))
  );
}

function commentType(comment: typeof CodeupComment.Type): string | undefined {
  return either(comment.commentType, comment.comment_type);
}

function commentParent(comment: typeof CodeupComment.Type): string | null | undefined {
  return either(comment.parentCommentBizId, comment.parent_comment_biz_id);
}

function commentPath(comment: typeof CodeupComment.Type): string | null | undefined {
  return either(comment.filePath, comment.file_path);
}

function commentTime(comment: typeof CodeupComment.Type): string {
  return comment.createTime ?? comment.createdAt ?? UNKNOWN_TIME;
}

export function mapComment(
  comment: typeof CodeupComment.Type,
  changeRequestUrl: string,
): PullRequestComment {
  return {
    id: commentId(comment),
    kind: commentType(comment) === "INLINE_COMMENT" ? "review-comment" : "issue-comment",
    author: mapActor(comment.author),
    body: comment.content ?? "",
    createdAt: commentTime(comment),
    url: changeRequestUrl,
    path: commentPath(comment) ?? null,
    reviewState: null,
  };
}

export function mapReviewThreads(
  comments: ReadonlyArray<typeof CodeupComment.Type>,
): ReadonlyArray<PullRequestReviewThread> {
  return comments
    .filter((comment) => commentType(comment) === "INLINE_COMMENT" && !commentParent(comment))
    .map((root) => {
      const id = commentId(root);
      const threadComments = [
        root,
        ...comments.filter((comment) => commentParent(comment) === id),
      ].map((comment) => ({
        id: commentId(comment),
        author: mapActor(comment.author),
        body: comment.content ?? "",
        createdAt: commentTime(comment),
        url: null,
      }));
      return {
        id,
        path: commentPath(root) ?? "unknown",
        line: either(root.lineNumber, root.line_number) ?? null,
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
  return user.username?.trim() || user.name?.trim() || null;
}

/** Codeup mirrors GitLab access levels: 30+ can push/merge. */
export function repositoryAllowsWrite(accessLevel: string | number | null | undefined): boolean {
  if (accessLevel === null || accessLevel === undefined) return true;
  const level = typeof accessLevel === "number" ? accessLevel : Number(accessLevel);
  return !Number.isFinite(level) || level >= 30;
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

function newestPatchSet(
  patchSets: ReadonlyArray<typeof CodeupPatchSet.Type>,
): typeof CodeupPatchSet.Type | null {
  return (
    patchSets.toSorted((left, right) => (right.versionNo ?? 0) - (left.versionNo ?? 0))[0] ?? null
  );
}

export function latestSourcePatchSet(
  patchSets: ReadonlyArray<typeof CodeupPatchSet.Type>,
): typeof CodeupPatchSet.Type | null {
  const sources = patchSets.filter(
    (patch) => patch.relatedMergeItemType === "MERGE_SOURCE" || patch.relatedMergeItemType == null,
  );
  return newestPatchSet(sources.length > 0 ? sources : patchSets);
}

export function latestTargetPatchSet(
  patchSets: ReadonlyArray<typeof CodeupPatchSet.Type>,
): typeof CodeupPatchSet.Type | null {
  return newestPatchSet(patchSets.filter((patch) => patch.relatedMergeItemType === "MERGE_TARGET"));
}

function patchSetBizId(patch: typeof CodeupPatchSet.Type): string | null {
  return patch.patchSetBizId?.trim() || null;
}

export function sourcePatchBizId(
  patchSets: ReadonlyArray<typeof CodeupPatchSet.Type>,
): string | null {
  const patch = latestSourcePatchSet(patchSets);
  return patch ? patchSetBizId(patch) : null;
}

export function changeRequestStatus(
  row: Pick<typeof CodeupChangeRequestDetail.Type, "status" | "state">,
): string {
  return row.status?.trim() || row.state?.trim() || "UNDER_REVIEW";
}

export function mapChangeRequestState(status: string): PullRequestState {
  if (status === "MERGED") return "merged";
  if (status === "CLOSED") return "closed";
  return "open";
}

export function mapIsDraft(input: {
  readonly status?: string | undefined;
  readonly workInProgress?: boolean | undefined;
}): boolean {
  return input.workInProgress === true || input.status === "UNDER_DEV";
}

export function mapMergeability(input: {
  readonly conflictCheckStatus?: string | undefined;
  readonly hasConflict?: boolean | undefined;
  readonly allRequirementsPass?: boolean | undefined;
  readonly status?: string | undefined;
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
  return reviewers.some((reviewer) => reviewer.reviewOpinionStatus === "PASS") ? "approved" : null;
}

export function mapActor(
  input:
    | {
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

const CHECK_STATUS: Readonly<Record<string, PullRequestCheck["status"]>> = {
  PASS: "success",
  SUCCESS: "success",
  SUCCEEDED: "success",
  FAIL: "failure",
  FAILED: "failure",
  FAILURE: "failure",
  ERROR: "failure",
  TIMEOUT: "failure",
  CANCELLED: "cancelled",
  CANCELED: "cancelled",
  CANCEL: "cancelled",
  RUNNING: "pending",
  PENDING: "pending",
  IN_PROGRESS: "pending",
  QUEUED: "pending",
  WAITING: "pending",
  INIT: "pending",
  SKIPPED: "neutral",
  NEUTRAL: "neutral",
};

function mapCheckStatus(state: string | undefined): PullRequestCheck["status"] {
  // Unknown host states must not count as passing, or the sidebar can offer Merge.
  return CHECK_STATUS[(state ?? "").toUpperCase()] ?? "pending";
}

export function mapChecksState(
  checks: ReadonlyArray<Pick<PullRequestCheck, "status">>,
): PullRequestChecksState | null {
  if (checks.length === 0) return null;
  if (checks.some((check) => check.status === "failure" || check.status === "cancelled")) {
    return "failing";
  }
  if (checks.some((check) => check.status === "pending" || check.status === "action-required")) {
    return "pending";
  }
  if (checks.every((check) => check.status === "success" || check.status === "neutral")) {
    return checks.some((check) => check.status === "success") ? "passing" : null;
  }
  return "pending";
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
  method: "merge" | "squash" | "rebase" | "fast-forward" | undefined,
  supportMergeFastForwardOnly?: boolean,
): string {
  if (supportMergeFastForwardOnly === true || method === "fast-forward") return "ff-only";
  switch (method) {
    case "squash":
      return "squash";
    case "rebase":
      return "rebase";
    case "merge":
    case undefined:
      return "no-fast-forward";
    default: {
      const _exhaustive: never = method;
      return _exhaustive;
    }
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
