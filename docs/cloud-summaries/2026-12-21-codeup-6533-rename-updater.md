# 2026-12-21 Codeup 6533 改名与升级修复

下一份 Codeup 构建基于上游 nightly `v0.1.18-nightly.20261220.6533`（`5ee2fad260e5ab976675584034300936e236bd93`）。Codeup 构建的文件名和展示名改为 `T3 Code (Codeup)`。新 helper 用 `diskutil` 挂载 DMG，并在失败后重新打开仍在磁盘上的应用。已安装的旧版仍要先手动换成这份新构建；这次修的是新构建自己的后续升级。

## ① 结论与交付

| 分支                                    | 父提交                                     | SHA                                        |
| --------------------------------------- | ------------------------------------------ | ------------------------------------------ |
| `cursor/group-codeup-6533-b53f`         | `5ee2fad260e5ab976675584034300936e236bd93` | `b0a9172c456ade244342011f4106fd3cadf60e3b` |
| `cursor/group-preview-6533-b53f`        | `b0a9172c456ade244342011f4106fd3cadf60e3b` | `87e4e5683df43427ad727f4b9b15090367e599a8` |
| `cursor/group-desktop-codeup-6533-b53f` | `87e4e5683df43427ad727f4b9b15090367e599a8` | `85a39ea5127c1c9f5b4a9ff7c793a60982257370` |

6517 发布仍使用的旧分支没有改写：

- `cursor/group-codeup-b53f` 仍是 `4a6897b378be9da48a2666a485b1559eba14c046`
- `cursor/group-preview-b53f` 仍是 `18411779f8185dddacd109ee38be607f999aca52`
- `cursor/group-desktop-codeup-b53f` 仍是 `ffd9317152c7e60f0dd644988ba2a5b96d694003`

日建 workflow PR：https://github.com/qinyu/t3code/pull/14 ，分支 `cursor/daily-patches-6533-b53f`，提交 `29f11615d3bd0cdc2a7012a6f7555ca3b2ad291c`。只改了 `PATCH_BRANCHES` 和 `PATCH_COMMITS`。未合并，未触发 daily release。

Codeup 组在 6533 上 cherry-pick 时，11 个 i18n 文件末尾冲突。上游新 key `8d152cc8a5489b5d` 和 Codeup 审批文案都保留了。

命名：

- Codeup 构建的 macOS `productName`、`.app`、`CFBundleName`、`CFBundleDisplayName` 为 `T3 Code (Codeup)`
- Windows 产品名和 exe 为 `T3 Code (Codeup)` / `T3 Code (Codeup).exe`
- bundle ID 仍是 `com.t3tools.t3code`，用户数据目录仍是 `t3code-v2`
- 官方非 fork 构建和 Nightly 名称不变
- 更新器只接受 Codeup bundle，继续拒绝 Nightly

升级 helper：

- 挂载改为 `diskutil image attach --readOnly --nobrowse --mountPoint`
- 启动时进入独立 session，并忽略 SIGHUP
- 替换前等待目标 bundle 下的进程退出
- 挂载失败最多试 3 次并写日志
- 旧应用已经退出后，失败会重新 `open` 当前仍在的 app
- 成功后打开 `T3 Code (Codeup).app` 并写 `installed`

精简：三组仍各保留一个提交，命名和升级修复收进 desktop 组。没有为了压行改实现。desktop 组相对 preview 为 55 个文件，+2452/-58。

本总结提交在 desktop 分支的补丁提交之后，不进入 `PATCH_COMMITS`。

## ② 实跑验证与未覆盖边界

- 在干净的 6533 上按 Codeup、preview、desktop 顺序 `cherry-pick -x`，三步都成功，无冲突。cherry-pick 后的树与 desktop 分支补丁提交一致。
- 相关测试通过：fork 更新目标、helper 替换/挂载失败重开/拒绝 Nightly/等待 bundle 进程、显示名、构建产物的 macOS 与 Windows 名称。
- `check:changed` 的 format、lint、knip、i18n 通过。
- `scripts/lib/server-compile-cache.test.ts` 仍有 1 个失败：当前环境无法启用 release compile cache。这与上次 6517 验证时相同。
- 这台机器是 Linux，没有真实 macOS DMG 挂载。helper 测试使用对得上 `diskutil` 调用的假命令。
- 未安装到 `/Applications`，未跑 Nightly，未触发 daily release，未做完整签名构建。
- 已装旧版的机器第一次换成 Codeup 文件名，仍需退出后手动安装。

## ③ 踩坑记录

- 上游 6533 tag 不在 fork 远端，要从 `pingdotgg/t3code` 拉取。
- 6517 的 Codeup 提交直接打到 6533 时，i18n 末尾冲突。两边的 key 都要留下。
- 构建测试里直接在 Effect 中读写 `process.env` 会被 `effecttsgo/process-env-in-effect` 拒绝。
- `hdiutil attach` 在现场失败时，应用已经退出，旧 helper 没有重新打开应用。

## ④ 成功经验与复用建议

- daily 的 `git fetch --depth=2` 要求每颗补丁的父提交就是 6533 或前一颗 `PATCH_COMMITS`。这次三颗提交连成一条链。
- 新补丁分支与仍在给 6517 发布用的旧分支分开。
- 后续 nightly 若再改 i18n 文件末尾，按同样方式同时保留上游 key 和 Codeup key。
- 旧 helper 修不好已经装上的版本。用户装上这份新构建之后，后续应用内升级才走新的 `diskutil` helper。
