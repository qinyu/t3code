# Preview 同 URL tab 复用

基线：`upstream/main` @ `2b1aed3a61b7f885f0d96fa3c29564dcd1bd4957`  
功能提交：`34c1e04ecab302b1f4c2d7e9dbf1bfb3f68e5aa3`  
分支：`feat/preview-reuse-same-url-tab`（推送到 `origin`，未向上游开 PR）

## ① 结论与交付

同一线程再次打开已规范化的相同 URL 时，会激活已有 Preview tab，而不会再开重复页。`reuseExistingTab: false` 仍强制新开。另一个活跃 agent 拥有的同 URL tab 不会被静默接管。

交付：`origin/feat/preview-reuse-same-url-tab`。代码改动 10 个文件，`+248 / -9`。

实现要点：

- 用户入口走 `PreviewManager.open`：同线程、同规范化 URL 默认复用；`reveal: true` 时重新唤起该 tab。
- Agent `preview_open` 在可写且 `agentCanActNow` 时复用同 URL 的 server tab（含 unclaimed）；他人 tab 则新开。
- `ServerBrowser.openTab` 与复制 tab 入口传 `reuseExistingTab: false`，避免内部建 tab 被去重。

## ② 实跑验证与未覆盖边界

已跑通：

- `vp test run`：`packages/shared/src/preview.test.ts`、`apps/server/src/preview/Manager.test.ts`、`apps/server/src/preview/ServerBrowser.test.ts`、`apps/web/src/components/preview/openPreviewSession.test.ts`、`apps/server/src/preview/ThreadBrowser.test.ts`、preview MCP handlers/tools 测试
- `vp exec effect-tsgo vp check --no-fmt` 覆盖受影响包
- `vp run check:changed upstream/main` 全部通过

覆盖：同 URL 复用、unclaimed 复用、`reuseExistingTab: false`、不同 URL 新开、跨线程不复用、另一活跃 agent 的安全边界。

未覆盖：真实客户端里点链接/地址栏的端到端 UI；desktop webview 与 server tab 混开时的跨 runtime 复用；付费 MCP 文案 eval（本次未改 tool description）。

## ③ 踩坑记录

- 工作区初始在过期 `codeup-wip-snapshot`，且本机 Node 为 22；已从 `upstream/main` 新建分支，并安装 Node 26.14.0 / pnpm / 依赖。
- `vp check --fix` 误格式化了无关 marketing 文件，已 `git checkout -- apps/marketing` 还原。
- 全局 `vp` 与仓库 `vite-plus` 版本不一致，后续一律用 `node_modules/.bin`。
- Playwright Chromium 未预装，导致两条 ServerBrowser 用例失败；安装后全绿。
- `check:changed` 首次 knip worker OOM；提高 heap 后重跑通过。
- 若改 `preview_open` 描述会抬高 `agentContextBudget.json` 的 `mcpToolListJsonBytes`，已撤回文案改动。

## ④ 成功经验与复用建议

- 用户打开与 agent 打开不要共用同一套“建 tab”路径：用户复用放在 Manager，agent 复用放在 `preview_open`，内部 `openTab` 一律 `reuseExistingTab: false`。
- URL 比较复用现成 `normalizePreviewUrl`（trailing slash / 默认端口），不要另做一套。
- 所有权按既有 `agentCanActNow`：unclaimed 与本 agent 可复用；他人 agent 不接管。
- 复制当前 tab 必须显式 `reuseExistingTab: false`，否则同 URL 会被收成原 tab。
