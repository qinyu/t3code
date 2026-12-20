# 2026-12-20 分组整理 Codeup 补丁

把 qinyu/t3code 上尚未合入的 Codeup、预览和桌面改动，按范围 squash 到上游 nightly `v0.1.18-nightly.20261220.6517`（`3f4e5a218213c8885d9fe10f2c4478829385e5fc`）。日建工作流单独放在基于 fork main `d69fef45893c02136ea5560a09ec16c7480cc393` 的分支上。未开 PR，未关旧 PR，未合并，未改 main。

## ① 结论与交付

| 分支                               | 基线                                       | 提交                                                                    |
| ---------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------- |
| `cursor/group-codeup-b53f`         | `3f4e5a218213c8885d9fe10f2c4478829385e5fc` | `4a6897b378be9da48a2666a485b1559eba14c046`                              |
| `cursor/group-preview-b53f`        | `3f4e5a218213c8885d9fe10f2c4478829385e5fc` | `18411779f8185dddacd109ee38be607f999aca52`                              |
| `cursor/group-desktop-codeup-b53f` | `3f4e5a218213c8885d9fe10f2c4478829385e5fc` | `ffd9317152c7e60f0dd644988ba2a5b96d694003`                              |
| `cursor/group-daily-workflow-b53f` | `d69fef45893c02136ea5560a09ec16c7480cc393` | 工作流提交 `c520b26a51d955f9d481744d50f50532e3783735`，其后是本总结提交 |

每组产品分支相对 6517 只有一个提交。日建分支的 `PATCH_BRANCHES` 为上述三条产品分支，`PATCH_COMMITS` 为三个 40 位 SHA，顺序是 Codeup、preview、desktop。runner 仍是 `ubuntu-24.04`、`macos-26`、`windows-latest`。fork main 上的日建文件缺少当前日建分支已在用的 SHA 拉取、桌面版本和产物暂存步骤，因此工作流正文取自 `cursor/daily-patch-commits-b53f`，只改补丁指针。

丢弃的纯文档提交：

- `5ffa2511c455efff6e44a9f79cc2d752133ba86b`
- `01077d3719dd84a78f6ef68f4cdbffdb9b81c18a`
- `416ce9c5ee237788f8821335e3d9d6e8294e4c1b`

产品提交里带进来、整理时删掉的总结文件：

- `docs/cloud-summaries/2026-12-19-codeup-upstream-port.md`
- `docs/cloud-summaries/2026-12-19-codeup-live-fixes.md`
- `docs/cloud-summaries/2026-12-20-fork-settle-update-merge.md`
- `docs/cloud-summaries/2026-12-19-preview-desktop-reuse-fix.md`
- `docs/cloud-summaries/2026-12-20-preview-float-vs-sidebar.md`

本文件只放在日建分支，不进入上述三个产品提交。

Codeup 组使用了能在 6517 上干净应用的 `23e7f346ddcd7b41b4e4f83ae8090b5846927176`。`1a0afab2d1` 在应用 `0654041d84` 之后与 i18n 目录冲突。WIP `99b5c95d045c8cfa23dee21e17176f6c82ba852e` 的父提交是更早的 provider 树，直接 cherry-pick 冲突；后续修复已经包含该 WIP 的 provider 行为，并且 `30b8b9ac` 把 Codeup 合并固定为 `no-fast-forward`，因此没有把 WIP 重新打进去，以免退回按仓库偏好选择 ff-only。

桌面组保持已放大的 Codeup 角标。对外名称是 `T3 Code (Codeup)`，安装身份仍是 `T3 Code (Beta)`。

顺序 cherry-pick 到 6517：

1. `4a6897b378be9da48a2666a485b1559eba14c046` 成功
2. `18411779f8185dddacd109ee38be607f999aca52` 成功
3. `ffd9317152c7e60f0dd644988ba2a5b96d694003` 成功，i18n 与 `packages/contracts/src/ipc.ts` 自动合并

精简：三组历史收成各一个提交，并去掉文档提交和总结文件。没有为了压行改产品实现。

## ② 实跑验证与未覆盖边界

- 三组产品提交的父提交都是 6517。
- 在 6517 上按 Codeup、preview、desktop 顺序 cherry-pick，无冲突。
- 相关单测通过：Codeup 合并与 provider、preview 复用/浮层/HTML 点击、fork 更新器、身份、图标、显示名。合计 20 个文件 286 个测试通过；另有 ProviderSettings 与 client-runtime 测试通过。
- About 与 Codeup 行的浏览器测试 3 个文件 9 个测试通过。
- 日建分支 `check:changed` 通过。
- 叠补丁树的 `check:changed` 里，lint、knip、i18n、格式通过；`scripts/lib/server-compile-cache.test.ts` 有 1 个失败。同一失败在未打补丁的 6517 测试文件上也能复现，原因是当前环境无法启用 release compile cache，不是这三组补丁引入的。
- 未安装应用，未跑 Nightly，未触发日建，未做完整发布构建。

## ③ 踩坑记录

- `1a0afab2d1` 不能在 6517 加 `0654041d84` 之后干净应用，改用日建已验证的 `23e7f346ddcd7b41b4e4f83ae8090b5846927176`。
- 跳过文档提交后，后续产品提交仍会改同一份总结文件，cherry-pick 时删掉这些文件再继续。
- WIP 快照不能直接叠到当前补丁树上。
- 日建分支和当前 fork main 的树差很大，不能整支合并；只取日建工作流文件。
- 日建 `check:changed` 第一次与叠补丁检查并行时，lint 因内存不足没能启动。单独串行重跑后通过。
- 全局 Node 24 不满足当前仓库 `engines.node` 的 26.14.0，验证改用 Node 26.14.0。

## ④ 成功经验与复用建议

- 日建若继续 cherry-pick，每个补丁保持 40 位 SHA，并且分支尖端就是该提交、父提交可被 depth 2 拉到。
- 文档总结不要进入日建补丁列表。
- 后续若要合入，按这三组产品分支的顺序叠到对应 nightly，再单独采用日建分支上的 `PATCH_BRANCHES` / `PATCH_COMMITS`。
- 旧 PR 由发起端关闭。本任务没有开新 PR，也没有合并。
