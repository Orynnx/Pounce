# 配置与部署

[返回 README](../README.md#快速开始)

## 换成自己的内容

可以直接编辑 [sites/template](../sites/template/)。如果你打算跟进上游更新，建议把它复制成 `sites/mine/`，在仓库根目录创建 `site.local.json` 并写入

```json
{"profile":"mine"}
```

**本地配置和自建站点目录默认由 Git 忽略。** 请单独备份它们。在 CI 上构建个人站时，需要另外提供这两个输入，否则会构建示例站。请勿将密码、令牌等私密信息写入站点配置或静态文件。

| 站点内的路径 | 用途 |
| --- | --- |
| `site.json` | 站点地址。上线前将演示站地址换成自己的域名 |
| `config.ts` | 站名、导航、作者、社交链接、封面、背景、文章许可 |
| `personality.ts`、`footer-quotes.json` | 碎碎念、站点年龄、头像和语录 |
| `content/posts/` | Markdown 文章与相对路径配图。示例带有 `sample: true` 标记 |
| `content/spec/about.md` | 个人资料与介绍，可用 `::location`、`::projects` 放置卡片 |
| `assets/images/`、`public/` | 前者由 Astro 处理，后者原样发布 |
| `pages/`、`error-art.json` | 站点专属路由和错误页插画 |

运行 `pnpm new-post first-post` 新建文章。发布前检查并替换示例文章、邮箱、站点信息和署名。

## 首页封面

在站点的 `config.ts` 里，`homeCover` 指定了白天和夜晚的插画。可以直接替换 [day.webp](../sites/template/assets/images/day.webp) 和 [night.webp](../sites/template/assets/images/night.webp)。两张图的构图越接近，鼠标划过时景物越容易对齐。

文章封面由每篇文章的 `image` 指定。文章没配图时，`homeAutoCover` 决定首页怎么处理。

| 取值 | 效果 |
| --- | --- |
| `"balanced"`（默认） | 按版面需要补图，保留部分纯文字卡片 |
| `"all"` | 给每篇缺图的文章生成封面 |
| `"off"` | 只用文章自带的图片 |

## 发布

先把站点目录下 `site.json` 的 `site` 改成自己的完整网址。停掉当前站点的开发服务，再在仓库根目录运行

```sh
pnpm build
pnpm preview
```

构建包含 Pagefind 搜索索引。将 `dist/` 部署到域名根路径。自定义错误码和离线预览见 [错误页说明](../ERROR-PAGES.md)。本地也可用 Python 3 执行 `python scripts/media-preview.py 4322 --directory dist` 测试 404 与视频分段请求。

共享组件位于 `src/components/`，共享页面位于 `src/pages/`。开发和构建命令会把共享文件与所选站点组合到独立的 `.work/` 目录。请编辑源文件，不要编辑生成目录。变更目录结构后重启开发服务，同一站点的开发和构建请分开运行。

即使已选择个人站，仍可用 `pnpm dev:template` 预览示例，或用 `pnpm build:template` 输出到 `dist-template/`。
