# 2026-12-19 fork DMG / Windows NSIS 应用内更新

## ① 结论与交付

- 仓库：`qinyu/t3code`
- 基线：`pingdotgg/t3code` tag `v0.1.18-nightly.20261219.6465`（`a8462e77ff5899fe2606f53bb0723aa4a5eea732`）
- 分支：`feat/fork-dmg-updater`
- 功能提交：`c5f326c7dc5928ec7e2bfedaf383aa026bacfb5d`（macOS DMG）、`8a1bb4e1330df4917b9835c4d94492209627f1a9`（Windows x64 NSIS）
- 未改 `.github/workflows/*`，未向上游开 PR，未改 `codeup-source-control` / `codeup-wip-snapshot` / `codeup-source-control-upstream` / `feat/preview-reuse-same-url-tab`

实现要点：构建期注入 `T3CODE_FORK_UPDATE_REPO` 与 `T3CODE_FORK_RELEASE_TAG`；仅当二者有效、包内无 `app-update.yml`、且当前为 macOS arm64 或 Windows x64 打包应用时，走 fork 更新。复用现有 `DesktopUpdates` 状态机与 Sidebar/Settings 按钮。检查 `*-codeup` prerelease。下载与 GitHub API 请求全部走 Electron `net.fetch`，由 Chromium 自动遵循当前用户自己的系统代理；下载路径不读取、不写入、不硬编码任何代理地址或 `HTTP_PROXY` / `HTTPS_PROXY` / `ALL_PROXY` 一类环境变量。macOS 下载 arm64 DMG，Windows 按 `process.platform === "win32"` 与 x64 选择 NSIS `.exe`。两者都下载 `SHA256SUMS.txt` 并做 SHA-256 fail-closed 校验，同时要求 HTTPS 与 GitHub 域名白名单。

macOS：用户确认后拉起 detached helper，退出后原子替换当前 `T3 Code (Beta).app`。

Windows：仓内 `electron-updater` 的 `NsisUpdater.doInstall` 在静默升级时使用 argv `["--updated", "/S", "--force-run"]`，并可追加 `/D=<installDirectory>`。本仓 `apps/desktop/resources/installer.nsh` 在静默安装且未带 `--force-run` 时，仅当安装开始时应用仍在运行才会重新拉起。因此 fork 安装在用户确认后以 detached 方式 `spawn(installerPath, ["--updated", "/S", "--force-run", "/D=<当前 Beta 安装目录>"])`，参数全部走 argv，然后退出当前应用。`/D=` 固定为当前目录，避免 NSIS 按安装包内 `productName` 写到 `T3 Code (Nightly)` 或官方 `T3 Code`。运行中的目标必须是目录名与可执行文件名均为 `T3 Code (Beta)` 的打包安装；Nightly 与开发路径会被拒绝。未配置构建常量时保持上游原行为。

### daily-nightly-release.yml 需要新增的构建环境变量

macOS 与 Windows 共用同一对构建变量，须在对应打包命令之前注入，因为常量由 `apps/desktop/vite.config.ts` 打进 main 进程：

```yaml
T3CODE_FORK_UPDATE_REPO: qinyu/t3code
T3CODE_FORK_RELEASE_TAG: ${{ needs.check.outputs.fork_tag }}
```

macOS unsigned arm64 DMG（当前 daily workflow 已有的构建步骤）：

```bash
vp run dist:desktop:dmg:arm64
```

Windows x64 NSIS（需在 Windows runner 上执行；当前仓内脚本已提供该命令）：

```bash
vp run dist:desktop:win:x64
```

等价底层命令：

```bash
node scripts/build-desktop-artifact.ts --platform win --target nsis --arch x64
```

打包注意：

