# 2026-12-20 对话点击本地 HTML 默认打开浏览器预览

## ① 结论与交付

对话里主点击本地 `.html` / `.htm` 文件芯片时，默认打开集成浏览器预览。有浏览器悬浮框时沿用上一笔规则刷新悬浮框，没有才开侧边栏。相同资源继续复用已有 tab。源码仍可从右键菜单或文件面板打开。带修饰键打开编辑器的行为不变。普通代码、Markdown、图片和 PDF 的主点击保持现状。浏览器不可用时，HTML 仍回退到原来的文件面板。

- 基线：`cursor/preview-float-vs-sidebar-b53f` @ `01077d3719dd84a78f6ef68f4cdbffdb9b81c18a`
- 特性分支：`cursor/html-click-opens-browser-b53f`
- 修复提交：`5049e3af43a4523bb4fb2130314d22201d2ea471`
- PDF 与 HTML 共用 `onOpenInBrowser`，但主点击开关已按扩展名拆开，PDF 没有一起改。
- 未改：settle、紫色 merged 图标、Codeup merge、更新渠道。移动端文件芯片不走这条 web 主点击，这次没有改。

统计（相对基线，不含本总结）：3 files，+65 / -1。行数：`MarkdownFileLink.logic.ts` 67，`MarkdownFileLink.tsx` 526，`MarkdownFileLink.logic.test.ts` 59。

## ② 实跑验证与未覆盖边界

- `MarkdownFileLink.logic.test.ts`：5 tests 通过。覆盖 HTML/HTM 主点击走浏览器、源码文件仍走文件面板、PDF 不变、浏览器不可用时回退。
- `openPreviewSession.test.ts`、`openTerminalLinkInPreview.test.ts`：11 tests 通过，确认上一笔悬浮框规则仍在。
- `vp run check:changed 01077d3719dd84a78f6ef68f4cdbffdb9b81c18a`：format、check、knip、i18n、test、react compiler 通过。
- 未覆盖：应用内 Browser 面板工具不可用，没有做对话里点击 HTML 的界面实测。没有跑完整桌面打包。

## ③ 踩坑记录

- 原先 `shouldUseMarkdownFileBrowserPrimaryAction` 只在浏览器是唯一可用动作时为真。本地 HTML 通常能在侧边栏打开，所以主点击落到文件面板源码。
- `onOpenInBrowser` 同时给了 HTML 和 PDF。如果只把“能开浏览器”当成主点击条件，PDF 也会改掉。这次用 `.html` / `.htm` 后缀单独判断。
- 这个环境没有可用的 `preview_*` Browser 面板工具。

## ④ 成功经验与复用建议

主点击决策留在 `shouldUseMarkdownFileBrowserPrimaryAction`。浏览器打开仍走已有的 `onOpenInBrowser` -> `openFileInPreview`，因此自动带上悬浮框刷新和 same-URL 复用。PDF 要改主点击时，再单独放宽这个判断。

Composer，Grok Build
