# 2026-12-20 关于页自有渠道、fork 更新与 Windows 精简包

关于页不再提供 Stable / Nightly 切换。Codeup 构建展示 `qinyu/t3code` 的 `*-codeup` 预发布渠道。只要构建烘焙了自有仓库和 tag，Mac arm64 与 Windows x64 的手动检查和自动检查都走现有 DMG / NSIS 更新，不再因为包内 `app-update.yml` 退回 electron-updater 去拉官方 `latest-mac.yml`。

已安装的 0.1.17 仍走 electron-updater。`app-update.yml` 是构建时由 electron-builder 根据 git remote 写进去的，不是安装后改写。下一份预发布需要同时带上它实际会拉的清单和 zip，并把桌面版本提升到高于 0.1.17 的稳定版本号，这样旧客户端才能升上来。升上来之后，fork 检查和是否提供更新都按烘焙的 release tag 比较，而不是按应用版本号。稳定版本号 `0.1.18` 会把后续 `0.1.18-nightly.*` 判成更旧。

Windows 任务失败 `315 > 80`：官方 Windows 包在 Linux 上交叉编译，会跳过编译缓存，payload 为 71 个文件。每日任务在 `windows-latest` 上能运行打包后的应用，afterPack 会写出 `resources/server-compile-cache`。官方包 71 个文件加上这份缓存后超过 80。上限保持 80。Windows 目标不再生成这份缓存，与官方已发布的精简 payload 对齐。

相对 `feat/fork-dmg-updater`，代码提交为 28 个文件，+351 / -30。总结单独提交，不进入每日 cherry-pick，避免和 Codeup 分支的同名总结冲突。没有安装本机应用，也没有改 Nightly。

验证：fork 更新、关于页区块隐藏 Update track、以及 Windows 缓存跳过的聚焦测试通过。官方 Windows payload 校验为 71 个文件；再放入 243 个缓存文件后变为 314，超过 80。`vp run check:changed origin/feat/fork-dmg-updater` 的格式、lint、knip、i18n 此前通过；`scripts/lib/server-compile-cache.test.ts` 里原有的 “Ambiguous bundled CLI entry” 用例在本机 Node 26 上失败，基线同样失败，原因是 `Cannot enable release compile cache`。

Composer，Grok Build
