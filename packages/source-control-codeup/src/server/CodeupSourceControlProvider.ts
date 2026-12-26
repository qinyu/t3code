import {
  SourceControlProviderError,
  type ChangeRequest,
  type SourceControlProviderAuth,
  type SourceControlRepositoryCloneUrls,
} from "@t3tools/contracts/sourceControl";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Schema from "effect/Schema";
import type { SourceControlApiDiscoverySpec } from "@t3tools/source-control-core/server/discovery";
import { providerAuth } from "@t3tools/source-control-core/server/discovery";
import * as SourceControlHost from "@t3tools/source-control-core/server/SourceControlHost";
import * as SourceControlProvider from "@t3tools/source-control-core/server/SourceControlProvider";
import { isSshRemoteUrl } from "@t3tools/shared/sourceControl";

import {
  codeupApiPath,
  codeupRepositoryPath,
  DEFAULT_WEB_HOST,
  parseCodeupRemote,
  registeredCodeupHosts,
  resolveCodeupOrganizationId,
} from "../shared/codeupHosts.ts";
import { definition, parsePullRequestUrl } from "../shared/definition.ts";
import {
  CodeupChangeRequestDetail,
  CodeupChangeRequestList,
  CodeupPlatformUser,
  CodeupRepository,
  changeRequestSourceBranch,
  changeRequestStatus,
  changeRequestUrl,
  decodeCodeupPlatformUserJson,
  listRows,
  mapChangeRequestState,
  mapIsDraft,
  repositoryNumericId,
} from "./codeupChangeRequestJson.ts";
import * as CodeupApi from "./CodeupApi.ts";
import * as CodeupCredentials from "./CodeupCredentials.ts";

interface Target {
  readonly host: string;
  readonly repository: string;
}

const Created = Schema.Struct({
  localId: Schema.Number,
});

const decodeUpdatedAt = Schema.decodeUnknownEffect(
  Schema.OptionFromNullOr(Schema.DateTimeUtcFromString),
);

function toChangeRequest(
  host: string,
  repository: string,
  row: typeof CodeupChangeRequestDetail.Type,
  updatedAt: ChangeRequest["updatedAt"],
): ChangeRequest {
  const status = changeRequestStatus(row);
  const headSha = row.mergedRevision?.trim() || row.sourceCommitId?.trim() || "";
  return {
    provider: definition.kind,
    number: row.localId,
    title: row.title,
    url: changeRequestUrl(host, repository, row.localId, row),
    baseRefName: row.targetBranch,
    headRefName: changeRequestSourceBranch(row),
    ...(headSha === "" ? {} : { headSha }),
    state: mapChangeRequestState(status),
    ...(mapIsDraft({ status, workInProgress: row.workInProgress }) ? { isDraft: true } : {}),
    updatedAt,
  };
}

