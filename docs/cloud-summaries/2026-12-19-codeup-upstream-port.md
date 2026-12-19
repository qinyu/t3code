# Codeup 源码托管移植到 upstream main

分支 `codeup-source-control-upstream` 基于 `upstream/main`（`e6dccdfb637a6528917ba250ee0d5d8cc3fbc1b5`）。源码来自 fork 快照 `codeup-wip-snapshot`（`a890551468`）。未改写 `codeup-source-control`、`codeup-wip-snapshot`、`main`，也未向上游提 PR。

## 移植结果

- 新增 `packages/source-control-codeup`，并按当前 Cursor Origin / TanStack Source 结构注册到 `apps/server/src/sourceControl/builtInDrivers.ts` 与 `packages/source-control-definitions/src/registry.ts`。Origin 与 TanStack Source 仍保留。
- `pnpm-lock.yaml` 已按当前 workspace 重新生成。
- Region 自定义域名在客户端通过 `syncRegisteredSourceControlHosts` 注册：web 在环境设置读取与 `useEnvironmentSettings` 中同步，mobile 在源码托管设置表单中同步。
- `docs/user/source-control.md` 补了 Codeup 接入说明，覆盖中心版与 Region 版。
- 检查状态映射已修正。`CANCELLED` / `ERROR` / `TIMEOUT` / `QUEUED` / `WAITING` 以及未知状态不再落到 `neutral`。`mapChecksState` 只有在每项都是 `success` 或 `neutral`、且至少一项 `success` 时才返回 `passing`。侧边栏把残留的 `neutral` 视为通过，因此未知状态若仍是 `neutral`，会误显示 Merge。
- `fast-forward` 已纳入合并能力；仓库要求仅快进时，合并类型映射为 `ff-only`。

侧边栏六项仍走现有共享 UI，Codeup 提供其读取的字段：当前分支、已关联的合并请求、检查状态、相对默认分支的 ahead/behind（来自本地 git 状态，不是 Codeup 专用接口）、检查通过后的 Merge、合并中的 `Merging...`。本次没有真实 Codeup 账号，也没有在已配对的 Web UI 里走通这六项。

## 验证

已通过：

- `@t3tools/source-control-codeup`：`effect-tsgo tsrs --noEmit`；5 个测试文件，33 项
- `packages/client-runtime`：`src/sourceControlClients.test.ts`，17 项
- `apps/server`：`builtInDrivers.test.ts`、`sourceControlDefinitions.test.ts`，16 项
- typecheck：`source-control-definitions`、`client-runtime`、`apps/server`、`apps/web`、`apps/mobile`
- `vp run check:changed upstream/main`：format、check、knip、相关测试均通过（10 个测试文件）

未做：

- Linux VM 无法构建 macOS dmg，也没有执行未签名工作流，因此没有安装包。
- 没有用真实 Yunxiao token 调用 Codeup OpenAPI。
- 当前环境没有 T3 Browser 面板，未能按 `test-t3-app` 做实机点击验证。

## 与 Origin / TanStack Source 的能力差距

Codeup 已覆盖克隆地址、创建仓库、合并请求的列表/详情/diff/评论/行内评论/回复/评审结论、合并/关闭/重开、检查状态。相对当前 Origin 与 TanStack Source，仍缺这些能力：

| 能力                | Codeup                                 | Origin           | TanStack Source  |
| ------------------- | -------------------------------------- | ---------------- | ---------------- |
| 合并方式            | merge / squash / rebase / fast-forward | merge / squash   | merge / squash   |
| 草稿 / ready        | 不支持（无 WIP 接口）                  | 支持             | 支持             |
| 解决评论线程        | 不支持                                 | 支持             | 支持             |
| 编辑已有评论        | 不支持                                 | 支持             | 支持             |
| 请求评审人          | 不支持                                 | 不支持列出候选人 | 可按用户名请求   |
| 表情回应            | 不支持                                 | 不支持           | 不支持           |
| 实时检查日志 / 重跑 | 不支持                                 | 视宿主而定       | 支持实时 CI 日志 |
| Issues              | 不支持                                 | 不支持           | 支持             |
| Stack               | 不支持                                 | 不支持           | 支持             |

公开仓库在 Codeup 上会写成组织内可见的 `internal`，因为该宿主没有匿名公开仓库。

## macOS arm64 安装包

