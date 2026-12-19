import {
  type PullRequestCapabilities,
  type PullRequestViewerPermissions,
} from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { parseDiffFileRevisions } from "@t3tools/source-control-core/server/diffFileRevisions";
import {
  PullRequestProviderError,
  type ProviderChangeRequest,
  type ProviderChangeRequestActivity,
  type ProviderChangeRequestDetail,
  type ProviderChangeRequestSummary,
  type ProviderRepositoryRef,
  type PullRequestProviderApi,
  type PullRequestProviderFailure,
} from "@t3tools/source-control-core/server/PullRequestProvider";

import { codeupApiPath, DEFAULT_WEB_HOST, isCodeupHost } from "../shared/codeupHosts.ts";
import { definition } from "../shared/definition.ts";

import * as CodeupApi from "./CodeupApi.ts";
import * as CodeupCredentials from "./CodeupCredentials.ts";
import {
  CodeupChangeRequestDetail,
  CodeupChangeRequestList,
  CodeupCiCheckList,
  CodeupCommentList,
  CodeupCompare,
  CodeupPatchSet,
  CodeupPatchSetList,
  CodeupRepository,
  changeRequestHeadSha,
  changeRequestSourceBranch,
  changeRequestStatus,
  changeRequestUrl,
  ciChecksOf,
  compareDiffStat,
  comparePatch,
  decodeCodeupPlatformUserJson,
  latestSourcePatchSet,
  latestTargetPatchSet,
  listPageNumber,
  listRows,
  mapActor,
  mapChangeRequestState,
  mapChecksState,
  mapCiCheck,
  mapComment,
  mapCommits,
  mapIsDraft,
  mapMergeability,
  mapMergeType,
  mapReviewDecision,
  mapReviewThreads,
  mapReviewVerdict,
  platformUserLogin,
  repositoryAllowsWrite,
  repositoryNumericId,
  sourcePatchBizId,
  supportMergeFastForwardOnly,
} from "./codeupChangeRequestJson.ts";

const CAPABILITIES: PullRequestCapabilities = {
  diff: true,
  comment: true,
  actions: [...definition.changeRequestActions],
  mergeMethods: ["merge", "squash", "rebase", "fast-forward"],
  search: true,
  reactions: false,
  mentions: false,
  referenceSigils: [],
  viewedFiles: "environment",
  review: {
    inlineComment: true,
    reply: true,
    resolve: false,
    verdicts: ["comment", "approve", "request-changes"],
  },
  reviewers: { request: false, listCandidates: false, searchCandidates: false },
  edit: { changeRequest: true, comment: false },
};

const UNAVAILABLE_REQUIREMENT = {
  missing:
    "Codeup needs a Yunxiao personal access token. Save one in Settings → Source control, or set ALIBABA_CLOUD_YUNXIAO_ACCESS_TOKEN.",
  unauthenticated:
    "Codeup rejected the configured credentials. Check the token in Settings → Source control.",
};

function codeupViewerPermissions(canWrite = true): PullRequestViewerPermissions {
  return {
    actions: CAPABILITIES.actions.filter((action) => action !== "merge" || canWrite),
    comment: true,
    resolve: false,
    verdicts: CAPABILITIES.review.verdicts,
    requestReviewers: false,
  };
}

function codeupProviderFailure(error: CodeupApi.CodeupApiError): PullRequestProviderFailure {
  return { reason: error.reason === "missing-tool" ? "failed" : error.reason };
}

type PullRef = ProviderRepositoryRef & { readonly number: number };

