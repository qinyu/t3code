import { assert, makeMethods } from "@effect/vitest";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as HttpClient from "effect/http/HttpClient";
import type * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as TestSourceControlHost from "@t3tools/source-control-testing/TestSourceControlHost";
import { afterEach, describe, it as vitestIt } from "vite-plus/test";

import { clearRegisteredCodeupHosts } from "../shared/codeupHosts.ts";

import * as CodeupApi from "./CodeupApi.ts";
import * as CodeupCredentials from "./CodeupCredentials.ts";
import * as CodeupPullRequestProvider from "./CodeupPullRequestProvider.ts";
import * as CodeupSourceControlProvider from "./CodeupSourceControlProvider.ts";

const it = makeMethods(vitestIt);

afterEach(() => {
  clearRegisteredCodeupHosts();
});

const encodeJson = Schema.encodeSync(Schema.fromJsonString(Schema.Unknown));
const decodeJson = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Unknown));

interface SentRequest {
  readonly method: string;
  readonly path: string;
  readonly query: URLSearchParams;
  readonly host: string;
  readonly body: unknown;
  readonly token: string | undefined;
}

type FakeRoute = unknown | ((request: SentRequest) => unknown);

function fakeCodeup(
  routes: Record<string, FakeRoute>,
  options: {
    readonly status?: number;
    readonly env?: NodeJS.ProcessEnv;
    readonly organizationId?: string | null;
  } = {},
) {
  const sent: Array<SentRequest> = [];
  const organizationId =
    options.organizationId === undefined ? "org-central" : options.organizationId;
  const client = HttpClient.make(
    (request: HttpClientRequest.HttpClientRequest, _url, _signal, fiber) => {
      const url = new URL(request.url);
      const entry: SentRequest = {
        method: request.method,
        path: url.pathname,
        query: url.searchParams,
        host: url.host,
        body:
          request.body._tag === "Uint8Array"
            ? decodeJson(new TextDecoder().decode(request.body.body))
            : undefined,
        token: request.headers["x-yunxiao-token"],
      };
      sent.push(entry);
      void Context.getOrUndefined(fiber.context, FetchHttpClient.RequestInit);
      const route = routes[`${entry.method} ${entry.path}`];
      if (route === undefined) {
        return Effect.succeed(
          HttpClientResponse.fromWeb(
            request,
            new Response(encodeJson({ errorMessage: "not found" }), { status: 404 }),
          ),
        );
      }
      const resolved =
        typeof route === "function" ? (route as (request: SentRequest) => unknown)(entry) : route;
      const envelope =
        resolved !== null &&
        typeof resolved === "object" &&
        !Array.isArray(resolved) &&
        "body" in resolved &&
        ("headers" in resolved || "status" in resolved)
          ? (resolved as {
              readonly body: unknown;
              readonly headers?: Record<string, string>;
              readonly status?: number;
            })
          : null;
      const response = new Response(encodeJson(envelope?.body ?? resolved), {
        status: envelope?.status ?? options.status ?? 200,
        ...(envelope?.headers === undefined ? {} : { headers: envelope.headers }),
      });
      return Effect.succeed(HttpClientResponse.fromWeb(request, response));
    },
  );
  const layer = CodeupApi.layer.pipe(
    Layer.provideMerge(CodeupCredentials.layer),
    Layer.provide(TestSourceControlHost.layer()),
    Layer.provide(
      Layer.succeed(
        HostProcess.Environment,
        options.env ?? {
          ALIBABA_CLOUD_YUNXIAO_ACCESS_TOKEN: "pt-env",
          ...(organizationId ? { ALIBABA_CLOUD_YUNXIAO_ORGANIZATION_ID: organizationId } : {}),
        },
      ),
    ),
    Layer.provide(Layer.succeed(HostProcess.WorkingDirectory, "/server")),
    Layer.provide(Layer.succeed(HttpClient.HttpClient, client)),
  );
  return { layer, sent };
}

const target = {
  cwd: "/repo",
  host: "codeup.aliyun.com",
  repository: "group/repo",
  number: 7,
};

