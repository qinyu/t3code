# 2026-12-20 把 fork 补丁栈接到 nightly 6491

官方 nightly `v0.1.18-nightly.20261219.6491`（`fcd16695803e5bb7db445c473d8d0c1bb737a81e`）上，原补丁 `1a0afab2d1` 会在 11 个语言文件末尾冲突。上游新增了 `cd87cdd348f8dc82`（Could not load issues），补丁新增 Codeup 合并请求文案。解冲突时两边的键都保留。

替换提交是 `23e7f346ddcd7b41b4e4f83ae8090b5846927176`，放在分支 `cursor/codeup-6491-i18n-b53f`。除翻译文件外，它与原补丁的差异相同。每日工作流的 `PATCH_COMMITS` 用这个完整 SHA 替换 `1a0afab2d1`，其余补丁 SHA 不变。清单和校验和的必填检查保持原样。

Codeup 合并仍固定 `no-fast-forward`。保护分支查询失败时不删除源分支。fork 更新通道和 Windows payload 瘦身保持原行为。没有改 settle 策略或紫色 merged 图标。

## 验证

按日常工作流同样的 fetch 深度和 `cherry-pick -x` 顺序，11 个补丁在 6491 上全部干净应用。最终树与手工解冲突后的树一致。

在该树上运行：

- `packages/source-control-codeup/src/server/CodeupPullRequestProvider.test.ts`
- `packages/source-control-codeup/src/server/codeupChangeRequestJson.test.ts`
- `apps/desktop/src/updates/forkDmgUpdate.test.ts`
- `apps/desktop/src/updates/forkDmgUpdater.test.ts`

4 个文件、49 个测试通过。没有触发每日发布，没有合并 PR，没有推 `main`。

Composer，Grok Build