export const make = Effect.gen(function* () {
  const api = yield* CodeupApi.CodeupApi;
  const credentials = yield* CodeupCredentials.CodeupCredentials;
  const hostService = yield* SourceControlHost.SourceControlHost;
  const fileSystem = yield* FileSystem.FileSystem;

  const error = (operation: string, cwd: string, detail: string, cause?: unknown) =>
    new SourceControlProviderError({
      provider: definition.kind,
      operation,
      cwd,
      detail,
      ...(cause === undefined ? {} : { cause }),
    });

  const readJson = <A, I>(
    operation: string,
    cwd: string,
    request: Omit<CodeupApi.CodeupApiRequest, "operation">,
    schema: Schema.Codec<A, I>,
  ) =>
    api.request({ ...request, operation }).pipe(
      Effect.mapError((cause) => error(operation, cwd, cause.detail, cause)),
      Effect.flatMap((raw) =>
        Schema.decodeEffect(Schema.fromJsonString(schema))(raw).pipe(
          Effect.mapError((cause) =>
            error(operation, cwd, "Codeup returned an unreadable response.", cause),
          ),
        ),
      ),
    );

  const readRepository = (operation: string, cwd: string, target: Target) =>
    api.repositoryPath({ host: target.host, repository: target.repository }).pipe(
      Effect.mapError((cause) => error(operation, cwd, cause.detail, cause)),
      Effect.flatMap((path) =>
        readJson(operation, cwd, { host: target.host, path }, CodeupRepository),
      ),
    );

  const readUpdatedAt = (
    operation: string,
    cwd: string,
    row: typeof CodeupChangeRequestDetail.Type,
  ) =>
    decodeUpdatedAt(
      row.updateTime !== undefined
        ? row.updateTime
        : row.updatedAt !== undefined
          ? row.updatedAt
          : null,
    ).pipe(
      Effect.mapError((cause) =>
        error(operation, cwd, "Codeup returned an unreadable response.", cause),
      ),
    );

  const resolveTarget = Effect.fn("CodeupSourceControlProvider.resolveTarget")(function* (
    operation: string,
    input: {
      readonly cwd: string;
      readonly context?: SourceControlProvider.SourceControlProviderContext;
      readonly repository?: string;
    },
  ) {
    if (input.repository) {
      const named = parseCodeupRemote(input.repository);
      if (named) return named;
      const path = codeupRepositoryPath(input.repository);
      if (path) {
        return {
          host: parseCodeupRemote(input.context?.remoteUrl ?? "")?.host ?? DEFAULT_WEB_HOST,
          repository: path,
        } satisfies Target;
      }
    }
    const remoteUrl =
      input.context?.remoteUrl ??
      (yield* hostService.git.resolvePrimaryRemoteName(input.cwd).pipe(
        Effect.flatMap((remote) =>
          hostService.git.readConfigValue(input.cwd, `remote.${remote}.url`),
        ),
        Effect.mapError((cause) =>
          error(operation, input.cwd, "Could not read the Codeup remote.", cause),
        ),
      ));
    if (remoteUrl === null) {
      return yield* error(operation, input.cwd, "No Codeup repository remote was found.");
    }
    const remote = parseCodeupRemote(remoteUrl);
    if (remote) return remote;
    return yield* error(operation, input.cwd, "No Codeup repository remote was found.");
  });

  const getChangeRequest = Effect.fn("CodeupSourceControlProvider.getChangeRequest")(
    function* (input: {
      readonly cwd: string;
      readonly context?: SourceControlProvider.SourceControlProviderContext;
      readonly reference: string;
    }) {
      const match = parsePullRequestUrl(input.reference.trim());
      const numberMatch = /^#?([1-9]\d*)$/u.exec(input.reference.trim());
      const target =
        match !== null
          ? { host: match.host, repository: match.repository }
          : yield* resolveTarget("getChangeRequest", input);
      const number = match?.number ?? (numberMatch ? Number(numberMatch[1]) : undefined);
      if (number === undefined) {
        return yield* error(
          "getChangeRequest",
          input.cwd,
          "A Codeup merge request is a number or a Codeup change URL.",
        );
      }
      const path = yield* api
        .repositoryPath({
          host: target.host,
          repository: target.repository,
          suffix: `/changeRequests/${number}`,
        })
        .pipe(
          Effect.mapError((cause) => error("getChangeRequest", input.cwd, cause.detail, cause)),
        );
      const row = yield* readJson(
        "getChangeRequest",
        input.cwd,
        { host: target.host, path },
        CodeupChangeRequestDetail,
      );
      const updatedAt = yield* readUpdatedAt("getChangeRequest", input.cwd, row);
      return toChangeRequest(target.host, target.repository, row, updatedAt);
    },
  );

  return SourceControlProvider.SourceControlProvider.of({
    kind: definition.kind,
    repositoryNameFromRemoteUrl: (url) => parseCodeupRemote(url)?.repository ?? null,
    listChangeRequests: Effect.fn("CodeupSourceControlProvider.listChangeRequests")(
      function* (input) {
        const target = yield* resolveTarget("listChangeRequests", input);
        const credential = yield* credentials
          .get(target.host)
          .pipe(
            Effect.mapError((cause) =>
              error("listChangeRequests", input.cwd, cause.message, cause),
            ),
          );
        const repository = yield* readRepository("listChangeRequests", input.cwd, target);
        const projectId = repositoryNumericId(repository);
        const branch = SourceControlProvider.sourceBranch(input);
        const limit = input.limit ?? 20;
        const stateQuery =
          input.state === "open" ? "opened" : input.state === "all" ? undefined : input.state;
        const matched: Array<typeof CodeupChangeRequestDetail.Type> = [];
        // Codeup cannot filter by sourceBranch server-side; page until the branch match is found
        // or the listing ends so busy repos still surface the open MR for the current branch.
        let page = 1;
        for (;;) {
          const list = yield* readJson(
            "listChangeRequests",
            input.cwd,
            {
              host: target.host,
              path: codeupApiPath({
                organizationId: resolveCodeupOrganizationId({
                  host: target.host,
                  configuredOrganizationId: credential.organizationId,
                  repository: target.repository,
                }),
                suffix: "/changeRequests",
              }),
              query: {
                ...(projectId === null ? {} : { projectIds: projectId }),
                state: stateQuery,
                perPage: Math.max(limit, 20),
                page,
              },
            },
            CodeupChangeRequestList,
          );
          const rows = listRows(list);
          for (const row of rows) {
            if (changeRequestSourceBranch(row) !== branch) continue;
            if (
              input.state !== "all" &&
              mapChangeRequestState(changeRequestStatus(row)) !== input.state
            ) {
              continue;
            }
            matched.push(row);
            if (matched.length >= limit) break;
          }
          if (matched.length >= limit) break;
          if (rows.length === 0) break;
          page += 1;
          if (page > 10) break;
        }
        return yield* Effect.forEach(matched, (row) =>
          readUpdatedAt("listChangeRequests", input.cwd, row).pipe(
            Effect.map((updatedAt) =>
              toChangeRequest(target.host, target.repository, row, updatedAt),
            ),
          ),
        );
      },
    ),
    getChangeRequest,
    createChangeRequest: Effect.fn("CodeupSourceControlProvider.createChangeRequest")(
      function* (input) {
        const target = yield* resolveTarget("createChangeRequest", {
          ...input,
          ...(input.target?.repository ? { repository: input.target.repository } : {}),
        });
        const description = yield* fileSystem
          .readFileString(input.bodyFile)
          .pipe(
            Effect.mapError((cause) =>
              error(
                "createChangeRequest",
                input.cwd,
                "Could not read the merge request body.",
                cause,
              ),
            ),
          );
        const repository = yield* readRepository("createChangeRequest", input.cwd, target);
        const projectId = repositoryNumericId(repository);
        if (projectId === null) {
          return yield* error(
            "createChangeRequest",
            input.cwd,
            "Codeup did not return a repository id.",
          );
        }
        const numericId = Number(projectId);
        const createPath = yield* api
          .repositoryPath({
            host: target.host,
            repository: target.repository,
            suffix: "/changeRequests",
          })
          .pipe(
            Effect.mapError((cause) =>
              error("createChangeRequest", input.cwd, cause.detail, cause),
            ),
          );
        yield* readJson(
          "createChangeRequest",
          input.cwd,
          {
            host: target.host,
            method: "POST",
            path: createPath,
            body: {
              sourceBranch: SourceControlProvider.sourceBranch(input),
              targetBranch: input.baseRefName,
              sourceProjectId: numericId,
              targetProjectId: numericId,
              title: input.title,
              description,
            },
          },
          Created,
        );
      },
    ),
    getRepositoryCloneUrls: Effect.fn("CodeupSourceControlProvider.getRepositoryCloneUrls")(
      function* (input) {
        const target = yield* resolveTarget("getRepositoryCloneUrls", input);
        const repository = yield* readRepository("getRepositoryCloneUrls", input.cwd, target);
        return {
          nameWithOwner: target.repository,
          url:
            repository.httpUrlToRepo ??
            repository.webUrl ??
            `https://${target.host}/${target.repository}.git`,
          sshUrl: repository.sshUrlToRepo ?? `git@${target.host}:${target.repository}.git`,
        } satisfies SourceControlRepositoryCloneUrls;
      },
    ),
    createRepository: Effect.fn("CodeupSourceControlProvider.createRepository")(function* (input) {
      const path = codeupRepositoryPath(input.repository);
      if (path === null) {
        return yield* error(
          "createRepository",
          input.cwd,
          "A Codeup repository is named group/repo.",
        );
      }
      const segments = path.split("/");
      const name = segments[segments.length - 1]!;
      const registered = registeredCodeupHosts();
      const publishHost =
        registered.find((entry) => entry.webHost === DEFAULT_WEB_HOST)?.webHost ??
        registered[0]?.webHost ??
        DEFAULT_WEB_HOST;
      const credential = yield* credentials
        .get(publishHost)
        .pipe(
          Effect.mapError((cause) => error("createRepository", input.cwd, cause.message, cause)),
        );
      const webHost = credential.webHost || publishHost;
      const created = yield* readJson(
        "createRepository",
        input.cwd,
        {
          host: webHost,
          method: "POST",
          path: codeupApiPath({
            organizationId: resolveCodeupOrganizationId({
              host: webHost,
              configuredOrganizationId: credential.organizationId,
              repository: path,
            }),
            suffix: "/repositories",
          }),
          body: {
            name,
            path: name,
            visibility: input.visibility === "public" ? "internal" : "private",
            namespacePath: segments.slice(0, -1).join("/"),
          },
        },
        CodeupRepository,
      );
      return {
        nameWithOwner: created.pathWithNamespace ?? path,
        url: created.httpUrlToRepo ?? `https://${webHost}/${path}.git`,
        sshUrl: created.sshUrlToRepo ?? `git@${webHost}:${path}.git`,
      } satisfies SourceControlRepositoryCloneUrls;
    }),
    getDefaultBranch: Effect.fn("CodeupSourceControlProvider.getDefaultBranch")(function* (input) {
      const target = yield* resolveTarget("getDefaultBranch", input);
      const repository = yield* readRepository("getDefaultBranch", input.cwd, target);
      return repository.defaultBranch?.trim() || "master";
    }),
    checkoutChangeRequest: Effect.fn("CodeupSourceControlProvider.checkoutChangeRequest")(
      function* (input) {
        const pull = yield* getChangeRequest(input);
        const sourceRepository =
          pull.headRepositoryNameWithOwner ??
          parseCodeupRemote(
            new URL(pull.url).origin + new URL(pull.url).pathname.replace(/\/change\/\d+.*$/u, ""),
          )?.repository ??
          parsePullRequestUrl(pull.url)?.repository;
        if (!sourceRepository) {
          return yield* error(
            "checkoutChangeRequest",
            input.cwd,
            "Codeup did not name the merge request's source repository.",
          );
        }
        const pullHost = new URL(pull.url).host;
        const contextRemote = input.context ? parseCodeupRemote(input.context.remoteUrl) : null;
        const git = hostService.git;
        yield* Effect.gen(function* () {
          const remoteName =
            input.context &&
            contextRemote?.repository === sourceRepository &&
            contextRemote.host === pullHost
              ? input.context.remoteName
              : yield* git.ensureRemote({
                  cwd: input.cwd,
                  preferredName: "codeup",
                  url: isSshRemoteUrl(input.context?.remoteUrl ?? "")
                    ? `git@${pullHost}:${sourceRepository}.git`
                    : `https://${pullHost}/${sourceRepository}.git`,
                });
          const localBranch = pull.headRefName;
          const branches = yield* git.listLocalBranchNames(input.cwd);
          const remoteBranch = {
            cwd: input.cwd,
            remoteName,
            remoteBranch: pull.headRefName,
          };
          if (input.force !== true && !branches.includes(localBranch)) {
            yield* git.fetchRemoteBranch({ ...remoteBranch, localBranch });
          } else {
            yield* git.fetchRemoteTrackingBranch(remoteBranch);
          }
          if (input.force === true) {
            yield* git.execute({
              operation: "CodeupSourceControlProvider.checkoutChangeRequest",
              cwd: input.cwd,
              args: [
                "checkout",
                "--no-track",
                "-B",
                localBranch,
                `refs/remotes/${remoteName}/${pull.headRefName}`,
                "--",
              ],
            });
          }
          yield* git.setBranchUpstream({ ...remoteBranch, branch: localBranch });
          yield* Effect.scoped(git.switchRef({ cwd: input.cwd, refName: localBranch }));
        }).pipe(
          Effect.mapError((cause) =>
            error(
              "checkoutChangeRequest",
              input.cwd,
              "Could not check out the Codeup merge request.",
              cause,
            ),
          ),
        );
      },
    ),
  });
});