上游 `release-desktop.yml` 是 `workflow_call`，签名发布需要密钥。`desktop-macos-preview.yml` 只为带标签的 PR 构建 JS bundle，发布半段仍要签名。本仓库没有可用的上游发布触发，也没有签名密钥，因此新增了仅手动触发的 `.github/workflows/desktop-macos-arm64-unsigned.yml`：在 `macos-15` 上构建未签名 arm64 dmg，并上传 artifact `t3code-macos-arm64-unsigned`。

本代理的 `gh` 为只读，工作流尚未运行，也没有生成 dmg。推送后手动触发：

1. 打开 fork 的 Actions。
2. 选择 **Desktop macOS arm64 unsigned**。
3. **Run workflow**，分支选 `codeup-source-control-upstream`。
4. 成功后下载 artifact `t3code-macos-arm64-unsigned`。

该包未签名、未公证。

## 精简

精简发生在移植、typecheck 与测试通过之后。功能、性能路径和测试用例保持不变：Codeup 仍是 33 项，client-runtime 仍是 17 项。没有为了压行数改协议字段语义或放宽类型。

计数口径是 `packages/source-control-codeup` 下的 `.ts` 与 `.json` 行数。

| 阶段                       | 行数 |
| -------------------------- | ---- |
| 快照原包                   | 3675 |
| 移植完成、测试通过、精简前 | 3733 |
| 精简后                     | 3580 |

精简前到精简后减少 153 行，约 4.1%。目标曾朝冗余的 1/10 压，但剩余代码主要是 OpenAPI schema、共享拉取请求接口要求的操作，以及现有测试。再往 1/10 或再砍约 90% 会碰到协议兼容、测试覆盖或类型安全，因此停在这一档。

相对快照，当前包是 3675 → 3580（−95）。中间一度升到 3733，是因为补了检查状态用例、`fast-forward` 和类型修复。

分文件（快照 → 精简后）：

| 文件                                | 快照 | 现在 |
| ----------------------------------- | ---: | ---: |
| `CodeupPullRequestProvider.ts`      |  860 |  788 |
| `CodeupSourceControlProvider.ts`    |  569 |  520 |
| `codeupChangeRequestJson.ts`        |  532 |  560 |
| `codeupChangeRequestJson.test.ts`   |  174 |  191 |
| `CodeupPullRequestProvider.test.ts` |  509 |  506 |
| `CodeupCredentials.ts`              |  149 |  149 |
| `CodeupCredentials.test.ts`         |   93 |   83 |
| `codeupHosts.ts`                    |  121 |  107 |
| `definition.ts`                     |  161 |  169 |
| 其余文件                            |  507 |  507 |
| 合计                                | 3675 | 3580 |

`codeupChangeRequestJson.ts` 和 `definition.ts` 比快照长，是因为抽出了共享解码与设置文本处理；对应的 provider 行数下降更多。检查状态测试也比快照多。

删减项：

- 两个 provider 共用变更请求列表 schema、URL、patch set 与平台用户解码。
- 列表解包收成一个 `listRows`，去掉 `changeRequestRows` / `commentsOf` / `patchSetsOf` 三个转发函数。
- 拉取请求 provider 复用 `definition.kind`，并把不支持的操作收成同一个失败助手。
- 统计请求失败改为 `orElseSucceed`。
- 凭据匹配收成一条 `matched` 分支，设置与环境变量的优先级不变。
- 去掉未使用的 host 默认配置、重复注释，以及只在文件内使用的导出：`commentId`、`patchSetBizId`、`mapCheckStatus`、`looksLikeCodeupHostname`。函数本身仍在。
- 去掉解码后从未读取的可选字段：`ahead`、`unResolvedCommentCount`、`hasReviewed`、actor `userId`、patch `createTime`、compare 的 `newFile` / `renamedFile` / `shortId` / `authorName`、检查列表 `status`、平台用户 `id` / `email`。Effect schema 仍忽略响应里的额外字段。
- 凭据测试共用 layer；拉取请求测试共用中心版路径助手。
- web 设置表单里重复的 host 同步 effect 已去掉，因为 `useEnvironmentSettings` 已经同步。

精简后重跑了 Codeup typecheck 与 33 项测试、client-runtime 17 项、server 16 项，以及上述包的 typecheck 和 `check:changed upstream/main`。

模型与环境：Composer，Grok Build 云端代理。
