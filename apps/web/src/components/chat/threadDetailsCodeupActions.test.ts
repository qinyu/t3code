import { describe, expect, it } from "vite-plus/test";

import {
  codeupApproveControl,
  codeupCanApprove,
  codeupMergeBlockReason,
  codeupNeedsLiveRefresh,
  isCodeupPullRequest,
} from "./threadDetailsCodeupActions";

const open = {
  state: "open" as const,
  isDraft: false,
  mergeability: "mergeable" as const,
  reviewDecision: "approved" as const,
  mergeCapabilities: { merge: true, squash: true, rebase: true, "fast-forward": true },
  checks: [{ name: "CI", status: "success" as const, description: null, url: null }],
  capabilities: {
    review: { verdicts: ["comment", "approve", "request-changes"] as const },
  },
  viewerPermissions: { verdicts: ["comment", "approve", "request-changes"] as const },
};

describe("threadDetailsCodeupActions", () => {
  it("recognizes Codeup", () => {
    expect(isCodeupPullRequest("codeup")).toBe(true);
    expect(isCodeupPullRequest("github")).toBe(false);
  });

  it("blocks Codeup merge for conflict, review, and unreadiness", () => {
    expect(codeupMergeBlockReason(open)).toBeNull();
    expect(codeupMergeBlockReason({ ...open, mergeability: "conflicting" })).toBe("conflict");
    expect(codeupMergeBlockReason({ ...open, reviewDecision: "review-required" })).toBe("review");
    expect(codeupMergeBlockReason({ ...open, reviewDecision: "changes-requested" })).toBe("review");
    expect(
      codeupMergeBlockReason({
        ...open,
        checks: [{ ...open.checks[0]!, status: "pending" }],
      }),
    ).toBe("not-ready");
    expect(
      codeupMergeBlockReason({
        ...open,
        mergeCapabilities: { ...open.mergeCapabilities, merge: false },
      }),
    ).toBe("not-ready");
    expect(codeupMergeBlockReason({ ...open, mergeability: "unknown" })).toBe("not-ready");
  });

  it("offers +1 only on an open non-draft request the viewer can approve", () => {
    expect(codeupCanApprove(open)).toBe(true);
    expect(codeupCanApprove({ ...open, isDraft: true })).toBe(false);
    expect(codeupCanApprove({ ...open, state: "merged" })).toBe(false);
    expect(
      codeupCanApprove({
        ...open,
        viewerPermissions: { verdicts: ["comment"] },
      }),
    ).toBe(false);
  });

  it("turns the review gate into one +1 control and refreshes while review or checks are pending", () => {
    const review = { ...open, reviewDecision: "review-required" as const };
    expect(codeupApproveControl(review, false)).toBe("offer");
    expect(codeupApproveControl(review, true)).toBe("done");
    expect(codeupApproveControl(open, false)).toBeNull();
    expect(
      codeupApproveControl({ ...review, viewerPermissions: { verdicts: ["comment"] } }, false),
    ).toBeNull();
    expect(codeupNeedsLiveRefresh(review)).toBe(true);
    expect(
      codeupNeedsLiveRefresh({
        ...open,
        checks: [{ ...open.checks[0]!, status: "pending" }],
      }),
    ).toBe(true);
    expect(codeupNeedsLiveRefresh(open)).toBe(false);
    expect(codeupNeedsLiveRefresh({ ...open, state: "merged" })).toBe(false);
  });
});