export const makeDiscovery = Effect.gen(function* () {
  const credentials = yield* CodeupCredentials.CodeupCredentials;
  const api = yield* CodeupApi.CodeupApi;

  return {
    type: "api",
    kind: definition.kind,
    label: "Codeup",
    installHint:
      "Add a Yunxiao personal access token in Settings → Source control, or set ALIBABA_CLOUD_YUNXIAO_ACCESS_TOKEN.",
    probeAuth: credentials.get(DEFAULT_WEB_HOST).pipe(
      Effect.flatMap((credential) =>
        api
          .request({
            host: credential.webHost,
            operation: "probeAuth",
            path: "/oapi/v1/platform/user",
          })
          .pipe(
            Effect.flatMap((raw) =>
              decodeCodeupPlatformUserJson(raw).pipe(
                Effect.orElseSucceed((): typeof CodeupPlatformUser.Type => ({})),
              ),
            ),
            Effect.map((user): SourceControlProviderAuth =>
              providerAuth({
                status: "authenticated",
                host: credential.webHost,
                account:
                  user.username?.trim() ||
                  user.name?.trim() ||
                  credential.organizationId ||
                  "codeup",
              }),
            ),
            Effect.catchTags({
              CodeupApiError: (error) =>
                Effect.succeed(
                  providerAuth({
                    status: "unauthenticated",
                    host: credential.webHost,
                    detail: error.detail,
                  }),
                ),
            }),
          ),
      ),
      Effect.orElseSucceed((): SourceControlProviderAuth =>
        providerAuth({
          status: "unauthenticated",
          host: DEFAULT_WEB_HOST,
          detail:
            "Save a Yunxiao personal access token in Settings → Source control, or set ALIBABA_CLOUD_YUNXIAO_ACCESS_TOKEN.",
        }),
      ),
    ),
  } satisfies SourceControlApiDiscoverySpec;
});
