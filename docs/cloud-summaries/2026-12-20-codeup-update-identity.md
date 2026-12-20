# 2026-12-20 -codeup 版本身份显示

## 结论与交付

分支 `cursor/codeup-update-identity-b53f`，基线 `cursor/fork-about-channel-b53f`（`f048a6fb9e91942ccffb8d8e2074834f2cdb9008`）。产品提交 `a49893c7a20ba523549814d592fefa43f079a0fb`。未改 `main`，未合并 PR，未改日建工作流和 `PATCH_COMMITS`，未构建发布包，未安装应用。

`-codeup` 构建的用户可见当前版本和可更新版本改为完整发布标签，例如 `v0.1.18-nightly.20261219.6491-codeup` 和 `v0.1.18-nightly.20261220.6504-codeup`。安装确认框写出 `T3 Code (Beta)`，并同时显示当前版本和目标版本。About 页继续显示烘焙的仓库和标签。内部比较仍用去掉 `v` 和 `-codeup` 的版本，仍只接受 `-codeup` 预发布，仍拒绝替换 Nightly。官方非 fork 构建的版本文案保持原样。

产品提交 27 个文件，+324 / -45。总结单独提交，不进入每日 cherry-pick。

## 实跑验证与未覆盖边界

已核对 `cursor/daily-patch-commits-b53f` 头 `7130079ed5e6c5cc15de4ffae43f5c4e7c500e2b`，`PATCH_COMMITS` 仍是既有 15 个 SHA。上游最新 nightly 是 `v0.1.18-nightly.20261220.6504`（`67ee179b5bcfe8d8110bb62283f41c4f1304204d`）。

`vp test` 覆盖 `forkAbout`、`desktopUpdate.logic`、`forkDmgUpdate`、About 版本浏览器测试。`vp run check:changed origin/cursor/fork-about-channel-b53f` 的格式、lint、类型、knip、i18n 和变更旁测试通过。产品提交已按顺序打在 6504 加当前 `PATCH_COMMITS` 之后，cherry-pick 成功。

`DesktopApplicationMenu.test.ts` 在这条 About 基线上本来就因 `Cannot read properties of undefined (reading 'config')` 无法加载，改动前后相同，未把它算作本次回归。没有在真实已安装的 T3 Code (Beta) 里点安装确认框，也没有装新包。开发态默认没有烘焙 `-codeup` 标签，完整桌面更新流程未在本机安装包上复现。

## 踩坑记录

当前工作区原先停在不含 fork updater 的分支，修复必须从含 About 和 updater 的 `cursor/fork-about-channel-b53f` 开分支。`vp run i18n:generate` 会把全部语言目录重排，已恢复目录并只补两条确认框文案。菜单测试若直接导入 `forkDmgUpdater` 会拉进 Electron 网络模块，因此烘焙标签读取放到了不含 Electron 的 `forkDmgUpdate.ts`。

## 成功经验与复用建议

显示用完整标签，比较继续用剥离值。当前应用版本只有 `0.1.18`，无法从版本号还原 nightly，当前身份应读烘焙的 `-codeup` 标签。官方构建在没有该标签时保持原字符串。日建稍后只需把产品提交追加进 `PATCH_COMMITS`，不要带上这份总结。

Composer，Grok Build