- 继续保持 `GITHUB_REPOSITORY` 与 `T3CODE_DESKTOP_UPDATE_REPOSITORY` 为空，这样不会生成官方 `app-update.yml`，fork 更新才会启用。
- 预发布 tag 必须以 `-codeup` 结尾。
- macOS 预发布需同时上传 **文件名含 `arm64` 的 DMG** 与 `SHA256SUMS.txt`（当前 workflow 已对 `release/*.dmg` 做 `shasum -a 256`）。
- Windows 预发布需同时上传 **文件名含 `x64` 的 NSIS `.exe`**（产物名模式为 `T3-Code-${version}-x64.exe`）以及覆盖该文件的 `SHA256SUMS.txt`。Windows runner 可用 `Get-FileHash -Algorithm SHA256` 生成 sums 行，格式与现有 `shasum -a 256` 输出一致：`<hex>  <filename>`。
- Windows NSIS 默认安装到 `%LOCALAPPDATA%\Programs\<productName>\`。`resolveDesktopProductName` 会把 nightly 版本打成 `T3 Code (Nightly)`。fork 的 Windows 包必须保持 `productName` 为 `T3 Code (Beta)`，与 `apps/desktop/package.json` 一致；否则安装守卫会拒绝当前进程，且新安装包会指向 Nightly 目录。
- 把功能提交 `c5f326c7dc5928ec7e2bfedaf383aa026bacfb5d` 与 `8a1bb4e1330df4917b9835c4d94492209627f1a9` cherry-pick 进每日构建。
- 应用内更新只替换名为 `T3 Code (Beta).app` 的当前 macOS 包，以及 `T3 Code (Beta)\T3 Code (Beta).exe` 的当前 Windows 安装。不得指向 `/Applications/T3 Code (Nightly).app` 或 Nightly / 官方 Windows 安装目录。
- 可选：若希望发行说明链接指向 fork，可另设 web 构建变量 `T3CODE_DESKTOP_UPDATE_REPOSITORY=qinyu/t3code`；这与 main 进程 fork 更新开关相互独立。

## ② 实跑验证与未覆盖边界

已跑：

- Node `v26.14.0`（基线 `engines.node`）
- `vp test run`：`forkDmgUpdate.test.ts`、`forkDmgUpdater.test.ts`、`DesktopUpdates.test.ts`、`DesktopRemoteUpdates.test.ts`（71 passed）
- `effect-tsgo vp check` 覆盖改动文件
- `vp run check:changed v0.1.18-nightly.20261219.6465`：format / check / knip / i18n / 邻近测试通过
- `apps/desktop` 上 `effect-tsgo tsrs --noEmit` 仍报基线已有诊断：`packages/shared/src/markdownLinks.ts(543,9) TS2367`（`inlineMath`），在未改动的 tag 上复现，与本改动无关

未覆盖：

- 未在真实 macOS 上跑 `hdiutil` / `ditto` / `xattr` / 系统代理下的 `Electron.net.fetch`
- 未在真实 Windows 上拉起 NSIS、未验证系统代理下的 `Electron.net.fetch`
- 未打 unsigned DMG 或 Windows NSIS，未做应用内下载安装端到端
- helper 的 120s 等待超时未做实时等待（脚本含超时且超时不改 `.app`；`bash -n` 与临时目录模拟替换/回滚已跑）
- 未验证 GitHub API 限流实网路径
- Linux VM 无法启动该 macOS `.app` 或 Windows 安装包

## ③ 踩坑记录

- 工作区初始在 `codeup-wip-snapshot`，Node 为 22；基线要求 Node 26.14.0，已切换。
- 全局 `vp` 会盖过仓库 `node_modules/.bin/vp`，导致 `@effect/vitest` 读到另一套 Vitest 实例并报 `Cannot read properties of undefined (reading 'config')`。测试与 `check:changed` 需把仓库 `node_modules/.bin` 放在 `PATH` 最前。
- `check:changed` 第一次 knip 因 worker heap OOM 失败；加大 heap 后重跑通过。
- 误跑未加 cache 的全仓 `vp run knip` 会扫到 `.repos` 并报大量基线 unused；以 `knip:check` 为准。
- 初版 `Effect.tryPromise` 把 `unknown` 放进错误通道，Effect lint 失败，已改为 `DesktopForkUpdateError`。
- `checkForkDmgUpdate` 若回退到 `process.platform` / `process.arch` 会触发 `t3code/no-global-process-runtime`；平台与架构改由 `DesktopEnvironment` 传入。

## ④ 成功经验与复用建议

- 无 `app-update.yml` 时不要调用 electron-updater，否则会出现 `Electron updater failed to check for updates on channel nightly.`
- 后台检查失败返回 `checked: true` 并写入可读 `message`，沿用现有 UI，避免 Settings/Sidebar 再弹 toast。
- helper 与 NSIS 启动参数只走 argv；macOS 替换失败先把 backup `mv` 回原路径。
- Windows 静默升级沿用仓内 `NsisUpdater` 的 `--updated` `/S` `--force-run`，并用末尾 `/D=` 钉住当前 Beta 目录。
- 后续 daily workflow 只需注入上述两个构建变量、在 Windows runner 上跑 `vp run dist:desktop:win:x64`，并 cherry-pick 功能 SHA，无需新依赖或第二套更新 UI。

模型与 harness：Auto（Cursor Cloud / Grok Build）。
