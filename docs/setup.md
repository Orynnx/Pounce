# 配置与部署

[返回 README](../README.md#快速开始)

## 换成自己的内容

可以直接编辑 [sites/template](../sites/template/)。如果你打算跟进上游更新，建议把它复制成 `sites/mine/`，在仓库根目录创建 `site.local.json` 并写入

```json
{"profile":"mine"}
```

**Git 默认不会提交 `site.local.json` 和 `sites/mine/`，请单独备份。** 用 CI 发布时，把这两项都放到构建环境里。缺少 `site.local.json` 时，`pnpm build` 会构建示例站。配置里写了 `mine` 却找不到 `sites/mine/` 时，构建会报错。

访客能看到发布后的静态文件。不要把密码和令牌写进站点配置或静态文件。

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

文章开头写了 `image` 就用这张图。没配图时，可以写 `autoCover: true` 给这篇文章生成封面，或者写 `autoCover: false` 保留纯文字。两项都没写时，首页才按 `config.ts` 里的 `homeAutoCover` 处理。

| 取值 | 效果 |
| --- | --- |
| `"balanced"`（默认） | 按版面需要补图，保留部分纯文字卡片 |
| `"all"` | 生成封面 |
| `"off"` | 保留纯文字 |

## 发布

先把站点目录下 `site.json` 的 `site` 改成自己的完整网址。停掉当前站点的开发服务，再在仓库根目录运行

```sh
pnpm build
pnpm preview
```

构建时生成站内搜索索引 `search-index.json`。将 `dist/` 部署到域名根路径。自定义错误码和离线预览见 [错误页说明](../ERROR-PAGES.md)。本地也可用 Python 3 执行 `python scripts/media-preview.py 4322 --directory dist` 测试 404 与视频分段请求。

改组件去 `src/components/`，改页面去 `src/pages/`，改文章和配置去 `sites/` 下对应的站点目录。`.work/` 会在下次启动时重建，直接写在里面的修改会丢失。

同一站点的开发、构建和类型检查共用一个工作目录。先停掉 `pnpm dev` 再构建或检查，免得运行中的服务找不到文件。增删目录后也要重启开发服务。

即使已选择个人站，仍可用 `pnpm dev:template` 预览示例，或用 `pnpm build:template` 输出到 `dist-template/`。

日常改动用 `pnpm type-check` 查类型，用 `pnpm check:declarations` 确认能生成类型声明。`pnpm check:isolated` 额外检查每个文件能否单独生成声明。它会在 `src/content/config.ts` 报两处 `TS9013`，因为文章和介绍页的字段由 Zod 推导，只在一处维护。
