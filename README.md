# Venera / Venera Prime 合并图源仓库

**Venera 只需添加一个仓库。** 本仓库维护包子漫画、漫画1234 和拷贝漫画普通版，其他图源跟随上游更新。完整名单和最新版本见[图源索引](index.json)。

## 添加到 Venera

在漫画源管理的“添加仓库”或“仓库地址”中粘贴这条地址：

```text
https://raw.githubusercontent.com/JunQianNuo/venera-sources/main/index.json
```

已添加此地址的用户**刷新仓库列表即可**。图源按需安装，包子显示为「包子漫画（修订版）」，漫画1234显示为「漫画1234（新版网站）」。此前安装的上游原版收藏和阅读记录仍绑定原图源，换用修订版时需要分别管理。

如果之前导入过本地版，旧脚本没有更新地址，需要将代码更新为仓库的 `dist` 版本一次。保留相同的 key，但改版前后的漫画编号和章节编号是否一致仍会影响旧记录。先备份应用数据；遇到重复源提示时，可在该源的代码编辑器中替换为对应 `dist/*.js` 的完整代码，再保存并重新打开。此后可用应用的图源更新功能获取新版本。

也可以按链接导入发布脚本：

- [包子漫画 1.2.1](https://raw.githubusercontent.com/JunQianNuo/venera-sources/main/dist/baozi_fixed.js)
- [漫画1234 1.3.0](https://raw.githubusercontent.com/JunQianNuo/venera-sources/main/dist/mh1234_fixed.js)
- [拷贝漫画普通版 1.4.4 诊断版](https://raw.githubusercontent.com/JunQianNuo/venera-sources/main/dist/copy_manga.js)

包子漫画和漫画1234 最低要求 Venera 1.4.0，拷贝漫画最低要求 1.6.0。其余图源见[图源索引](index.json)的 `minAppVersion`。

## 拷贝漫画普通版 1.4.4 诊断版

本版基于[上游 1.4.3](https://github.com/venera-app/venera-configs/blob/a04e05591f7832f7166d6660546613c114d6738a/copy_manga.js)，沿用 `copy_manga`、漫画与章节编号、登录及收藏逻辑。多账号版继续跟随上游。

1. 在合并仓库中更新「拷贝漫画」，确认版本为 1.4.4。原先绑定其他仓库的用户可在 Venera Prime 选择「切换图源仓库」。旧版 Venera 若收不到更新，可在原图源编辑器中替换为上面的发布脚本，保存并重新打开。请保留原图源，避免卸载重装。
2. 保持设置和网络不变，从历史记录打开漫画，读完后切到下一话。图源收到 210 后会立即提示，已取消旧版的定时重试。诊断版无法解除网站限制。
3. 若失败，请在错误提示或应用日志的 JS Console 中找 `[拷贝诊断 1.4.4]`，只需反馈这一行。它包含请求阶段、HTTP 状态、可识别的提示类别和网站明确给出的等待时长。未识别的提示不会被当成限流。诊断行不会复制原始响应、账号、请求地址或令牌。未收到 HTTP 响应时可能只有应用自身的网络错误。

## 包子漫画和漫画1234 的功能

| 功能 | 包子漫画 | 漫画1234 |
| --- | --- | --- |
| 首页、搜索、详情、章节阅读 | 已实现 | 已实现 |
| 分类筛选 | 类型、地区、连载状态 | 题材、连载状态、收费类型、排序（含今日热门） |
| 搜索选项 | 网站默认 | 网站默认、本页标题升序或降序 |
| 入口设置 | 3 个简繁入口可切换 | 可填写网站地址 |
| 章节图片 | 自动线路、两条备用线路、原图或 640 像素宽 | 网站图片 |
| 网站登录 | 邮箱和密码登录，校验专属书架 | 网站自身页面登录 |
| 网站书架同步 | 读取专属书架、收藏和取消收藏 | 分页读取网站书架、收藏和取消收藏 |
| 本地收藏、阅读记录 | 由 Venera 管理 | 由 Venera 管理 |

Venera 提供账号、收藏和设置接口，网站端功能仍需要每个图源适配。[官方图源文档](https://github.com/venera-app/venera/blob/master/doc/comic_source.md)。漫画1234登录使用阅读域名 `reader.hqread.cc`。登录、书架和收藏操作已有模拟测试，尚未用真实账号验证；账号书架条目的解析仍需在手机上确认。登录不保证能读取账号没有权限的章节。

包子默认用网页提供的原图地址。选择 640 像素宽时，自动线路改用支持缩图的备用域名；签名图片或未知线路的链接会保留。漫画1234新版的关键词搜索保留网站分页，支持在当前页按标题排序。「分类」页的收费类型和排序由网站处理。网站的关键词搜索不识别这些分类参数，选项位于各自的页面。

## 登录和使用网站书架

1. 在漫画源管理中更新两个图源，打开该图源的账号选项。
2. 包子漫画使用网站账号的邮箱和密码登录；漫画1234选择网页登录，在网站页面自行输入账号、密码和验证码。网站成功跳转后 Venera 应结束网页登录。
3. 打开 Venera 的收藏页面，选择对应图源的网站收藏。详情页收藏时选择对应网站收藏，即可写回网站；只加入本地收藏不会写回网站。
4. 首次验证可选择一部原本没有收藏的漫画，加入网站书架，在浏览器确认，然后取消该测试收藏并再次确认。已有收藏不必删除。

这次同步包含网站书架的读取、加入和移除，不会自动合并所有本地收藏，也不包含网站阅读进度同步。包子切换入口后需要在新入口重新登录；漫画1234主站地址设置不会改变固定的阅读/登录域名。登录过期时会提示重新登录，无法确认写入结果时会提示先刷新书架，避免盲目重复操作。

如果出现“书架结构已改变”，请反馈图源版本和错误文字，不要发送账号密码、Cookie 或完整未脱敏日志。

如果还在使用旧版且安装或收藏报错，先更新到当前版本，再刷新网站书架确认操作结果。历次修复见[账号与收藏验证记录](docs/accounts-verification.md)。

## 上游图源如何更新

GitHub Actions 每天检查 [venera-configs 上游](https://github.com/venera-app/venera-configs)，把新增、删除和版本变化同步到合并索引。未接管或替换的图源沿用上游 ID，下载地址指向生成索引时对应的上游提交。

可在[同步上游图源索引](https://github.com/JunQianNuo/venera-sources/actions/workflows/sync-upstream.yml)查看运行结果或手动同步。本地构建使用已保存的 `upstream.json`，支持离线构建。

如果某个上游图源失效，可用 `npm run takeover -- <图源 key>` 建立同一 `key` 的本地修订稿。修复并发布后，原仓库地址便会提供本地版，其余图源继续跟随上游。操作步骤和已安装图源的切换方法见[接管上游图源](docs/maintenance.md#接管上游图源)。

## 快速修复并更新

开发环境：Node.js 22 或更新版本、Git。第一次进入目录运行：

```powershell
npm ci --ignore-scripts
```

随后每次修复：

1. 修改 `sources/` 中对应的脚本，同时提高顶部 `version`，例如 `1.1.1` → `1.1.2`。
2. 根据新页面结构补充 `tests/fixtures/` 与对应测试。
3. 运行下面的生成、验证和提交命令。

```powershell
npm run build
npm run verify
git add sources dist index.json tests
git commit -m "fix: repair comic source"
git push origin main
```

推送后查看 [Actions](https://github.com/JunQianNuo/venera-sources/actions) 的“图源测试”。CI 除离线测试外，还使用固定版本的上游 `venera_cli` 运行 `source validate`，用 Venera 解析每个本地发布脚本。测试通过后，在 Venera 中检查图源更新；原始文件地址也可能短暂缓存。

注意：main 的原始文件会在推送后直接变更；CI 提示错误并不会自动撤回发布。应先本地验证，较大修改通过分支和 PR 审查后再合并。

完整排错和扩展方法见 [维护指南](docs/maintenance.md)。

## 文件布局

| 路径 | 用途 |
| --- | --- |
| `sources/` | 手动维护的图源源码 |
| `dist/` | 自动生成、供 Venera 下载的脚本 |
| `index.json` | 自动生成的仓库列表 |
| `upstream.json` | 自动同步的上游图源清单和提交 SHA |
| `repository.json` | 发布仓库、分支和图源说明 |
| `tests/` | 离线测试、精简网页结构、手动网络检查 |
| `scripts/` | 生成、配置、发布一致性与版本检查 |

不要直接修改 `dist/` 或 `index.json`；下一次构建会覆盖它们。

Fork 到其他 GitHub 账号时，执行下面命令，再把 README 中的链接改为自己的仓库：

```powershell
npm run configure -- --repository 你的GitHub用户名/venera-sources
```

本仓库仅包含适配代码和测试用的网页结构片段，不存储漫画图片或账号凭据。
