# Pounce

A playful Astro blog theme with a day/night cover, a flexible article grid and a customizable reader.

一个基于 [Astro](https://astro.build/) 的个人博客主题，衍生自 [Fuwari](https://github.com/saicaca/fuwari)。用 Markdown 写文章，给首页留一扇会变天的窗。

[手机预览](#手机预览) · [本地运行](#本地运行) · [换成自己的内容](#换成自己的内容) · [构建与预览](#构建与预览) · [示例站源码](sites/template/)

![Pounce 首页，窗台上的黑猫阿卷望着白天的港口，鼠标下的圆形透镜透出夜景](docs/lens.png)

## 手机预览

**当前版本 · 首页与关于页**

手机上点封面右下角的月亮，看看窗外的港口入夜。往下滑，图文和短文排成一列。打开「关于」，能看到阿泊的签名、当地时间和他手头的项目。

<p align="center">
  <a href="docs/mobile-home.png"><img src="docs/mobile-home.png" width="292" alt="当前版 · 浅色单列首页，阿卷在窗边听歌"></a>
  <a href="docs/mobile-about.png"><img src="docs/mobile-about.png" width="292" alt="当前版 · 深色关于页，阿泊的签名和自我介绍"></a>
</p>

**实验版 · 双列首页与阅读目录**

下面两张来自独立的手机原型，尚未合入 `main`。同样的文章排成两列，点分类就地筛选。打开长文后，底部导航换成阅读工具，目录从下方展开。

<p align="center">
  <a href="docs/mobile-flow.png"><img src="docs/mobile-flow.png" width="292" alt="实验版 · 双列文章、分类筛选和底部导航"></a>
  <a href="docs/mobile-toc.png"><img src="docs/mobile-toc.png" width="292" alt="实验版 · 从阅读页底部展开的章节目录"></a>
</p>

## 从窗台开始

示例站叫「靠窗那桌」。把鼠标从海面移到窗边，圆圈里会亮起码头的灯。两幅画分别放在 [day.webp](sites/template/assets/images/day.webp) 和 [night.webp](sites/template/assets/images/night.webp)，换成同一处风景的晴天和雨天也行。

**白天**

[![浅色首页与日间港口插画](docs/day.png)](docs/day.png)

**入夜**

[![深色首页与夜间港口插画](docs/night.png)](docs/night.png)

文章有照片就用原图。没有照片时，首页会根据版面补上几何封面，也会留一些纯文字卡片。想给每篇缺图的文章都补一张，在 [config.ts](sites/template/config.ts) 里把 `homeAutoCover` 从 `balanced` 改为 `all`，不想生成封面就选 `off`。

## 读一篇，动手算一算

[《十二分钟的船，怎么只剩三秒》](sites/template/content/posts/ferry.md) 里有一段渡船视频。按每十秒拍一张算，十二分钟只能拍到 72 张，按每秒 24 帧播放，恰好三秒。把文章里的滑块拖到两秒一次，看看这趟船能多开多久。

**文章里的拍摄计算器**

[![拍摄间隔和时长滑块，旁边是同步更新的章节目录](docs/reader.png)](docs/reader.png)

**阅读设置**

[![深色阅读页，展开字号、正文宽度和行距面板](docs/settings.png)](docs/settings.png)

这篇文章还放了表格、公式和 Mermaid 流程图。想在自己的文章里嵌入小工具，可以对照 [Markdown 原文](sites/template/content/posts/ferry.md) 和 [计算器源码](sites/template/public/pier/calc.html)。读长文时，点目录旁的 **Aa** 调整排版，或进入沉浸模式收起周围的导航。

## 找回读过的文章

记得封面上有一副耳机？翻年鉴。只记得大概是去年冬天写的？切到索引，同一屏能看到更多标题。两种视图共用一份文章，不需要另写归档页。

**年鉴 · 看封面和摘要**

[![年鉴按年份排列，显示文章封面与摘要](docs/annual.png)](docs/annual.png)

**索引 · 按日期找标题**

[![紧凑的归档索引，按年份列出日期和标题](docs/index.png)](docs/index.png)

## 让人认识站主

![关于页，阿泊的介绍、签名、宁波当地时间和两个项目](docs/about.png)

[关于页](sites/template/content/spec/about.md) 只有一个 Markdown 文件。开头填城市、时区和项目，正文里用 `::location` 和 `::projects` 决定卡片插在哪一段。示例里阿泊住在宁波，头像是戴耳机的黑猫阿卷，两位都是虚构角色。

**给博客换个颜色**

在顶栏选一组配色，或拖动色相滑块。默认色和背景灯板在 [config.ts](sites/template/config.ts) 里设置。

[![顶栏展开主题色面板，包含八组预设和色相滑块](docs/palette.png)](docs/palette.png)

**给阿卷安排个夜班**

[![夜班签到页，阿卷睡着了](docs/cat.png)](docs/cat.png)

打开 `/night-shift/`，点一下睡着的猫。这个[独立页面](sites/template/pages/night-shift.astro)也示范了怎么给博客加一个小彩蛋。

## 本地运行

使用 Node.js 22 或 24 和 pnpm 9.14.4。在终端执行

```sh
git clone https://github.com/Orynnx/Pounce.git
cd Pounce
pnpm install --frozen-lockfile
pnpm dev
```

打开终端显示的本地地址。默认载入示例站「靠窗那桌」和 14 篇示例文章。试试 `/posts/ferry/`、`/archive/` 和 `/about/`。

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