const central = (suffix: string) => `/oapi/v1/codeup/organizations/org-central${suffix}`;
const repoPath = "/repositories/group%2Frepo";
const changePath = `${repoPath}/changeRequests/7`;

const repository = {
  id: 6655974,
  accessLevel: "40",
  pathWithNamespace: "group/repo",
  defaultBranch: "master",
};

const detail = {
  localId: 7,
  title: "Change",
  status: "UNDER_REVIEW",
  sourceBranch: "feature",
  targetBranch: "master",
  description: "Body",
  webUrl: "https://codeup.aliyun.com/group/repo/change/7",
  createTime: "2026-09-12T12:00:00Z",
  updateTime: "2026-09-12T12:30:00Z",
  conflictCheckStatus: "NO_CONFLICT",
  allRequirementsPass: true,
  sourceCommitId: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  author: { userId: "u1", username: "alice", name: "Alice" },
  reviewers: [{ userId: "u2", username: "bob", name: "Bob", reviewOpinionStatus: "PASS" }],
  totalCommentCount: 1,
};

const patchSets = [
  {
    patchSetBizId: "patch-source",
    relatedMergeItemType: "MERGE_SOURCE",
    commitId: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    versionNo: 2,
  },
  {
    patchSetBizId: "patch-target",
    relatedMergeItemType: "MERGE_TARGET",
    commitId: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    versionNo: 1,
  },
];

