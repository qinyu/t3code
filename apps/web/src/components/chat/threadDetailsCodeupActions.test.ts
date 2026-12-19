import { describe, expect, it } from "vite-plus/test";

import {
  codeupCanApprove,
  codeupMergeBlockReason,
  codeupReportUrl,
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
  it("recognizes Codeup and the first public check report", () => {
    expect(isCodeupPullRequest("codeup")).toBe(true);
    expect(isCodeupPullRequest("github")).toBe(false);
    expect(
      codeupReportUrl([{ url: "javascript:alert(1)" }, { url: "https://flow.example/report" }]),
    ).toBe("https://flow.example/report");
    expect(codeupReportUrl([{ url: null }])).toBeNull();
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
});
