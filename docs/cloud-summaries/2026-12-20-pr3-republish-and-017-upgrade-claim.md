# 2026-12-20 同 tag 空资产重发和 0.1.17 升级说明

PR 3 的同 tag 重发原先直接 `gh release download`。已有 pre-release 但没有匹配的 dmg、exe、zip、blockmap 或 yml 时，命令以 `no assets match the file pattern` 或没有资产失败，`set -e` 会在上传本次产物之前停住。现在先列出资产名。没有匹配项就只用本次新产物。已经匹配到资产后，下载失败仍然失败。Mac 的 DMG、zip、`latest-mac.yml` 和 Windows 的 x64 exe、`latest.yml` 必填检查保留，`--prerelease` 保留。

`docs/cloud-summaries/2026-12-20-fork-settle-update-merge.md` 不再写已安装的 0.1.17 会自动收到这次发布。版本 `0.1.17` 走默认 `latest` 通道，该通道不接受 pre-release。`qinyu/t3code` 的 `/releases/latest` 当前返回 404。第一个可用版本需要手动安装；之后的 fork 更新走已烘入的 fork 通道。

`PATCH_COMMITS` 未改。没有触发每日发布，没有合并 PR，没有推 `main`。

## 验证

- 发布步骤抽出后 `bash -n` 通过。
- 资产名判断：空列表、只有 `SHA256SUMS.txt`、无关文件名为不下载；dmg、yml、blockmap 和当前 `v0.1.18-nightly.20261219.6491-codeup` 的资产为下载。
- 对只有 DMG 的 `v0.1.18-nightly.20261219.6465-codeup` 按 `*.exe` 下载，退出码为 1。
- `vp run check:changed origin/main` 通过。

工作流净增 14 行。被改正的总结仍是 9 行。

Composer，Grok Build
