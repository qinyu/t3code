# 2026-12-20 Codeup 合并改为 no-fast-forward

Codeup 合并请求固定发送 `mergeType: "no-fast-forward"`，不再跟随仓库的 rebase 或 ff-only 设置。只有保护分支查询确认源分支未受保护时，才带上 `removeSourceBranch: true`。查询失败、受保护分支和 `refs/changes/*` 都不删除源分支。

已合并会话自动关闭只做了核实，没有改 settlement，也没有改紫色合并图标。冲突/分歧展示这次不做。

相对 `codeup-source-control-upstream`，本次提交为 18 个文件，+48 / -53。工作流补丁列表由单独的 `main` PR 更新。

验证：Codeup 合并单测 13 项通过，包括保护分支查询失败时不删除源分支；确认框浏览器测试此前通过。`vp run check:changed origin/codeup-source-control-upstream` 通过。

Composer，Grok Build