function toChangeRequest(
  host: string,
  repository: string,
  row: typeof CodeupChangeRequestDetail.Type,
): ProviderChangeRequest {
  const status = changeRequestStatus(row);
  const createdAt = row.createTime ?? row.createdAt ?? "1970-01-01T00:00:00.000Z";
  return {
    number: row.localId,
    title: row.title,
    url: changeRequestUrl(host, repository, row.localId, row),
    author: mapActor(row.author),
    headBranch: changeRequestSourceBranch(row),
    baseBranch: row.targetBranch,
    state: mapChangeRequestState(status),
    isDraft: mapIsDraft({ status, workInProgress: row.workInProgress }),
    mergeability: mapMergeability({
      status,
      conflictCheckStatus: row.conflictCheckStatus,
      hasConflict: row.hasConflict,
      allRequirementsPass: row.allRequirementsPass,
    }),
    additions: 0,
    deletions: 0,
    createdAt,
    updatedAt: row.updateTime ?? row.updatedAt ?? createdAt,
    reviewRequestLogins: (row.reviewers ?? []).flatMap((reviewer) => {
      const login = reviewer.username?.trim() || reviewer.name?.trim();
      return login ? [login] : [];
    }),
    labels: [],
    reviewDecision: mapReviewDecision(row.reviewers),
  };
}

function toSummary(
  host: string,
  repository: string,
  row: typeof CodeupChangeRequestDetail.Type,
): ProviderChangeRequestSummary {
  const change = toChangeRequest(host, repository, row);
  return {
    number: change.number,
    title: change.title,
    url: change.url,
    author: change.author,
    headBranch: change.headBranch,
    baseBranch: change.baseBranch,
    state: change.state,
    isDraft: change.isDraft,
    updatedAt: change.updatedAt,
    ...(row.mergedRevision ? { headSha: row.mergedRevision } : {}),
    reviewDecision: change.reviewDecision,
    mergeability: change.mergeability,
  };
}

