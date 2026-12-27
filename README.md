# Pounce

A playful Astro blog theme with a day/night cover, a flexible article grid and a customizable reader.

Pounce 是一款基于 [Astro](https://astro.build/) 的个人博客主题，由 [Fuwari](https://github.com/saicaca/fuwari) 衍生而来。把鼠标移到首页的海面上，看看入夜之后的港口。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/night.png">
  <img src="docs/day.png" alt="Pounce 示例站靠窗那桌，窗台上戴耳机的黑猫望向港口">
</picture>

**[在线演示 ↗](https://pounce-3bg.pages.dev/)** · [日间首页](docs/day.png) · [夜间首页](docs/night.png) · [关于页](docs/about.png)

## 本地运行

使用 Node.js 22 或 24 和 pnpm 9.14.4。在终端执行

```sh
git clone https://github.com/Orynnx/Pounce.git
cd Pounce
pnpm install --frozen-lockfile
pnpm dev
```

打开终端显示的本地地址。默认示例站「靠窗那桌」包含 14 篇虚构文章。到 `/posts/ferry/` 可以试用拍摄计算器，查看视频、公式和 Mermaid 流程图。到 `/night-shift/` 可以叫醒值班的猫。

| 功能 | 到哪里找 |
| --- | --- |
| 首页 | 昼夜透镜、分类导航、自动封面、精选轮播、随机阅读 |
| 阅读页 | 目录、进度、字号、宽度、行距、沉浸阅读 |
| 归档 | 年鉴与索引，分类和主题另有独立文章列表 |
| 关于页 | 个人介绍、时区、项目和可选的 3D 头像 |
| 外观 | 主题配色、矩形灯板、ASCII 背景与动效开关 |

## 换成自己的内容

可以直接编辑 [sites/template](sites/template/)。如果你打算跟进上游更新，建议把它复制成 `sites/mine/`，在仓库根目录创建 `site.local.json` 并写入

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

## 构建与预览

```sh
pnpm build
pnpm preview
```

构建包含 Pagefind 搜索索引。将 `dist/` 部署到域名根路径。自定义错误码和离线预览见 [错误页说明](ERROR-PAGES.md)。本地也可用 Python 3 执行 `python scripts/media-preview.py 4322 --directory dist` 测试 404 与视频分段请求。

共享组件位于 `src/components/`，共享页面位于 `src/pages/`。开发和构建命令会把共享文件与所选站点组合到独立的 `.work/` 目录。请编辑源文件，不要编辑生成目录。变更目录结构后重启开发服务，同一站点的开发和构建请分开运行。

即使已选择个人站，仍可用 `pnpm dev:template` 预览示例，或用 `pnpm build:template` 输出到 `dist-template/`。

## 致谢与许可

Pounce 基于 [saicaca/Fuwari](https://github.com/saicaca/fuwari)，保留上游 [MIT 许可](LICENSE) 与署名。示例角色与故事为虚构，配套插画由 AI 生成。第三方资源各自适用其许可，详见 [许可目录](public/licenses/)。本站使用小米 MiSans，构建时从锁定版本的依赖加载。示例站页脚和文章内的许可设置可按实际发布内容调整。