describe("CodeupPullRequestProvider", () => {
  it.effect("loads merge request detail, checks, and activity over central OpenAPI paths", () => {
    const server = fakeCodeup({
      [`GET ${central(repoPath)}`]: repository,
      [`GET ${central(changePath)}`]: detail,
      [`GET ${central(changePath)}/diffs/patches`]: patchSets,
      [`GET ${central(changePath)}/ciCheckList`]: {
        check_list: [{ taskName: "CI", state: "PASS", buildUrl: "https://flow/1", required: true }],
        commit_statuses: [{ context: "lint", state: "success" }],
      },
      [`POST ${central(changePath)}/comments/list`]: [
        {
          commentBizId: "c1",
          comment_type: "GLOBAL_COMMENT",
          content: "Looks good",
          author: { username: "alice", name: "Alice" },
          createTime: "2026-09-12T12:10:00Z",
        },
        {
          commentBizId: "t1",
          comment_type: "INLINE_COMMENT",
          content: "Nit",
          file_path: "src/a.ts",
          line_number: 4,
          author: { username: "bob", name: "Bob" },
          createTime: "2026-09-12T12:15:00Z",
          resolved: false,
        },
      ],
      [`GET ${central(repoPath)}/compares`]: {
        diffs: [
          {
            diff: "diff --git a/src/a.ts b/src/a.ts\n--- a/src/a.ts\n+++ b/src/a.ts\n@@ -1 +1,2 @@\n-old\n+new\n+more\n",
            newPath: "src/a.ts",
            oldPath: "src/a.ts",
          },
        ],
        commits: [
          {
            id: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
            title: "Add feature",
            committedDate: "2026-09-12T11:00:00Z",
          },
        ],
      },
    });
    return Effect.gen(function* () {
      const provider = yield* CodeupPullRequestProvider.make;
      const change = yield* provider.getChangeRequest(target);
      assert.strictEqual(change.number, 7);
      assert.strictEqual(change.reviewDecision, "approved");
      assert.strictEqual(change.checks.length, 2);
      assert.strictEqual(change.checksState, "passing");
      assert.strictEqual(change.additions, 2);
      assert.strictEqual(change.deletions, 1);
      assert.strictEqual(change.changedFiles, 1);
      assert.strictEqual(change.headSha, "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
      assert.isTrue(change.viewerPermissions.actions.includes("merge"));
      const activity = yield* provider.getChangeRequestActivity(target);
      assert.strictEqual(activity.comments.length, 2);
      assert.strictEqual(activity.reviewThreads.length, 1);
      assert.strictEqual(activity.commits[0]?.oid, "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
      const revisions = yield* provider.getFileRevisions!({
        ...target,
        paths: ["src/a.ts", "missing.ts"],
      });
      assert.strictEqual(revisions.revisions.get("src/a.ts"), change.headSha);
      assert.strictEqual(revisions.revisions.get("missing.ts"), "");
      const compare = server.sent.find((request) => request.path.endsWith("/compares"));
      assert.strictEqual(compare?.query.get("from"), "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb");
      assert.strictEqual(compare?.query.get("to"), "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
      assert.strictEqual(compare?.query.get("sourceType"), "commit");
      assert.strictEqual(compare?.query.get("targetType"), "commit");
      assert.strictEqual(
        server.sent
          .find((request) => request.path.endsWith("/ciCheckList"))
          ?.query.get("patchSetBizId"),
        "patch-source",
      );
      assert.strictEqual(
        server.sent.find((request) => request.path.endsWith("/checkRuns"))?.query.get("ref"),
        "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      );
      assert.isTrue(change.mergeCapabilities.merge);
      assert.strictEqual(server.sent[0]?.token, "pt-env");
    }).pipe(Effect.provide(server.layer));
  });

  it.effect("lists by numeric project id and continues across pages", () => {
    const server = fakeCodeup({
      [`GET ${central(repoPath)}`]: repository,
      "GET /oapi/v1/platform/user": { name: "qinyu" },
      [`GET ${central("/changeRequests")}`]: (request: SentRequest) => {
        const page = request.query.get("page") ?? "1";
        if (page === "1") {
          return {
            body: [
              {
                localId: 7,
                title: "Listed",
                state: "UNDER_REVIEW",
                sourceBranch: null,
                sourceRef: "refs/heads/feature",
                targetBranch: "master",
                projectId: 6655974,
                supportMergeFFOnly: true,
                webUrl: "https://codeup.aliyun.com/group/repo/change/7",
                updateTime: "2026-09-12T12:30:00Z",
              },
            ],
            headers: { "x-page": "1", "x-next-page": "2" },
          };
        }
        return {
          body: [
            {
              localId: 8,
              title: "Page two",
              state: "UNDER_REVIEW",
              sourceBranch: "other",
              targetBranch: "master",
              projectId: 6655974,
              webUrl: "https://codeup.aliyun.com/group/repo/change/8",
              updateTime: "2026-09-11T12:30:00Z",
            },
          ],
          headers: { "x-page": "2", "x-next-page": "0" },
        };
      },
      [`GET ${central(changePath)}/diffs/patches`]: patchSets,
      [`GET ${central(repoPath)}/compares`]: {
        diffs: [
          {
            diff: "diff --git a/a.ts b/a.ts\n--- a/a.ts\n+++ b/a.ts\n@@ -0,0 +1 @@\n+hi\n",
            newPath: "a.ts",
          },
        ],
      },
    });
    return Effect.gen(function* () {
      const provider = yield* CodeupPullRequestProvider.make;
      const listed = yield* provider.listChangeRequests({
        cwd: "/repo",
        host: "codeup.aliyun.com",
        repository: "group/repo",
        state: "open",
        involvement: "all",
        viewer: "alice",
        limit: 1,
      });
      assert.strictEqual(listed.items[0]?.state, "open");
      assert.strictEqual(listed.items[0]?.headBranch, "feature");
      assert.strictEqual(listed.items[0]?.baseBranch, "master");
      assert.isTrue(listed.continues);
      assert.strictEqual(listed.resumeAfter, "2");
      const listRequest = server.sent.find((request) => request.path.endsWith("/changeRequests"));
      assert.strictEqual(listRequest?.query.get("projectIds"), "6655974");
      assert.strictEqual(listRequest?.query.get("page"), "1");
      assert.strictEqual(listRequest?.query.get("perPage"), "1");

      const pageTwo = yield* provider.listChangeRequests({
        cwd: "/repo",
        host: "codeup.aliyun.com",
        repository: "group/repo",
        state: "open",
        involvement: "all",
        viewer: "alice",
        limit: 1,
        cursor: {
          updatedBefore: "2026-09-12T12:30:00Z",
          delivered: 1,
          resumeAfter: "2",
        },
      });
      assert.strictEqual(pageTwo.items[0]?.number, 8);
      assert.isFalse(pageTwo.continues);

      const viewer = yield* provider.getViewer({ cwd: "/repo", host: "codeup.aliyun.com" });
      assert.strictEqual(viewer, "qinyu");

      const permissions = yield* provider.getViewerPermissions(target);
      assert.isTrue(permissions.actions.includes("merge"));

      assert.isDefined(provider.listChangeRequestStats);
      const stats = yield* provider.listChangeRequestStats!({
        cwd: "/repo",
        host: "codeup.aliyun.com",
        changeRequests: [{ repository: "group/repo", number: 7 }],
      });
      assert.deepStrictEqual(stats, [
        { repository: "group/repo", number: 7, additions: 1, deletions: 0 },
      ]);
    }).pipe(Effect.provide(server.layer));
  });

  it.effect("hides merge when repository access is read-only", () => {
    const server = fakeCodeup({
      [`GET ${central(repoPath)}`]: {
        ...repository,
        accessLevel: "20",
      },
    });
    return Effect.gen(function* () {
      const provider = yield* CodeupPullRequestProvider.make;
      const permissions = yield* provider.getViewerPermissions(target);
      assert.isFalse(permissions.actions.includes("merge"));
      assert.isTrue(permissions.comment);
    }).pipe(Effect.provide(server.layer));
  });

  it.effect("maps 401 and 404 OpenAPI failures onto provider reasons", () => {
    const unauthorized = fakeCodeup(
      {
        [`GET ${central(repoPath)}`]: {
          errorCode: "InvalidToken",
          errorMessage: "Invalid token.",
        },
        [`GET ${central(changePath)}`]: {
          errorCode: "InvalidToken",
          errorMessage: "Invalid token.",
        },
      },
      { status: 401 },
    );
    const missing = fakeCodeup(
      {},
      {
        status: 404,
        env: {
          ALIBABA_CLOUD_YUNXIAO_ACCESS_TOKEN: "pt-env",
          ALIBABA_CLOUD_YUNXIAO_ORGANIZATION_ID: "org-central",
        },
      },
    );
    return Effect.gen(function* () {
      const unauthorizedProvider = yield* CodeupPullRequestProvider.make.pipe(
        Effect.provide(unauthorized.layer),
      );
      const unauthorizedError = yield* unauthorizedProvider
        .getChangeRequest(target)
        .pipe(Effect.flip);
      assert.strictEqual(unauthorizedError.reason, "unauthenticated");
      assert.match(unauthorizedError.detail, /Invalid token/i);

      const missingProvider = yield* CodeupPullRequestProvider.make.pipe(
        Effect.provide(missing.layer),
      );
      const missingError = yield* missingProvider.getChangeRequest(target).pipe(Effect.flip);
      assert.strictEqual(missingError.reason, "not-found");
    });
  });

  it.effect("returns mergedAt on the merge action summary", () => {
    let reads = 0;
    const server = fakeCodeup({
      [`GET ${central(changePath)}`]: () => {
        reads += 1;
        return reads === 1
          ? detail
          : {
              ...detail,
              status: "MERGED",
              mergeTime: "2026-09-12T13:00:00Z",
              updateTime: "2026-09-12T13:00:00Z",
            };
      },
      [`GET ${central(repoPath)}/protectedBranches`]: [],
      [`POST ${central(changePath)}/merge`]: { result: true },
    });
    return Effect.gen(function* () {
      const provider = yield* CodeupPullRequestProvider.make;
      const summary = yield* provider.runAction({
        ...target,
        action: "merge",
        mergeMethod: "merge",
      });
      assert.strictEqual(summary?.state, "merged");
      assert.strictEqual(summary?.mergedAt, "2026-09-12T13:00:00Z");
      assert.strictEqual(summary?.closedAt, null);
    }).pipe(Effect.provide(server.layer));
  });

  it.effect("infers a central organization id from a 24-hex repository prefix", () => {
    const inferred = {
      cwd: "/repo",
      host: "codeup.aliyun.com",
      repository: "000000000000000000000001/group/repo",
      number: 7,
    };
    const inferredRepo = "/repositories/000000000000000000000001%2Fgroup%2Frepo";
    const inferredChange = `${inferredRepo}/changeRequests/7`;
    const inferredPath = (suffix: string) =>
      `/oapi/v1/codeup/organizations/000000000000000000000001${suffix}`;
    const configuredPath = (suffix: string) =>
      `/oapi/v1/codeup/organizations/aaaaaaaaaaaaaaaaaaaaaaaa${suffix}`;
    const inferredServer = fakeCodeup(
      {
        [`GET ${inferredPath(inferredRepo)}`]: {
          ...repository,
          pathWithNamespace: inferred.repository,
        },
        [`GET ${inferredPath(inferredChange)}`]: detail,
        [`GET ${inferredPath(inferredChange)}/diffs/patches`]: patchSets,
        [`GET ${inferredPath(inferredChange)}/ciCheckList`]: { checkList: [] },
        [`GET ${inferredPath(inferredRepo)}/compares`]: { diffs: [] },
        [`GET ${inferredPath(inferredRepo)}/checkRuns`]: [],
      },
      { organizationId: null, env: { ALIBABA_CLOUD_YUNXIAO_ACCESS_TOKEN: "pt-central" } },
    );
    const configuredServer = fakeCodeup(
      {
        [`GET ${configuredPath(inferredRepo)}`]: {
          ...repository,
          pathWithNamespace: inferred.repository,
        },
        [`GET ${configuredPath(inferredChange)}`]: detail,
        [`GET ${configuredPath(inferredChange)}/diffs/patches`]: patchSets,
        [`GET ${configuredPath(inferredChange)}/ciCheckList`]: { checkList: [] },
        [`GET ${configuredPath(inferredRepo)}/compares`]: { diffs: [] },
        [`GET ${configuredPath(inferredRepo)}/checkRuns`]: [],
      },
      {
        organizationId: "aaaaaaaaaaaaaaaaaaaaaaaa",
        env: {
          ALIBABA_CLOUD_YUNXIAO_ACCESS_TOKEN: "pt-central",
          ALIBABA_CLOUD_YUNXIAO_ORGANIZATION_ID: "aaaaaaaaaaaaaaaaaaaaaaaa",
        },
      },
    );
    return Effect.gen(function* () {
      const inferredProvider = yield* CodeupPullRequestProvider.make.pipe(
        Effect.provide(inferredServer.layer),
      );
      const change = yield* inferredProvider.getChangeRequest(inferred);
      assert.strictEqual(change.title, "Change");
      assert.isTrue(
        inferredServer.sent.every((request) =>
          request.path.includes("/organizations/000000000000000000000001/"),
        ),
      );

      const configuredProvider = yield* CodeupPullRequestProvider.make.pipe(
        Effect.provide(configuredServer.layer),
      );
      yield* configuredProvider.getChangeRequest(inferred);
      assert.isTrue(
        configuredServer.sent.every((request) =>
          request.path.includes("/organizations/aaaaaaaaaaaaaaaaaaaaaaaa/"),
        ),
      );
    });
  });

  it.effect("uses Region paths without an organization id", () => {
    const server = fakeCodeup(
      {
        "GET /oapi/v1/codeup/repositories/group%2Frepo": repository,
        "GET /oapi/v1/codeup/repositories/group%2Frepo/changeRequests/7": detail,
        "GET /oapi/v1/codeup/repositories/group%2Frepo/changeRequests/7/diffs/patches": patchSets,
        "GET /oapi/v1/codeup/repositories/group%2Frepo/changeRequests/7/ciCheckList": {
          checkList: [],
        },
        "GET /oapi/v1/codeup/repositories/group%2Frepo/compares": { diffs: [] },
      },
      { organizationId: null, env: { ALIBABA_CLOUD_YUNXIAO_ACCESS_TOKEN: "pt-region" } },
    );
    return Effect.gen(function* () {
      const provider = yield* CodeupPullRequestProvider.make;
      const change = yield* provider.getChangeRequest(target);
      assert.strictEqual(change.title, "Change");
      assert.isTrue(server.sent.every((request) => !request.path.includes("/organizations/")));
    }).pipe(Effect.provide(server.layer));
  });

  it.effect("probes auth through the platform user endpoint", () => {
    const authenticated = fakeCodeup({
      "GET /oapi/v1/platform/user": { username: "alice", name: "Alice" },
    });
    const rejected = fakeCodeup(
      {
        "GET /oapi/v1/platform/user": {
          errorCode: "InvalidToken",
          errorMessage: "Invalid token.",
        },
      },
      { status: 401 },
    );
    return Effect.gen(function* () {
      const ok = yield* CodeupSourceControlProvider.makeDiscovery.pipe(
        Effect.provide(authenticated.layer),
      );
      const auth = yield* ok.probeAuth;
      assert.strictEqual(auth.status, "authenticated");
      assert.strictEqual(auth.account._tag === "Some" ? auth.account.value : null, "alice");

      const bad = yield* CodeupSourceControlProvider.makeDiscovery.pipe(
        Effect.provide(rejected.layer),
      );
      const unauth = yield* bad.probeAuth;
      assert.strictEqual(unauth.status, "unauthenticated");
    });
  });

  it.effect("merges with no-fast-forward and reviews with PASS", () => {
    const server = fakeCodeup({
      [`GET ${central(changePath)}`]: detail,
      [`GET ${central(repoPath)}/protectedBranches`]: [],
      [`POST ${central(changePath)}/merge`]: { result: true },
      [`GET ${central(changePath)}/diffs/patches`]: patchSets,
      [`POST ${central(changePath)}/comments`]: { result: true },
      [`POST ${central(changePath)}/review`]: { result: true },
    });
    return Effect.gen(function* () {
      const provider = yield* CodeupPullRequestProvider.make;
      yield* provider.runAction({ ...target, action: "merge", mergeMethod: "rebase" });
      yield* provider.submitReview({
        ...target,
        verdict: "approve",
        body: "LGTM",
        comments: [
          {
            path: "src/a.ts",
            body: "nit",
            position: { kind: "added", newLine: 4 },
          },
        ],
      });
      const merge = server.sent.find((request) => request.path.endsWith("/merge"));
      assert.deepStrictEqual(merge?.body, {
        mergeType: "no-fast-forward",
        mergeMessage: "Merge !7 (feature -> master) via T3 Code\nReviewed-by: Bob",
        removeSourceBranch: true,
      });
      assert.notInclude(JSON.stringify(merge?.body), "rebase");
      assert.notInclude(JSON.stringify(merge?.body), "ff-only");
      const review = server.sent.find((request) => request.path.endsWith("/review"));
      assert.deepStrictEqual(review?.body, {
        reviewOpinion: "PASS",
        reviewComment: "LGTM",
      });
      const inline = server.sent.find((request) => {
        if (request.method !== "POST" || !request.path.endsWith("/comments")) return false;
        if (request.body === null || typeof request.body !== "object") return false;
        return (request.body as { comment_type?: string }).comment_type === "INLINE_COMMENT";
      });
      assert.isDefined(inline);
      assert.strictEqual(
        (inline.body as { patchset_biz_id?: string }).patchset_biz_id,
        "patch-source",
      );
    }).pipe(Effect.provide(server.layer));
  });

  it.effect("merges check runs with ciCheckList and keeps ci names on duplicates", () => {
    const server = fakeCodeup({
      [`GET ${central(repoPath)}`]: repository,
      [`GET ${central(changePath)}`]: detail,
      [`GET ${central(changePath)}/diffs/patches`]: patchSets,
      [`GET ${central(changePath)}/ciCheckList`]: {
        checkList: [{ taskName: "CI", state: "PASS", buildUrl: "https://flow/1" }],
        check_runs: [
          {
            name: "embedded",
            status: "completed",
            conclusion: "success",
            details_url: "https://flow/embedded",
          },
        ],
      },
      [`GET ${central(repoPath)}/checkRuns`]: {
        result: [
          {
            name: "CI",
            status: "completed",
            conclusion: "failure",
            detailsUrl: "https://flow/dup",
          },
          {
            name: "scan",
            status: "in_progress",
            detailsUrl: "https://flow/scan",
            output: { title: "scanning" },
          },
        ],
      },
      [`GET ${central(repoPath)}/compares`]: { diffs: [] },
    });
    return Effect.gen(function* () {
      const provider = yield* CodeupPullRequestProvider.make;
      const change = yield* provider.getChangeRequest(target);
      assert.deepStrictEqual(
        change.checks.map((check) => [check.name, check.status, check.url]),
        [
          ["CI", "success", "https://flow/1"],
          ["embedded", "success", "https://flow/embedded"],
          ["scan", "pending", "https://flow/scan"],
        ],
      );
      assert.strictEqual(change.checksState, "pending");
      assert.isFalse(change.mergeCapabilities.merge);
    }).pipe(Effect.provide(server.layer));
  });

  it.effect("keeps checks when one check endpoint is missing", () => {
    const missingRuns = fakeCodeup({
      [`GET ${central(repoPath)}`]: repository,
      [`GET ${central(changePath)}`]: detail,
      [`GET ${central(changePath)}/diffs/patches`]: patchSets,
      [`GET ${central(changePath)}/ciCheckList`]: {
        checkList: [{ taskName: "CI", state: "PASS" }],
      },
      [`GET ${central(repoPath)}/compares`]: { diffs: [] },
    });
    const missingList = fakeCodeup({
      [`GET ${central(repoPath)}`]: repository,
      [`GET ${central(changePath)}`]: detail,
      [`GET ${central(changePath)}/diffs/patches`]: patchSets,
      [`GET ${central(repoPath)}/checkRuns`]: [
        { name: "scan", status: "completed", conclusion: "success" },
      ],
      [`GET ${central(repoPath)}/compares`]: { diffs: [] },
    });
    return Effect.gen(function* () {
      const fromList = yield* CodeupPullRequestProvider.make.pipe(
        Effect.provide(missingRuns.layer),
        Effect.flatMap((provider) => provider.getChangeRequest(target)),
      );
      assert.deepStrictEqual(
        fromList.checks.map((check) => check.name),
        ["CI"],
      );
      const fromRuns = yield* CodeupPullRequestProvider.make.pipe(
        Effect.provide(missingList.layer),
        Effect.flatMap((provider) => provider.getChangeRequest(target)),
      );
      assert.deepStrictEqual(
        fromRuns.checks.map((check) => check.name),
        ["scan"],
      );
    });
  });

  it.effect("deletes an unprotected source branch and keeps a protected one", () => {
    const unprotected = fakeCodeup({
      [`GET ${central(changePath)}`]: detail,
      [`GET ${central(repoPath)}/protectedBranches`]: [],
      [`POST ${central(changePath)}/merge`]: { result: true },
    });
    const protectedBranch = fakeCodeup({
      [`GET ${central(changePath)}`]: detail,
      [`GET ${central(repoPath)}/protectedBranches`]: { result: [{ branch: "feature" }] },
      [`POST ${central(changePath)}/merge`]: { result: true },
    });
    const lookupFailed = fakeCodeup({
      [`GET ${central(changePath)}`]: detail,
      [`GET ${central(repoPath)}/protectedBranches`]: {
        body: { errorMessage: "nope" },
        status: 500,
      },
      [`POST ${central(changePath)}/merge`]: { result: true },
    });
    const gerrit = fakeCodeup({
      [`GET ${central(changePath)}`]: { ...detail, sourceBranch: "refs/changes/7/head" },
      [`POST ${central(changePath)}/merge`]: { result: true },
    });
    return Effect.gen(function* () {
      const mergeBody = (server: ReturnType<typeof fakeCodeup>) =>
        server.sent.find((request) => request.path.endsWith("/merge"))?.body;
      yield* CodeupPullRequestProvider.make.pipe(
        Effect.provide(unprotected.layer),
        Effect.flatMap((provider) =>
          provider.runAction({ ...target, action: "merge", mergeMethod: "merge" }),
        ),
      );
      assert.strictEqual(
        (mergeBody(unprotected) as { removeSourceBranch?: boolean }).removeSourceBranch,
        true,
      );
      yield* CodeupPullRequestProvider.make.pipe(
        Effect.provide(protectedBranch.layer),
        Effect.flatMap((provider) =>
          provider.runAction({ ...target, action: "merge", mergeMethod: "merge" }),
        ),
      );
      assert.strictEqual(
        (mergeBody(protectedBranch) as { removeSourceBranch?: boolean }).removeSourceBranch,
        false,
      );
      yield* CodeupPullRequestProvider.make.pipe(
        Effect.provide(lookupFailed.layer),
        Effect.flatMap((provider) =>
          provider.runAction({ ...target, action: "merge", mergeMethod: "merge" }),
        ),
      );
      assert.strictEqual(
        (mergeBody(lookupFailed) as { removeSourceBranch?: boolean }).removeSourceBranch,
        false,
      );
      yield* CodeupPullRequestProvider.make.pipe(
        Effect.provide(gerrit.layer),
        Effect.flatMap((provider) =>
          provider.runAction({ ...target, action: "merge", mergeMethod: "merge" }),
        ),
      );
      assert.strictEqual(
        (mergeBody(gerrit) as { removeSourceBranch?: boolean }).removeSourceBranch,
        false,
      );
      assert.isUndefined(
        gerrit.sent.find((request) => request.path.endsWith("/protectedBranches")),
      );
    });
  });

  it.effect("blocks merge while review or requirements are outstanding", () => {
    const reviewRequired = fakeCodeup({
      [`GET ${central(repoPath)}`]: repository,
      [`GET ${central(changePath)}`]: {
        ...detail,
        reviewers: [{ username: "bob", name: "Bob", reviewOpinionStatus: "PENDING" }],
      },
      [`GET ${central(changePath)}/diffs/patches`]: patchSets,
      [`GET ${central(changePath)}/ciCheckList`]: { checkList: [] },
      [`GET ${central(repoPath)}/compares`]: { diffs: [] },
    });
    const requirements = fakeCodeup({
      [`GET ${central(repoPath)}`]: repository,
      [`GET ${central(changePath)}`]: {
        ...detail,
        allRequirementsPass: false,
        checkList: {
          requirementRuleItems: [{ itemType: "REVIEWER_APPROVED_CHECK", pass: false }],
        },
        reviewers: [],
      },
      [`GET ${central(changePath)}/diffs/patches`]: patchSets,
      [`GET ${central(changePath)}/ciCheckList`]: { checkList: [] },
      [`GET ${central(repoPath)}/compares`]: { diffs: [] },
    });
    return Effect.gen(function* () {
      const pending = yield* CodeupPullRequestProvider.make.pipe(
        Effect.provide(reviewRequired.layer),
        Effect.flatMap((provider) => provider.getChangeRequest(target)),
      );
      assert.strictEqual(pending.reviewDecision, "review-required");
      assert.isFalse(pending.mergeCapabilities.merge);
      const blocked = yield* CodeupPullRequestProvider.make.pipe(
        Effect.provide(requirements.layer),
        Effect.flatMap((provider) => provider.getChangeRequest(target)),
      );
      assert.strictEqual(blocked.reviewDecision, "review-required");
      assert.strictEqual(blocked.mergeability, "unknown");
      assert.isFalse(blocked.mergeCapabilities.merge);
    });
  });
});
