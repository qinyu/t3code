# Preview 桌面端同 URL 复用与重定向修复

基线：`origin/feat/preview-reuse-same-url-tab` @ `58a6c461cee80bf8815f45a3153ec2297b69278e`  
分支：`feat/preview-reuse-same-url-tab`（新增提交推回 `origin`，未改写原提交，未向上游开 PR）

## ① 结论与交付

Electron 桌面端再次打开同一个会 302 到登录页的链接时，会复用并激活已有 Preview tab，而不会再开第二个登录页。`reuseExistingTab: false` 仍强制新开。跨线程、不同活跃 `automationOwner` 的 tab 不会被接管。

交付：`origin/feat/preview-reuse-same-url-tab` 上的新增提交。

实现要点：

- 桌面端 `apps/desktop/src/preview/Manager.ts` 补上与服务端相同的同 URL 复用：同线程默认激活已有匹配 tab。
- 匹配助手抽到 `@t3tools/shared/preview`（`previewOpenUrlMatches`、`previewReuseBlockedByOwner`），桌面端与服务端共用。
- 桌面端与服务端 session 记录规范化 `requestedUrl`。跳转后 `navStatus.url` 变成登录页时，再次打开最初 URL 仍能命中原 tab。
- 用户在地址栏导航到新地址时更新 `requestedUrl`；页面自身跳转不改它。桌面状态上报把 `requestedUrl` 带回服务端。
- `ServerBrowser` 的同 URL 复用同样比对当前 URL 与 `requestedUrl`。

## ② 实跑验证与未覆盖边界

已跑通：

- 先写服务端重定向用例，确认基线会新开 tab（`tab_2` ≠ `tab_1`），再修匹配逻辑。
- `vp test run`：`packages/shared/src/preview.test.ts`、`apps/server/src/preview/Manager.test.ts`、`apps/desktop/src/preview/Manager.test.ts`、`apps/web/src/components/preview/usePreviewBridge.test.ts`，以及 `ServerBrowser` 同 URL 复用用例。
- 受影响包 `effect-tsgo tsrs --noEmit`：`packages/shared`、`packages/contracts`、`apps/server`、`apps/web` 通过。`apps/desktop` 仅剩基线已有的 `packages/shared/src/markdownLinks.ts` 诊断，与本次改动无关。
- `vp run check:changed upstream/main`（Node 26.14.0）。

覆盖：同 URL 复用并 reveal、重定向后再开原 URL 复用同一 tab、`reuseExistingTab: false` 强制新开、不同 URL 新开、跨线程不复用、不同活跃 `automationOwner` 不劫持、地址栏导航后更新 `requestedUrl`。

未覆盖：真实 Electron 窗口里连点 Codeup MR 链接的端到端 UI；付费 MCP 文案 eval（本次未改 tool description）。

## ③ 踩坑记录

- 工作区初始在 `codeup-wip-snapshot`，且默认 Node 为 22；已检出 `58a6c461ce`，并安装 Node 26.14.0 与依赖。
- Electron 打开 tab 的身份仍由服务端 `preview.open` 分配；只改桌面 `createTab` 不够，服务端匹配也必须认 `requestedUrl`，否则跳转后仍会发新 tabId。
- Playwright Chromium 未预装时，`check:changed` 会误伤两条 ServerBrowser 用例；安装后重跑。
- `exactOptionalPropertyTypes` 下不能把 `string | undefined` 写进可选字段，匹配参数需按有无值展开。

## ④ 成功经验与复用建议

- 同 URL 复用不要只比当前页 URL：登录跳转后当前页已经不是用户点的那个地址。
- `requestedUrl` 只在显式 open / 地址栏 navigate 时更新；`did-navigate` 一类页面跳转保持原值。
- 桌面端与服务端共用纯匹配函数，避免两端规则漂移。
- 内部建 tab 继续传 `reuseExistingTab: false`，避免复制 tab 被收成原 tab。
