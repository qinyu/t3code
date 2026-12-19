# 2026-12-20 点击链接时按悬浮框决定预览位置

点击聊天链接、`useOpenLink` 或终端链接打开预览时，如果当前线程的宿主已经有浏览器悬浮框，就把悬浮框切到这次打开或复用的 tab，不再打开侧边栏。没有浏览器悬浮框时，仍打开侧边栏。相同 URL 继续由现有复用逻辑决定 tab，这次只改展示位置。

侧边栏宿主用 `rightPanelHostRef`。侧边栏里主动打开、显式新建标签、agent reveal，以及关闭侧边栏时自动浮出，保持原行为。

## 验证

- `openPreviewSession.test.ts`、`openTerminalLinkInPreview.test.ts`、`agentOpenedPreviews.test.ts` 共 40 个测试通过。
- `vp run check:changed origin/feat/preview-reuse-same-url-tab` 通过。
- 应用内 Browser 面板工具在这个环境里不可用，没有做点击链接的界面实测。

Composer，Grok Build
