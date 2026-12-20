# Codeup 角标放大与显示名

日期：2026-12-20

## ① 结论与交付

两件事分开交付，都未合并，未改 `main`，未改 `PATCH_COMMITS`，未打发布包，未安装，未碰 Nightly 路径。

- 角标放大：分支 `cursor/codeup-icon-b53f`，产品提交 `c827c1cb7517bda6528cad86f271d4b236bbccc8`，PR https://github.com/qinyu/t3code/pull/9 ，base `cursor/fork-about-channel-b53f`。
- 显示名：分支 `cursor/codeup-display-name-b53f`，产品提交 `6ca73b8f3b0a8e3c81d805e42049028abd792d37`，PR https://github.com/qinyu/t3code/pull/10 ，叠在 PR 8 `cursor/codeup-update-identity-b53f` 之上。确认框文案只存在于 PR 8，所以不能直接从 About 基线改。

第一版角标没有直接交付，是因为当时为了让 16/32 也能看见，把小尺寸角标按最小高度放大，结果盖住了数字 3。随后把整套角标按比例缩小，PR 9 里留下的是较小的胶囊。这次重新放大 1024 和 128，角标仍在右下角，底图仍是 Nightly，并且没有盖住 3。16/32 仍可简化，没有为了极小尺寸把 Dock 尺寸做小。

相对放大前的 PR 9：

- mac 1024：约 202×73 变为 337×119，高度约增加 63%。
- universal 1024：约 222×81 变为 352×125，高度约增加 54%。
- mac 128：约 25×9 变为 42×14。目检能读出 Codeup，且没有盖住 3。
- universal 128：约 28×10 变为 57×21。目检能读出 Codeup。

`-codeup` 构建的用户可见名字改为 `T3 Code (Codeup)`，stage label 为 `Codeup`。macOS `.app` 文件名、可执行相关打包名、Windows 安装目录和 exe、`productName`、bundle ID `com.t3tools.t3code`、用户数据目录 `t3code-v2`、更新器允许替换的包名仍是 `T3 Code (Beta)`。Nightly 和官方非 fork 构建的名字不变。

精简：角标只重生 `assets/codeup`，没有新增生成脚本。显示名复用现有 `stageLabel` / `displayName`，只补 `Codeup` 和 macOS `CFBundleDisplayName`。放大提交 9 个二进制文件，行数不变。显示名产品提交 19 个文件，+154 / -51。

## ② 实跑验证与未覆盖边界

- 角标：`scripts/codeup-icon-assets.test.ts` 通过。`vp run check:changed origin/cursor/fork-about-channel-b53f` 通过。目检了 1024 和 128。`assets/nightly` 和 `assets/prod` 未改。
- 显示名：`DesktopEnvironment.test.ts`、`build-desktop-artifact.test.ts`、`desktopUpdate.logic.test.ts`、`forkDmgUpdate.test.ts` 通过。`vp run check:changed origin/cursor/codeup-update-identity-b53f` 通过。`productName` 仍是 `T3 Code (Beta)`，更新器仍只替换 Beta 包名。
- `PATCH_COMMITS` 分支头仍是 `7130079ed5e6c5cc15de4ffae43f5c4e7c500e2b`。在 `67ee179b5bcfe8d8110bb62283f41c4f1304204d`（此前核对过的 `v0.1.18-nightly.20261220.6504`）上先 cherry-pick 当前补丁列表。角标放大提交要先有 PR 9 的 `a947da154f453c0504b9279bbccd02fb55d94d63`。显示名提交要先有 PR 8 的 `a49893c7a20ba523549814d592fefa43f079a0fb`。按这个顺序可以干净叠上。单独 cherry-pick 放大提交或显示名提交会冲突。总结提交不进入日建。
- 本机没有 `sips` / `iconutil`，没有生成 `.icns`。没有打安装包，没有在已安装的 `T3 Code (Beta).app` 里验证 Dock 名称。Windows 开始菜单快捷方式仍跟 `productName`，显示为 `T3 Code (Beta)`；窗口标题和关于页走运行时显示名。fork 远端没有这个 nightly tag，cherry-pick 用的是本地已有的 `67ee179b5b`。

## ③ 踩坑记录

- `gt generate` 会重排全部语言目录。已恢复目录，只替换确认框的两个 key 和 `T3 Code (Codeup)` 文案。`i18n-check` 通过。
- 全局 `vp` 落在 Node 26 的安装上时，桌面 `@effect/vitest` 套件会在 `describe` 处报 `reading 'config'`。改用仓库内 `node_modules/.bin/vp` 和 Node 24 后，同一批测试通过。
- 打包测试里直接改 `process.env` 会触发 `effecttsgo/process-env-in-effect`。测试改为显式传入 fork tag，并用当前构建配置核对 `CFBundleDisplayName` 与显示名函数一致。
- PR 9 描述里的前后对比图未能挂到 GitHub，路径只对本次运行可见。评审请直接看提交里的 `assets/codeup` 文件。

## ④ 成功经验与复用建议

- 放大角标时先量数字 3 的底边，再定胶囊顶边。碰到 3 就改位置、间距或比例，不要把 1024/128 缩回去。
- 用户可见名字和安装身份要分开。Dock 用 `CFBundleDisplayName` 和运行时 `displayName`。`productName`、`.app` 名、exe 名、更新器目标继续用 `T3 Code (Beta)`。
- 日建若要同时带上这两项，顺序是：当前 `PATCH_COMMITS`，然后 PR 9 产品提交、角标放大提交、PR 8 产品提交、显示名提交。不要把 `docs/cloud-summaries` 的总结提交放进日建。
