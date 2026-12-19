# 2026-12-20 点击链接时按悬浮框决定预览位置

## ① 结论与交付

点击聊天链接、`useOpenLink` 或终端链接打开预览时：当前线程的宿主已经有浏览器悬浮框，就把悬浮框切到这次打开或复用的 tab，不打开侧边栏；没有浏览器悬浮框时，仍打开侧边栏。相同 URL 继续由现有复用逻辑决定 tab。

- 基线：`feat/preview-reuse-same-url-tab` @ `14dbf7bbe6e9f7e01b74bb680aa5c3870315afdb`
- 特性分支：`cursor/preview-float-vs-sidebar-b53f`
- 修复提交：`9e4a5080b273bf151a945961b0b34edbda679af3`
- PR：https://github.com/qinyu/t3code/pull/4 （对着 `feat/preview-reuse-same-url-tab`，未合并）
- 共用入口：`revealClickedPreviewTab`，经 `rightPanelHostRef` 看宿主线程。设备悬浮框不算浏览器悬浮框，仍打开侧边栏。
- 未改：显式新建标签、用户主动点侧边栏、agent reveal、关闭侧边栏时自动浮出、端口打开、settle、紫色 merged 图标、Codeup merge 规则、更新渠道。

统计（相对基线）：6 files，+215 / -4。行数：`showPreviewPopup.ts` 32，`openFileInPreview.ts` 172，`openTerminalLinkInPreview.ts` 88，`openPreviewSession.test.ts` 290，`openTerminalLinkInPreview.test.ts` 89，本总结 33。

## ② 实跑验证与未覆盖边界

- `vp test run`：`openPreviewSession.test.ts`、`openTerminalLinkInPreview.test.ts`、`agentOpenedPreviews.test.ts`，3 files，40 tests 通过。
- `vp run check:changed origin/feat/preview-reuse-same-url-tab`：format、check、knip、i18n、test、react compiler 通过。
- 在 `v0.1.18-nightly.20261219.6491` 上按当前 `PATCH_COMMITS` 顺序 cherry-pick，再应用 `9e4a5080b273bf151a945961b0b34edbda679af3`，成功。
- 未覆盖：应用内 Browser 面板工具在这个环境不可用，没有做点击链接的界面实测；没有跑完整桌面打包。

## ③ 踩坑记录

- 复用补丁只决定是否新开 tab，不决定浮窗还是侧边栏。链接和终端打开成功后原先都调用 `openBrowser`，侧边栏显示同一 tab 时会收掉已有悬浮框。
- `check:changed` 第一次因两个测试文件格式失败，格式化后通过。
- 这个环境没有可用的 `preview_*` Browser 面板工具，界面点击没有实测。

## ④ 成功经验与复用建议

点击打开预览的展示位置收在一个 helper 里，聊天链接和终端链接共用。判断悬浮框看宿主线程，侧边栏子聊天才能刷到宿主上的浮窗。日常发布追加完整 40 位 SHA，并先在 6491 上按整栈 cherry-pick 验证。

Composer，Grok Build