/** @public */
export const make = Effect.gen(function* () {
  const api = yield* CodeupApi.CodeupApi;
  const credentials = yield* CodeupCredentials.CodeupCredentials;

  const fail = (operation: string) => (error: CodeupApi.CodeupApiError) =>
    new PullRequestProviderError({
      provider: definition.kind,
      operation,
      ...codeupProviderFailure(error),
      detail: error.detail,
      cause: error,
    });

  const unsupported = (operation: string, detail: string) =>
    Effect.fail(
      new PullRequestProviderError({
        provider: definition.kind,
        operation,
        reason: "failed",
        detail,
      }),
    );

  const decodeJson = <A, I>(operation: string, raw: string, schema: Schema.Codec<A, I>) =>
    Schema.decodeEffect(Schema.fromJsonString(schema))(raw).pipe(
      Effect.mapError(
        (cause) =>
          new PullRequestProviderError({
            provider: definition.kind,
            operation,
            reason: "failed",
            detail: "Codeup returned an unreadable response.",
            cause,
          }),
      ),
    );

  const readJson = <A, I>(
    operation: string,
    request: Omit<CodeupApi.CodeupApiRequest, "operation">,
    schema: Schema.Codec<A, I>,
  ) =>
    api.request({ ...request, operation }).pipe(
      Effect.mapError(fail(operation)),
      Effect.flatMap((raw) => decodeJson(operation, raw, schema)),
    );

  const readPagedJson = <A, I>(
    operation: string,
    request: Omit<CodeupApi.CodeupApiRequest, "operation">,
    schema: Schema.Codec<A, I>,
  ) =>
    api.requestPaged({ ...request, operation }).pipe(
      Effect.mapError(fail(operation)),
      Effect.flatMap((paged) =>
        decodeJson(operation, paged.body, schema).pipe(
          Effect.map((value) => ({
            value,
            nextPage: paged.nextPage,
            page: paged.page,
          })),
        ),
      ),
    );

  const changeRequestPath = (input: PullRef, suffix = "") =>
    api
      .repositoryPath({
        host: input.host,
        repository: input.repository,
        suffix: `/changeRequests/${input.number}${suffix}`,
      })
      .pipe(Effect.mapError(fail("repositoryPath")));

  const getDetail = (input: PullRef) =>
    changeRequestPath(input).pipe(
      Effect.flatMap((path) =>
        readJson("getChangeRequest", { host: input.host, path }, CodeupChangeRequestDetail),
      ),
    );

  const listComments = (input: PullRef) =>
    changeRequestPath(input, "/comments/list").pipe(
      Effect.flatMap((path) =>
        readJson(
          "listComments",
          { host: input.host, method: "POST", path, body: {} },
          CodeupCommentList,
        ),
      ),
      Effect.map(listRows),
    );

  const listPatchSets = (input: PullRef) =>
    changeRequestPath(input, "/diffs/patches").pipe(
      Effect.flatMap((path) =>
        readJson("listPatchSets", { host: input.host, path }, CodeupPatchSetList),
      ),
      Effect.map(listRows),
    );

  const resolveRepository = (input: { readonly host: string; readonly repository: string }) =>
    api.repositoryPath({ host: input.host, repository: input.repository }).pipe(
      Effect.mapError(fail("resolveRepository")),
      Effect.flatMap((path) =>
        readJson("resolveRepository", { host: input.host, path }, CodeupRepository),
      ),
    );

  const getCompare = (
    input: PullRef,
    detail: typeof CodeupChangeRequestDetail.Type,
    options?: {
      readonly commit?: string | undefined;
      readonly patchSets?: ReadonlyArray<typeof CodeupPatchSet.Type>;
    },
  ) =>
    (options?.patchSets === undefined
      ? listPatchSets(input)
      : Effect.succeed(options.patchSets)
    ).pipe(
      Effect.flatMap((patchSets) => {
        const sourceCommit =
          options?.commit?.trim() ||
          latestSourcePatchSet(patchSets)?.commitId?.trim() ||
          detail.sourceCommitId?.trim() ||
          undefined;
        const targetCommit = latestTargetPatchSet(patchSets)?.commitId?.trim();
        const useCommits = Boolean(sourceCommit && targetCommit);
        return api
          .repositoryPath({
            host: input.host,
            repository: input.repository,
            suffix: "/compares",
          })
          .pipe(
            Effect.mapError(fail("getDiff")),
            Effect.flatMap((path) =>
              readJson(
                "getDiff",
                {
                  host: input.host,
                  path,
                  // Codeup's from/to follow git CLI order, opposite the merge-request UI.
                  // Branch-only compares often return empty diffs; prefer patch-set commits.
                  query: useCommits
                    ? {
                        from: targetCommit,
                        to: sourceCommit,
                        sourceType: "commit",
                        targetType: "commit",
                      }
                    : {
                        from: detail.targetBranch,
                        to: changeRequestSourceBranch(detail),
                        sourceType: "branch",
                        targetType: "branch",
                      },
                },
                CodeupCompare,
              ),
            ),
          );
      }),
    );

  const fileRevisionsFromCompare = (
    compare: typeof CodeupCompare.Type,
    headSha: string | undefined,
    paths: ReadonlyArray<string>,
  ) => {
    const revisions = new Map(parseDiffFileRevisions(comparePatch(compare)));
    const fallback = headSha?.trim() || "";
    for (const file of compare.diffs ?? []) {
      if (file.deletedFile === true) {
        const path = file.oldPath?.trim();
        if (path) revisions.set(path, "");
        continue;
      }
      const path = file.newPath?.trim() || file.oldPath?.trim();
      if (path && !revisions.has(path)) revisions.set(path, fallback);
    }
    for (const path of paths) {
      if (!revisions.has(path)) revisions.set(path, "");
    }
    return { revisions, complete: true as const };
  };

  const listChecks = (input: PullRef) =>
    listPatchSets(input).pipe(
      Effect.flatMap((patchSets) => {
        const bizId = sourcePatchBizId(patchSets);
        if (bizId === null) return Effect.succeed([]);
        return changeRequestPath(input, "/ciCheckList").pipe(
          Effect.flatMap((path) =>
            readJson(
              "getChangeRequestChecks",
              { host: input.host, path, query: { patchSetBizId: bizId } },
              CodeupCiCheckList,
            ),
          ),
          Effect.map((list) => ciChecksOf(list).map(mapCiCheck)),
        );
      }),
    );

  const provider: PullRequestProviderApi = {
    kind: definition.kind,
    capabilities: CAPABILITIES,
    unavailableRequirement: UNAVAILABLE_REQUIREMENT,
    servesHost: (host) => isCodeupHost(host),
    readsPublicHostWithoutCheckout: true,

    getViewer: Effect.fn("CodeupPullRequestProvider.getViewer")(function* (input) {
      const host = input.host ?? DEFAULT_WEB_HOST;
      const raw = yield* api
        .request({ host, operation: "getViewer", path: "/oapi/v1/platform/user" })
        .pipe(Effect.mapError(fail("getViewer")));
      const user = yield* decodeCodeupPlatformUserJson(raw).pipe(
        Effect.mapError(
          (cause) =>
            new PullRequestProviderError({
              provider: definition.kind,
              operation: "getViewer",
              reason: "failed",
              detail: "Codeup returned an unreadable user profile.",
              cause,
            }),
        ),
      );
      const login = platformUserLogin(user);
      if (login === null) {
        return yield* unsupported(
          "getViewer",
          "Codeup did not return a username for the authenticated user.",
        );
      }
      return login;
    }),

    listChangeRequests: Effect.fn("CodeupPullRequestProvider.listChangeRequests")(
      function* (input) {
        const credential = yield* credentials.get(input.host).pipe(
          Effect.mapError(
            (cause) =>
              new PullRequestProviderError({
                provider: definition.kind,
                operation: "listChangeRequests",
                reason: "unauthenticated",
                detail: cause.message,
                cause,
              }),
          ),
        );
        const repository = yield* resolveRepository(input);
        const projectId = repositoryNumericId(repository);
        const page = listPageNumber(input.cursor?.resumeAfter);
        const list = yield* readPagedJson(
          "listChangeRequests",
          {
            host: input.host,
            path: codeupApiPath({
              organizationId: credential.organizationId,
              suffix: "/changeRequests",
            }),
            query: {
              ...(projectId === null ? {} : { projectIds: projectId }),
              state:
                input.state === "open" ? "opened" : input.state === "all" ? undefined : input.state,
              search: input.query,
              page,
              perPage: input.limit,
            },
          },
          CodeupChangeRequestList,
        );
        const rows = listRows(list.value).filter((row) => {
          if (projectId === null || row.projectId === undefined) return true;
          return String(row.projectId) === projectId;
        });
        const headerDriven = list.page !== null || list.nextPage !== null;
        const continues = headerDriven ? list.nextPage !== null : rows.length >= input.limit;
        return {
          items: rows.map((row) => toChangeRequest(input.host, input.repository, row)),
          truncated: continues,
          continues,
          ...(continues ? { resumeAfter: String(list.nextPage ?? page + 1) } : {}),
        };
      },
    ),

    listChangeRequestStats: (input) =>
      Effect.forEach(
        input.changeRequests,
        (changeRequest) => {
          const ref = {
            cwd: input.cwd,
            host: input.host,
            repository: changeRequest.repository,
            number: changeRequest.number,
          };
          return listPatchSets(ref).pipe(
            Effect.flatMap((patchSets) =>
              getCompare(
                ref,
                {
                  localId: changeRequest.number,
                  title: "",
                  targetBranch: "HEAD",
                },
                { patchSets },
              ),
            ),
            Effect.map((compare) => {
              const stats = compareDiffStat(compare);
              return {
                repository: changeRequest.repository,
                number: changeRequest.number,
                additions: stats.additions,
                deletions: stats.deletions,
              };
            }),
            Effect.map((stat) => ({ ok: true as const, stat })),
            Effect.orElseSucceed(() => ({ ok: false as const })),
          );
        },
        { concurrency: 3 },
      ).pipe(Effect.map((rows) => rows.flatMap((row) => (row.ok ? [row.stat] : [])))),

    getChangeRequestChecks: (input) =>
      Effect.all([getDetail(input), listChecks(input)], { concurrency: 2 }).pipe(
        Effect.map(([detail, checks]) => ({
          state: mapChangeRequestState(changeRequestStatus(detail)),
          checks,
        })),
      ),

    getChangeRequest: (input) =>
      Effect.all(
        [getDetail(input), listChecks(input), resolveRepository(input), listPatchSets(input)],
        { concurrency: 4 },
      ).pipe(
        Effect.flatMap(([detail, checks, repository, patchSets]) =>
          getCompare(input, detail, { patchSets }).pipe(
            Effect.map((compare): ProviderChangeRequestDetail => {
              const change = toChangeRequest(input.host, input.repository, detail);
              const ffOnly = supportMergeFastForwardOnly(detail) === true;
              const stats = compareDiffStat(compare);
              const headSha = changeRequestHeadSha(
                detail,
                latestSourcePatchSet(patchSets)?.commitId,
              );
              return {
                ...change,
                ...stats,
                body: detail.description ?? "",
                ...(headSha === undefined ? {} : { headSha }),
                mergedAt: change.state === "merged" ? change.updatedAt : null,
                closedAt: change.state === "closed" ? change.updatedAt : null,
                reviewers: (detail.reviewers ?? []).flatMap((reviewer) => {
                  const actor = mapActor(reviewer);
                  return actor ? [actor] : [];
                }),
                checks,
                checksState: mapChecksState(checks),
                mergeCapabilities: {
                  merge: true,
                  squash: !ffOnly,
                  rebase: !ffOnly,
                  "fast-forward": true,
                },
                viewerPermissions: codeupViewerPermissions(
                  repositoryAllowsWrite(repository.accessLevel),
                ),
                ...(detail.behind === undefined ? {} : { behindBy: detail.behind }),
              };
            }),
          ),
        ),
      ),

    getChangeRequestActivity: (input) =>
      getDetail(input).pipe(
        Effect.flatMap((detail) =>
          Effect.all([listComments(input), getCompare(input, detail)], { concurrency: 2 }).pipe(
            Effect.map(([comments, compare]): ProviderChangeRequestActivity => {
              const mapped = comments.map((comment) =>
                mapComment(
                  comment,
                  changeRequestUrl(input.host, input.repository, input.number, detail),
                ),
              );
              return {
                comments: mapped,
                commentCount: detail.totalCommentCount ?? mapped.length,
                commentsTruncated: false,
                reviewThreads: mapReviewThreads(comments),
                commits: mapCommits(compare),
              };
            }),
          ),
        ),
      ),

    getViewerPermissions: (input) =>
      resolveRepository(input).pipe(
        Effect.map((repository) =>
          codeupViewerPermissions(repositoryAllowsWrite(repository.accessLevel)),
        ),
      ),

    getDiff: (input) =>
      getDetail(input).pipe(
        Effect.flatMap((detail) =>
          getCompare(
            input,
            detail,
            input.commit === undefined ? undefined : { commit: input.commit },
          ),
        ),
        Effect.map((compare) => ({
          patch: comparePatch(compare),
          truncated: false,
          nextCursor: null,
        })),
      ),

    getFileRevisions: (input) =>
      Effect.all([getDetail(input), listPatchSets(input)], { concurrency: 2 }).pipe(
        Effect.flatMap(([detail, patchSets]) =>
          getCompare(input, detail, { patchSets }).pipe(
            Effect.map((compare) =>
              fileRevisionsFromCompare(
                compare,
                changeRequestHeadSha(detail, latestSourcePatchSet(patchSets)?.commitId),
                input.paths,
              ),
            ),
          ),
        ),
      ),

    runAction: (input) => {
      const actionPath =
        input.action === "merge"
          ? "/merge"
          : input.action === "close"
            ? "/close"
            : input.action === "reopen"
              ? "/reopen"
              : null;
      if (actionPath === null) {
        return unsupported("runAction", `Codeup does not support the ${input.action} action.`);
      }
      return Effect.gen(function* () {
        const detail = input.action === "merge" ? yield* getDetail(input) : undefined;
        const path = yield* changeRequestPath(input, actionPath);
        yield* api
          .request({
            host: input.host,
            operation: "runAction",
            method: "POST",
            path,
            ...(input.action === "merge"
              ? {
                  body: {
                    mergeType: mapMergeType(
                      input.mergeMethod,
                      detail ? supportMergeFastForwardOnly(detail) : undefined,
                    ),
                  },
                }
              : {}),
          })
          .pipe(Effect.mapError(fail("runAction")));
        const refreshed = yield* getDetail(input);
        return toSummary(input.host, input.repository, refreshed);
      });
    },

    updateChangeRequest: (input) =>
      changeRequestPath(input).pipe(
        Effect.flatMap((path) =>
          api
            .request({
              host: input.host,
              operation: "updateChangeRequest",
              method: "PUT",
              path,
              body: {
                ...(input.title === undefined ? {} : { title: input.title }),
                ...(input.body === undefined ? {} : { description: input.body }),
              },
            })
            .pipe(Effect.mapError(fail("updateChangeRequest"))),
        ),
        Effect.asVoid,
      ),

    comment: Effect.fn("CodeupPullRequestProvider.comment")(function* (input) {
      const bizId = sourcePatchBizId(yield* listPatchSets(input));
      if (bizId === null) {
        return yield* unsupported(
          "comment",
          "Codeup returned no patch set for this merge request.",
        );
      }
      const path = yield* changeRequestPath(input, "/comments");
      yield* api
        .request({
          host: input.host,
          operation: "comment",
          method: "POST",
          path,
          body: {
            comment_type: "GLOBAL_COMMENT",
            content: input.body,
            draft: false,
            resolved: false,
            patchset_biz_id: bizId,
          },
        })
        .pipe(Effect.mapError(fail("comment")));
    }),

    submitReview: Effect.fn("CodeupPullRequestProvider.submitReview")(function* (input) {
      const bizId = sourcePatchBizId(yield* listPatchSets(input));
      if (bizId === null) {
        return yield* unsupported(
          "submitReview",
          "Codeup returned no patch set for this merge request.",
        );
      }
      const commentsPath = yield* changeRequestPath(input, "/comments");
      for (const draft of input.comments) {
        const line =
          draft.position.kind === "added"
            ? draft.position.newLine
            : draft.position.kind === "deleted"
              ? draft.position.oldLine
              : draft.position.side === "right"
                ? draft.position.newLine
                : draft.position.oldLine;
        yield* api
          .request({
            host: input.host,
            operation: "submitReview",
            method: "POST",
            path: commentsPath,
            body: {
              comment_type: "INLINE_COMMENT",
              content: draft.body,
              draft: false,
              resolved: false,
              file_path: draft.path,
              line_number: line,
              patchset_biz_id: bizId,
              from_patchset_biz_id: bizId,
              to_patchset_biz_id: bizId,
            },
          })
          .pipe(Effect.mapError(fail("submitReview")));
      }
      const opinion = mapReviewVerdict(input.verdict);
      if (opinion !== null || input.body.trim() !== "") {
        const reviewPath = yield* changeRequestPath(input, "/review");
        yield* api
          .request({
            host: input.host,
            operation: "submitReview",
            method: "POST",
            path: reviewPath,
            body: {
              ...(opinion === null ? {} : { reviewOpinion: opinion }),
              ...(input.body.trim() === "" ? {} : { reviewComment: input.body }),
            },
          })
          .pipe(Effect.mapError(fail("submitReview")));
      }
    }),

    replyToThread: Effect.fn("CodeupPullRequestProvider.replyToThread")(function* (input) {
      const bizId = sourcePatchBizId(yield* listPatchSets(input));
      if (bizId === null) {
        return yield* unsupported(
          "replyToThread",
          "Codeup returned no patch set for this merge request.",
        );
      }
      const path = yield* changeRequestPath(input, "/comments");
      yield* api
        .request({
          host: input.host,
          operation: "replyToThread",
          method: "POST",
          path,
          body: {
            comment_type: "INLINE_COMMENT",
            content: input.body,
            draft: false,
            resolved: false,
            patchset_biz_id: bizId,
            parent_comment_biz_id: input.threadId,
          },
        })
        .pipe(Effect.mapError(fail("replyToThread")));
    }),

    setReaction: () => unsupported("setReaction", "Codeup does not support reactions."),

    setThreadResolution: () =>
      unsupported(
        "setThreadResolution",
        "Codeup does not expose thread resolution over OpenAPI yet.",
      ),

    listReviewerCandidates: () => Effect.succeed({ candidates: [], truncated: false }),

    setReviewerRequest: () =>
      unsupported("setReviewerRequest", "Codeup reviewer assignment is not wired yet."),
  };

  return provider;
});
