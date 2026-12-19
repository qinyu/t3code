# 2026-12-20 每日构建接入合并、自有渠道和 Windows 包

每日工作流继续 cherry-pick 既有补丁，并追加 Codeup `no-fast-forward` 提交 `cf93e044354e0f0cefeea3d5ee78be5270be465c` 与 fork 更新提交 `b90c6c319a577d8e5200af6fe94868bd1416dde4`。完整 SHA 会单独 fetch，深度为 2，这样 cherry-pick 能拿到父提交。短 SHA 仍由补丁分支的浅 fetch 提供。

构建时把桌面版本设成上游 nightly tag 去掉 `-nightly.*` 之后的稳定版本，例如 `v0.1.18-nightly.20261219.6478` 变成 `0.1.18`。这样已安装的 0.1.17 在 latest 通道上能看到更高版本。预发布同时上传 DMG、NSIS、zip、blockmap 和 `latest-mac.yml` / `latest.yml`，并写入覆盖这些文件的 `SHA256SUMS.txt`。Windows 产物名需要包含 `x64`。

已在 `v0.1.18-nightly.20261219.6478` 上按上述顺序 cherry-pick 成功。Windows NSIS 能否在每日 runner 上产出，要等这份工作流进入 `main` 之后才能跑到。没有合并 PR，也没有安装本机应用。

Composer，Grok Build
