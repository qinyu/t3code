import { describe, expect, it } from "vite-plus/test";

import {
  changeRequestHeadSha,
  changeRequestSourceBranch,
  changeRequestStatus,
  ciChecksOf,
  compareDiffStat,
  comparePatch,
  latestSourcePatchSet,
  latestTargetPatchSet,
  listPageNumber,
  mapChangeRequestState,
  mapChecksState,
  mapCiCheck,
  mapIsDraft,
  mapMergeability,
  mapMergeType,
  mapReviewDecision,
  mapReviewThreads,
  mapReviewVerdict,
  platformUserLogin,
  repositoryAllowsWrite,
  repositoryNumericId,
  supportMergeFastForwardOnly,
} from "./codeupChangeRequestJson.ts";

describe("codeupChangeRequestJson", () => {
  it("maps Codeup statuses onto open, closed, and merged", () => {
    expect(mapChangeRequestState("UNDER_DEV")).toBe("open");
    expect(mapChangeRequestState("UNDER_REVIEW")).toBe("open");
    expect(mapChangeRequestState("TO_BE_MERGED")).toBe("open");
    expect(mapChangeRequestState("CLOSED")).toBe("closed");
    expect(mapChangeRequestState("MERGED")).toBe("merged");
  });

  it("normalizes list state vs detail status and nullable source branches", () => {
    expect(changeRequestStatus({ state: "UNDER_REVIEW" })).toBe("UNDER_REVIEW");
    expect(changeRequestStatus({ status: "MERGED", state: "opened" })).toBe("MERGED");
    expect(changeRequestSourceBranch({ sourceBranch: "feature" })).toBe("feature");
    expect(changeRequestSourceBranch({ sourceBranch: null, sourceRef: "refs/heads/feature" })).toBe(
      "feature",
    );
    expect(
      changeRequestSourceBranch({ sourceBranch: null, sourceRef: "refs/changes/7/head" }),
    ).toBe("refs/changes/7/head");
    expect(supportMergeFastForwardOnly({ supportMergeFFOnly: true })).toBe(true);
    expect(supportMergeFastForwardOnly({ supportMergeFastForwardOnly: false })).toBe(false);
  });

  it("treats UNDER_DEV and workInProgress as draft", () => {
    expect(mapIsDraft({ status: "UNDER_DEV" })).toBe(true);
    expect(mapIsDraft({ status: "UNDER_REVIEW", workInProgress: true })).toBe(true);
    expect(mapIsDraft({ status: "UNDER_REVIEW" })).toBe(false);
  });

  it("maps conflict and requirement fields onto mergeability", () => {
    expect(mapMergeability({ conflictCheckStatus: "HAS_CONFLICT" })).toBe("conflicting");
    expect(mapMergeability({ hasConflict: true })).toBe("conflicting");
    expect(mapMergeability({ status: "TO_BE_MERGED", allRequirementsPass: true })).toBe(
      "mergeable",
    );
    expect(mapMergeability({ conflictCheckStatus: "CHECKING" })).toBe("unknown");
  });

  it("maps reviewer opinions onto review decisions", () => {
    expect(mapReviewDecision([{ reviewOpinionStatus: "PASS" }])).toBe("approved");
    expect(
      mapReviewDecision([{ reviewOpinionStatus: "PASS" }, { reviewOpinionStatus: "NOT_PASS" }]),
    ).toBe("changes-requested");
    expect(mapReviewDecision([])).toBeNull();
  });

  it("maps CI check rows and aggregate check state", () => {
    const pass = mapCiCheck({ taskName: "build", state: "PASS", buildUrl: "https://flow/1" });
    expect(pass).toMatchObject({
      name: "build",
      status: "success",
      url: "https://flow/1",
    });
    const running = mapCiCheck({ taskName: "scan", state: "RUNNING" });
    expect(running.status).toBe("pending");
    expect(mapChecksState([pass, running])).toBe("pending");
    expect(mapChecksState([pass, mapCiCheck({ taskName: "x", state: "FAIL" })])).toBe("failing");
    expect(mapCiCheck({ taskName: "queue", state: "QUEUED" }).status).toBe("pending");
    expect(mapCiCheck({ taskName: "wait", state: "WAITING" }).status).toBe("pending");
    expect(mapCiCheck({ taskName: "err", state: "ERROR" }).status).toBe("failure");
    expect(mapCiCheck({ taskName: "slow", state: "TIMEOUT" }).status).toBe("failure");
    expect(mapCiCheck({ taskName: "stop", state: "CANCELLED" }).status).toBe("cancelled");
    expect(mapCiCheck({ taskName: "odd", state: "SOMETHING_NEW" }).status).toBe("pending");
    expect(mapChecksState([pass, mapCiCheck({ taskName: "stop", state: "CANCELLED" })])).toBe(
      "failing",
    );
    expect(mapChecksState([pass, mapCiCheck({ taskName: "odd", state: "SOMETHING_NEW" })])).toBe(
      "pending",
    );
    expect(mapChecksState([pass])).toBe("passing");
    expect(mapChecksState([pass, mapCiCheck({ taskName: "skip", state: "SKIPPED" })])).toBe(
      "passing",
    );
    expect(
      ciChecksOf({
        check_list: [{ taskName: "build", state: "PASS" }],
        commit_statuses: [{ context: "lint", state: "success" }],
      }),
    ).toHaveLength(2);
  });

  it("maps merge methods, preferring ff-only when the repository requires it", () => {
    expect(mapMergeType("merge")).toBe("no-fast-forward");
    expect(mapMergeType("squash")).toBe("squash");
    expect(mapMergeType("rebase")).toBe("rebase");
    expect(mapMergeType("merge", true)).toBe("ff-only");
    expect(mapMergeType("fast-forward")).toBe("ff-only");
  });

  it("maps review verdicts onto Codeup opinion statuses", () => {
    expect(mapReviewVerdict("approve")).toBe("PASS");
    expect(mapReviewVerdict("request-changes")).toBe("NOT_PASS");
    expect(mapReviewVerdict("comment")).toBeNull();
  });

  it("picks the newest MERGE_SOURCE patch set and joins compare diffs", () => {
    const patchSets = [
      { patchSetBizId: "old", relatedMergeItemType: "MERGE_SOURCE", versionNo: 1 },
      { patchSetBizId: "new", relatedMergeItemType: "MERGE_SOURCE", versionNo: 3 },
      { patchSetBizId: "target", relatedMergeItemType: "MERGE_TARGET", versionNo: 9 },
    ];
    expect(latestSourcePatchSet(patchSets)?.patchSetBizId).toBe("new");
    expect(latestTargetPatchSet(patchSets)?.patchSetBizId).toBe("target");
    expect(
      comparePatch({
        diffs: [
          { diff: "diff --git a/a.ts b/a.ts\n" },
          { oldPath: "b.ts", newPath: "b.ts", diff: "" },
        ],
      }),
    ).toContain("diff --git a/a.ts b/a.ts");
    expect(
      compareDiffStat({
        diffs: [
          {
            diff: "diff --git a/a.ts b/a.ts\n--- a/a.ts\n+++ b/a.ts\n@@ -1 +1,2 @@\n-old\n+new\n+more\n",
          },
          { oldPath: "b.ts", newPath: "b.ts", deletedFile: true, diff: "" },
        ],
      }),
    ).toEqual({ additions: 2, deletions: 1, changedFiles: 2 });
  });

  it("reads viewer login, write access, and list page numbers", () => {
    expect(platformUserLogin({ name: "qinyu" })).toBe("qinyu");
    expect(platformUserLogin({ username: "alice", name: "Alice" })).toBe("alice");
    expect(repositoryAllowsWrite("40")).toBe(true);
    expect(repositoryAllowsWrite(20)).toBe(false);
    expect(repositoryNumericId({ id: 6655974 })).toBe("6655974");
    expect(listPageNumber(undefined)).toBe(1);
    expect(listPageNumber("3")).toBe(3);
    expect(changeRequestHeadSha({ sourceCommitId: "abc" })).toBe("abc");
    expect(changeRequestHeadSha({ mergedRevision: "merged", sourceCommitId: "abc" })).toBe(
      "merged",
    );
  });

  it("groups inline comments into review threads", () => {
    const threads = mapReviewThreads([
      {
        commentBizId: "root",
        comment_type: "INLINE_COMMENT",
        content: "root",
        file_path: "a.ts",
        line_number: 2,
        resolved: false,
      },
      {
        commentBizId: "reply",
        comment_type: "INLINE_COMMENT",
        content: "reply",
        parent_comment_biz_id: "root",
      },
      {
        commentBizId: "global",
        comment_type: "GLOBAL_COMMENT",
        content: "overall",
      },
    ]);
    expect(threads).toHaveLength(1);
    expect(threads[0]?.comments).toHaveLength(2);
    expect(threads[0]?.path).toBe("a.ts");
  });
});
