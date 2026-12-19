# 2026-12-19 fork DMG 应用内更新

## ① 结论与交付

- 仓库：`qinyu/t3code`
- 基线：`pingdotgg/t3code` tag `v0.1.18-nightly.20261219.6465`（`a8462e77ff5899fe2606f53bb0723aa4a5eea732`）
- 分支：`feat/fork-dmg-updater`
- 功能提交：`c5f326c7dc5928ec7e2bfedaf383aa026bacfb5d`
- 未改 `.github/workflows/*`，未向上游开 PR，未改 `codeup-source-control` / `codeup-wip-snapshot` / `codeup-source-control-upstream` / `feat/preview-reuse-same-url-tab`

实现要点：构建期注入 `T3CODE_FORK_UPDATE_REPO` 与 `T3CODE_FORK_RELEASE_TAG`；仅当二者有效、包内无 `app-update.yml`、且当前为 macOS arm64 打包应用时，走 fork 更新。复用现有 `DesktopUpdates` 状态机与 Sidebar/Settings 按钮。检查 `*-codeup` prerelease，用 Electron `net.fetch` 下载 arm64 DMG 与 `SHA256SUMS.txt`，SHA-256 fail-closed，用户确认后拉起 detached helper，退出后原子替换当前 `T3 Code (Beta).app`。未配置构建常量时保持上游原行为。

### daily-nightly-release.yml 需要新增的构建环境变量

在 **Build unsigned arm64 DMG** 步骤加入（须在 `vp run dist:desktop:dmg:arm64` / `vp run build:desktop` 之前，因为常量由 `apps/desktop/vite.config.ts` 打进 main 进程）：

```yaml
T3CODE_FORK_UPDATE_REPO: qinyu/t3code
T3CODE_FORK_RELEASE_TAG: ${{ needs.check.outputs.fork_tag }}
```

打包注意：

- 继续保持 `GITHUB_REPOSITORY` 与 `T3CODE_DESKTOP_UPDATE_REPOSITORY` 为空，这样不会生成官方 `app-update.yml`，fork 更新才会启用。
- 预发布 tag 必须以 `-codeup` 结尾，并同时上传 **文件名含 `arm64` 的 DMG** 与 `SHA256SUMS.txt`（当前 workflow 已对 `release/*.dmg` 做 `shasum -a 256`）。
- 把功能提交 `c5f326c7dc5928ec7e2bfedaf383aa026bacfb5d` cherry-pick 进每日构建。
- 应用内更新只替换名为 `T3 Code (Beta).app` 的当前包。若 nightly 版本仍被 `resolveDesktopProductName` 打成 `T3 Code (Nightly).app`，安装守卫会拒绝执行；fork 包必须保持 Beta 包名，且不得指向 `/Applications/T3 Code (Nightly).app`。
- 可选：若希望发行说明链接指向 fork，可另设 web 构建变量 `T3CODE_DESKTOP_UPDATE_REPOSITORY=qinyu/t3code`；这与 main 进程 fork 更新开关相互独立。

## ② 实跑验证与未覆盖边界

已跑：

- Node `v26.14.0`（基线 `engines.node`）
- `vp test run`：`forkDmgUpdate.test.ts`、`forkDmgUpdater.test.ts`、`DesktopUpdates.test.ts`、`DesktopRemoteUpdates.test.ts`（64 passed）
- `effect-tsgo vp check` 覆盖改动文件
- `vp run check:changed v0.1.18-nightly.20261219.6465`：format / check / knip / i18n / 邻近测试通过
- `apps/desktop` 上 `effect-tsgo tsrs --noEmit` 仍报基线已有诊断：`packages/shared/src/markdownLinks.ts(543,9) TS2367`（`inlineMath`），在未改动的 tag 上复现，与本改动无关

未覆盖：

- 未在真实 macOS 上跑 `hdiutil` / `ditto` / `xattr` / 系统代理下的 `Electron.net.fetch`
- 未打 unsigned DMG，未做应用内下载安装端到端
- helper 的 120s 等待超时未做实时等待（脚本含超时且超时不改 `.app`；`bash -n` 与临时目录模拟替换/回滚已跑）
- 未验证 GitHub API 限流实网路径
- Linux VM 无法启动该 macOS `.app`

## ③ 踩坑记录

- 工作区初始在 `codeup-wip-snapshot`，Node 为 22；基线要求 Node 26.14.0，已切换。
- 全局 `vp test` 未带上包内 `@effect/vitest` 配置时，`DesktopUpdates.test.ts` 会报 `Cannot read properties of undefined (reading 'config')`；改用仓库 `node_modules/.bin` 后原有 34 个用例通过。
- `check:changed` 第一次 knip 因 worker heap OOM 失败；加大 heap 后重跑通过。
- 误跑未加 cache 的全仓 `vp run knip` 会扫到 `.repos` 并报大量基线 unused；以 `knip:check` 为准。
- 初版 `Effect.tryPromise` 把 `unknown` 放进错误通道，Effect lint 失败，已改为 `DesktopForkUpdateError`。

## ④ 成功经验与复用建议

- 无 `app-update.yml` 时不要调用 electron-updater，否则会出现 `Electron updater failed to check for updates on channel nightly.`
- 后台检查失败返回 `checked: true` 并写入可读 `message`，沿用现有 UI，避免 Settings/Sidebar 再弹 toast。
- helper 参数只走 argv；替换失败先把 backup `mv` 回原路径。
- 后续 daily workflow 只需注入上述两个构建变量并 cherry-pick 功能 SHA，无需新依赖或第二套更新 UI。

模型与 harness：Auto（Cursor Cloud / Grok Build）。
