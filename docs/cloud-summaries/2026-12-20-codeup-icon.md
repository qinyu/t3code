# 2026-12-20 -codeup 应用图标

## 结论与交付

分支 `cursor/codeup-icon-b53f`，基线 `cursor/fork-about-channel-b53f`（`f048a6fb9e91942ccffb8d8e2074834f2cdb9008`）。产品提交 `a947da154f453c0504b9279bbccd02fb55d94d63`。未改 `main`，未合并 PR，未改 `PATCH_COMMITS`，未打发布包，未安装应用，未改 Nightly 安装路径，未改应用名和 Bundle ID。版本号显示仍由 PR 8 处理。

日建把桌面版本收成 `0.1.18`，原先会落到黑底稳定版图标。现在只要 `T3CODE_FORK_RELEASE_TAG` 以 `-codeup` 结尾，macOS、Linux、Windows 图标和打进桌面包的网页图标都改用 Nightly 底图，并在右下角加深色胶囊白字 `Codeup`。官方 Nightly 和稳定版的图标选择不变。

产品提交的文本改动是 4 个文件，+75 / -3，另加 9 个 `assets/codeup` 图标文件。总结单独提交，不进入每日 cherry-pick。

## 实跑验证与未覆盖边界

已核对 `cursor/daily-patch-commits-b53f` 头 `7130079ed5e6c5cc15de4ffae43f5c4e7c500e2b`。产品提交已按顺序打在 `v0.1.18-nightly.20261220.6504` 加当前 `PATCH_COMMITS` 之后，cherry-pick 成功。

`scripts/codeup-icon-assets.test.ts` 覆盖：版本 `0.1.18` 加上 `-codeup` 标签时选 Codeup 图标和网页品牌；官方 nightly 版本和稳定版 `0.1.18` 仍分别选 Nightly 与黑底资源。`vp run check:changed origin/cursor/fork-about-channel-b53f` 通过。

已生成并查看 macOS / 通用 1024 图、Windows ico 的 256 和 48 尺寸，右下角能看到 `Codeup`，没有挡住数字 3。16 和 32 像素下角标只能缩成深色小块，字看不清。本机没有 `sips` 和 `iconutil`，没有实际生成 `.icns`。没有打 DMG 或 NSIS，也没有在已安装应用上看 Dock 图标。

## 踩坑记录

只改版本匹配会失败，因为日建导出的桌面版本是 `0.1.18`，Nightly 图标条件匹配不到。选择逻辑必须读构建时的 `-codeup` 标签。第一版小尺寸强行放大角标，盖住了数字 3，已改回按比例缩小，并只在很小的尺寸上保证角标还在。

## 成功经验与复用建议

官方 `assets/nightly` 和 `assets/prod` 保持不动，fork 资源单独放在 `assets/codeup`。桌面打包已经会按所选 PNG 生成 icns，按所选 ico 复制 Windows 图标，所以选择函数同时返回三端路径，并同步切换打进包内的网页图标。日建稍后只追加产品提交，不要带上总结提交。

Composer，Grok Build
