# 2026-12-20 每日构建接入合并、自有渠道和 Windows 包

每日工作流继续 cherry-pick 既有补丁，并追加 Codeup 提交 `30b8b9ac3c2a8271559b17adf8b0475017ba9e05` 与 fork 更新提交 `b90c6c319a577d8e5200af6fe94868bd1416dde4`。完整 SHA 会单独 fetch，深度为 2。构建环境仍把 `GITHUB_REPOSITORY` 和 `T3CODE_DESKTOP_UPDATE_REPOSITORY` 置空。上一次 Mac 作业在同样环境下已经产出 zip、blockmap 和 `latest-mac.yml`，所以这次没有改成非空发布仓库。

Mac 暂存必须同时有 DMG、zip 和 `latest-mac.yml`，缺一个就失败。Windows 暂存必须同时有带 `x64` 的 exe 和 `latest.yml`。blockmap 有则保留。发布任务对成功的平台再检查这些文件。更新已有预发布时，会先下载该 release 上已有的安装包和清单，再和本次产物合并后重写 `SHA256SUMS.txt`，避免一个平台失败时删掉另一平台的校验项。

桌面版本仍取上游 nightly tag 去掉 `-nightly.*` 之后的稳定版本，便于已安装的 0.1.17 升上来。没有触发真实的每日发布，也没有合并 PR。

Composer，Grok Build
