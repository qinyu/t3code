# Codeup 实测问题修复

基线是 `origin/codeup-source-control-upstream` 的 `1a0afab2d11546facdb8ba8976898a637c5feaf8`。本次只新增提交并推回该分支，没有改写原提交，也没有向上游开 PR。

## 修复

1. 合入后会话不能自动 settle：`toChangeRequest()` 和 `toSummary()` 现在带上 `mergedAt` / `closedAt`。详情里有真实时间就用真实时间，否则在 `merged` / `closed` 时回退 `updatedAt`。`runAction({ action: "merge" })` 返回的 summary 带 `mergedAt`。
2. 中心版只填 PAT 时，请求误走 Region 路径：Settings 和环境变量都没有 `organizationId` 时，从 `codeup.aliyun.com` 仓库路径首段提取 24 位 hex 组织 ID。已配置的值仍然优先。
3. 侧栏只保留合并后的 `+1` 状态按钮和合并按钮。需要评审时可点 `+1`；提交 PASS 后原地变绿并带勾。冲突或检查未就绪时显示简短禁用提示。侧栏不再放刷新和 Report，检查报告仍从 checks popover 的 Details 打开。
4. Codeup 合并请求在 open 且待评审或检查运行中时，后台刷新详情和检查；隐藏标签页暂停，间隔沿用现有检查刷新节流。
5. Codeup 图标换成阿里云/云效官方 favicon 矢量路径，颜色 `#FF6A00`。

## 验证

- `@t3tools/source-control-codeup` typecheck 通过；包内测试 47 项通过。
- `apps/web` typecheck 通过；`threadDetailsCodeupActions.test.ts` 与 `ThreadDetailsPrRow.browser.test.tsx` 通过。
- `vp run check:changed upstream/main` 通过：format、check、knip、i18n、相关测试（12 个文件，85 项）。Node 26.14.0。

## 提交

基线仍是 `1a0afab2d11546facdb8ba8976898a637c5feaf8`。

- `49d1b66a6526b2a529ec0b25860fbd4c036d1635` `fix(codeup): settle merges, infer org id, and slim the MR sidebar`

## 限制

- 没有用真实 Yunxiao token 再跑一遍线上合入。
- 当前环境没有已配对的 T3 Browser 面板，侧栏交互由 browser test 覆盖。
- 仓库路径首段不是 24 位 hex、并且 Settings 与环境变量都没有组织 ID 时，中心版请求仍无法推断组织。
