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
  mergedAt: text,
  mergeTime: text,
  closedAt: text,
  closeTime: text,
  closedTime: text,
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
  checkList: Schema.optional(
    Schema.Struct({
      requirementRuleItems: Schema.optional(
        Schema.Array(
          Schema.Struct({
            itemType: Schema.optional(Schema.String),
            item_type: Schema.optional(Schema.String),
            pass: flag,
          }),
        ),
      ),
      requirement_rule_items: Schema.optional(
        Schema.Array(
          Schema.Struct({
            itemType: Schema.optional(Schema.String),
            item_type: Schema.optional(Schema.String),
            pass: flag,
          }),
        ),
      ),
    }),
  ),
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

export const CodeupCheckRun = Schema.Struct({
  name: Schema.optional(Schema.String),
  status: Schema.optional(Schema.String),
  conclusion: Schema.optional(Schema.String),
  detailsUrl: Schema.optional(Schema.String),
  details_url: Schema.optional(Schema.String),
  output: Schema.optional(
    Schema.Struct({
      summary: Schema.optional(Schema.String),
      title: Schema.optional(Schema.String),
    }),
  ),
});

export const CodeupCheckRunList = Schema.Union([
  Schema.Array(CodeupCheckRun),
  Schema.Struct({ result: Schema.Array(CodeupCheckRun) }),
  Schema.Struct({ checkRuns: Schema.Array(CodeupCheckRun) }),
  Schema.Struct({ check_runs: Schema.Array(CodeupCheckRun) }),
  Schema.Struct({ data: Schema.Array(CodeupCheckRun) }),
  Schema.Struct({ list: Schema.Array(CodeupCheckRun) }),
]);

export const CodeupCiCheckList = Schema.Struct({
  checkList: Schema.optional(Schema.Array(CodeupCiCheckItem)),
  check_list: Schema.optional(Schema.Array(CodeupCiCheckItem)),
  commitStatuses: Schema.optional(Schema.Array(CodeupCiCheckItem)),
  commit_statuses: Schema.optional(Schema.Array(CodeupCiCheckItem)),
  checkRuns: Schema.optional(Schema.Array(CodeupCheckRun)),
  check_runs: Schema.optional(Schema.Array(CodeupCheckRun)),
});

export const CodeupProtectedBranch = Schema.Struct({
  branch: Schema.optional(Schema.String),
  matches: Schema.optional(Schema.Array(Schema.String)),
});

export const CodeupProtectedBranchList = Schema.Union([
  Schema.Array(CodeupProtectedBranch),
  Schema.Struct({ result: Schema.Array(CodeupProtectedBranch) }),
]);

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

export function checkRunsOf(list: unknown): ReadonlyArray<typeof CodeupCheckRun.Type> {
  if (Array.isArray(list)) return list as ReadonlyArray<typeof CodeupCheckRun.Type>;
  if (list === null || typeof list !== "object") return [];
  const record = list as {
    readonly result?: ReadonlyArray<typeof CodeupCheckRun.Type>;
    readonly checkRuns?: ReadonlyArray<typeof CodeupCheckRun.Type>;
    readonly check_runs?: ReadonlyArray<typeof CodeupCheckRun.Type>;
    readonly data?: ReadonlyArray<typeof CodeupCheckRun.Type>;
    readonly list?: ReadonlyArray<typeof CodeupCheckRun.Type>;
  };
  return record.checkRuns ?? record.check_runs ?? record.result ?? record.data ?? record.list ?? [];
}

export function protectedBranchesOf(
  list: unknown,
): ReadonlyArray<typeof CodeupProtectedBranch.Type> {
  if (Array.isArray(list)) return list as ReadonlyArray<typeof CodeupProtectedBranch.Type>;
  if (list !== null && typeof list === "object" && "result" in list) {
    const result = (list as { readonly result?: unknown }).result;
    return Array.isArray(result)
      ? (result as ReadonlyArray<typeof CodeupProtectedBranch.Type>)
      : [];
  }
  return [];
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

function firstTime(...values: ReadonlyArray<string | null | undefined>): string | null {
  for (const value of values) {
    const trimmed = value?.trim();
    if (trimmed) return trimmed;
  }
  return null;
}

export function changeRequestTerminalTimes(
  row: Pick<
    typeof CodeupChangeRequestDetail.Type,
    | "status"
    | "state"
    | "mergedAt"
    | "mergeTime"
    | "closedAt"
    | "closeTime"
    | "closedTime"
    | "updateTime"
    | "updatedAt"
    | "createTime"
    | "createdAt"
  >,
): { readonly mergedAt: string | null; readonly closedAt: string | null } {
  const state = mapChangeRequestState(changeRequestStatus(row));
  const updatedAt =
    firstTime(row.updateTime, row.updatedAt, row.createTime, row.createdAt) ??
    "1970-01-01T00:00:00.000Z";
  return {
    mergedAt: firstTime(row.mergedAt, row.mergeTime) ?? (state === "merged" ? updatedAt : null),
    closedAt:
      firstTime(row.closedAt, row.closeTime, row.closedTime) ??
      (state === "closed" ? updatedAt : null),
  };
}

export function mapIsDraft(input: {
  readonly status?: string | undefined;
  readonly workInProgress?: boolean | undefined;
}): boolean {
  return input.workInProgress === true || input.status === "UNDER_DEV";
}

const REQUIREMENT_RULES = new Set([
  "MERGE_CONFLICT_CHECK",
  "REVIEWER_APPROVED_CHECK",
  "CI_CHECK",
  "DISCUSSION_CHECK",
  "UNRESOLVED_COMMENT_CHECK",
]);

export function requirementRuleItems(
  row: Pick<typeof CodeupChangeRequestDetail.Type, "checkList">,
): ReadonlyArray<{ readonly itemType?: string | undefined; readonly pass?: boolean | undefined }> {
  const items = row.checkList?.requirementRuleItems ?? row.checkList?.requirement_rule_items ?? [];
  return items.map((item) => ({
    itemType: item.itemType ?? item.item_type,
    pass: item.pass,
  }));
}

export function codeupRequirementsBlockMerge(
  row: Pick<typeof CodeupChangeRequestDetail.Type, "allRequirementsPass" | "checkList">,
): boolean {
  if (row.allRequirementsPass === false) return true;
  return requirementRuleItems(row).some(
    (item) => item.pass === false && REQUIREMENT_RULES.has(item.itemType ?? ""),
  );
}

export function mapMergeability(input: {
  readonly conflictCheckStatus?: string | undefined;
  readonly hasConflict?: boolean | undefined;
  readonly allRequirementsPass?: boolean | undefined;
  readonly status?: string | undefined;
  readonly requirementItems?: ReadonlyArray<{
    readonly itemType?: string | undefined;
    readonly pass?: boolean | undefined;
  }>;
}): PullRequestMergeability {
  if (
    input.hasConflict === true ||
    input.conflictCheckStatus === "HAS_CONFLICT" ||
    input.requirementItems?.some(
      (item) => item.itemType === "MERGE_CONFLICT_CHECK" && item.pass === false,
    )
  ) {
    return "conflicting";
  }
  if (input.conflictCheckStatus === "CHECKING") return "unknown";
  if (
    input.allRequirementsPass === false ||
    input.requirementItems?.some(
      (item) => item.pass === false && REQUIREMENT_RULES.has(item.itemType ?? ""),
    )
  ) {
    return "unknown";
  }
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
  requirementItems?: ReadonlyArray<{
    readonly itemType?: string | undefined;
    readonly pass?: boolean | undefined;
  }>,
): PullRequestReviewDecision | null {
  if (reviewers?.some((reviewer) => reviewer.reviewOpinionStatus === "NOT_PASS")) {
    return "changes-requested";
  }
  const reviewRule = requirementItems?.find((item) => item.itemType === "REVIEWER_APPROVED_CHECK");
  const approved = reviewers?.some((reviewer) => reviewer.reviewOpinionStatus === "PASS") === true;
  if (reviewRule?.pass === false || ((reviewers?.length ?? 0) > 0 && !approved)) {
    return "review-required";
  }
  if (approved || reviewRule?.pass === true) return "approved";
  return null;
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
    url: publicHttpUrl(input.buildUrl ?? input.targetUrl),
    ...(input.required === undefined ? {} : { required: input.required }),
  };
}

function publicHttpUrl(value: string | undefined): string | null {
  const url = value?.trim() ?? "";
  return url.startsWith("https://") || url.startsWith("http://") ? url : null;
}

const CHECK_RUN_CONCLUSION: Readonly<Record<string, PullRequestCheck["status"]>> = {
  success: "success",
  failure: "failure",
  timed_out: "failure",
  cancelled: "cancelled",
  neutral: "neutral",
  skipped: "skipped",
};

export function mapCheckRun(input: typeof CodeupCheckRun.Type): PullRequestCheck {
  const status = (input.status ?? "").toLowerCase();
  const conclusion = (input.conclusion ?? "").toLowerCase();
  const mapped =
    status === "queued" || status === "in_progress"
      ? "pending"
      : (CHECK_RUN_CONCLUSION[conclusion] ?? "pending");
  return {
    name: input.name?.trim() || "check",
    status: mapped,
    description: input.output?.summary?.trim() || input.output?.title?.trim() || null,
    url: publicHttpUrl(input.detailsUrl ?? input.details_url),
  };
}

export function mergeChecks(
  primary: ReadonlyArray<PullRequestCheck>,
  extra: ReadonlyArray<PullRequestCheck>,
): ReadonlyArray<PullRequestCheck> {
  const seen = new Set(primary.map((check) => check.name));
  return [...primary, ...extra.filter((check) => !seen.has(check.name))];
}

export function deletableSourceBranch(branch: string): boolean {
  const name = branch.trim();
  return name !== "" && name !== "HEAD" && !name.startsWith("refs/changes/");
}

function branchRuleMatches(pattern: string, branch: string): boolean {
  if (pattern === branch) return true;
  if (!pattern.includes("*") && !pattern.includes("?")) return false;
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/gu, "\\$&")
    .replaceAll("*", ".*")
    .replaceAll("?", ".");
  return new RegExp(`^${escaped}$`, "u").test(branch);
}

export function sourceBranchProtected(
  rules: ReadonlyArray<typeof CodeupProtectedBranch.Type>,
  branch: string,
): boolean {
  return rules.some(
    (rule) =>
      (rule.branch !== undefined && branchRuleMatches(rule.branch, branch)) ||
      (rule.matches ?? []).includes(branch),
  );
}

export function codeupMergeMessage(input: {
  readonly localId: number;
  readonly sourceBranch: string;
  readonly targetBranch: string;
  readonly reviewers?:
    | ReadonlyArray<{
        readonly reviewOpinionStatus?: string | null | undefined;
        readonly name?: string | null | undefined;
        readonly username?: string | null | undefined;
      }>
    | undefined;
}): string {
  const message = `Merge !${input.localId} (${input.sourceBranch} -> ${input.targetBranch}) via T3 Code`;
  const reviewed = (input.reviewers ?? []).flatMap((reviewer) => {
    if (reviewer.reviewOpinionStatus !== "PASS") return [];
    const name = reviewer.name?.trim() || reviewer.username?.trim();
    return name ? [name] : [];
  });
  return reviewed.length === 0 ? message : `${message}\nReviewed-by: ${reviewed.join(", ")}`;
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
