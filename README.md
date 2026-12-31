# Pounce

Pounce 是一个用 [Astro](https://astro.build/) 做的个人博客主题，基于 [Fuwari](https://github.com/saicaca/fuwari) 开发。文章用 Markdown 写，构建后是静态网站。

[快速开始](#快速开始) · [手机预览](#手机预览) · [更多截图](#更多截图) · [配置与部署](docs/setup.md)

![Pounce 首页，窗台上的黑猫阿卷望着白天的港口，鼠标下的圆形透镜透出夜景](docs/lens.png)

把鼠标移到海面上，码头的灯就亮了。手机上点封面右下角的月亮，也能切到夜景。

写博客不用每次都找张配图。首页会把照片和纯文字排在一起，按需补几张几何插画。你也可以[关掉自动封面](docs/setup.md#首页封面)。

## 快速开始

需要 Node.js 22 或 24，以及 pnpm 9.14.4。

```sh
git clone https://github.com/Orynnx/Pounce.git
cd Pounce
pnpm install --frozen-lockfile
pnpm dev
```

打开终端里显示的网址，就能看到截图里的「靠窗那桌」。示例站里有 15 篇文章，可以留着对照写法。

**写第一篇文章**

另开一个终端，在仓库根目录运行 `pnpm new-post hello-world`。

新文章在 [sites/template/content/posts/](sites/template/content/posts/) 里，文件名是 `hello-world.md`。把 `title` 改成文章标题，在第二个 `---` 下面写正文，保存后就能在首页看到。

接下来可以[换掉站名和头像](sites/template/config.ts)、[写一页自我介绍](sites/template/content/spec/about.md)，或者直接看[怎么发布](docs/setup.md#发布)。

## 在文章里插入音频

把 MP3 和文章放在同一个目录里，另起一段写一行。

```md
::audio{src="./surf.mp3"}
```

构建时会读取本地 MP3 的曲名、歌手和内嵌封面。想换掉其中一项，单独填那个属性就行。没有曲名时显示文件名，没有封面时用紧凑播放器。

```md
::audio{src="./surf.mp3" title="下一班船来之前" artist="Pounce" cover="./gull.webp"}
```

也可以用站点 public 目录下的文件，如 `src="/music/surf.mp3"`。外链可直接播放，构建时不会下载它，请手动写上需要展示的信息。示例见 [海浪和雨声听得出来吗？](sites/template/content/posts/sounds.md)。

## 手机预览

首页可以按分类筛选。点进文章，底栏就换成目录、字号和沉浸阅读。看完点「返回」，接着从刚才那张卡片往下逛。

<p align="center">
  <a href="docs/mobile-flow.png"><img src="docs/mobile-flow.png" width="292" alt="双列首页和底部导航"></a>
  <a href="docs/mobile-toc.png"><img src="docs/mobile-toc.png" width="292" alt="阅读目录，显示当前章节和阅读进度"></a>
</p>

<details>
<summary>文章列表和关于页</summary>

<p align="center">
  <a href="docs/mobile-list.png"><img src="docs/mobile-list.png" width="292" alt="单列文章和分类筛选"></a>
  <a href="docs/mobile-about.png"><img src="docs/mobile-about.png" width="292" alt="关于页，轻点签名可以让句号弹向花朵"></a>
</p>

</details>

## 更多截图

### 写长文

目录跟着阅读位置走。点 **Aa** 可以调字号、行距和正文宽度，想把目录也收起来就开沉浸模式。

[![深色阅读页，展开字号、正文宽度和行距面板](docs/settings.png)](docs/settings.png)

<details>
<summary>在 Markdown 里嵌入视频、公式、流程图和交互组件</summary>

示例文章[《十二分钟的船，怎么只剩三秒》](sites/template/content/posts/ferry.md)里有个延时摄影计算器。它是一个[独立的 HTML 文件](sites/template/public/pier/calc.html)，用 iframe 嵌进文章。本地打开 `/posts/ferry/` 就能试。

[![拍摄间隔和时长滑块，旁边是同步更新的章节目录](docs/reader.png)](docs/reader.png)

</details>

### 关于我

这页的文字、城市和项目都写在[同一个 Markdown 文件](sites/template/content/spec/about.md)里。把 `::location` 移到另一段下面，城市卡片也会跟着挪过去。

![关于页，阿泊的介绍、签名、宁波当地时间和两个项目](docs/about.png)

<details>
<summary>首页 · 日间、夜间和主题配色</summary>

[![浅色首页与日间港口插画](docs/day.png)](docs/day.png)

[![深色首页与夜间港口插画](docs/night.png)](docs/night.png)

[![顶栏展开主题色面板，包含八组预设和色相滑块](docs/palette.png)](docs/palette.png)

</details>

<details>
<summary>归档 · 带封面的年鉴和按日期排列的索引</summary>

[![年鉴按年份排列，显示文章封面与摘要](docs/annual.png)](docs/annual.png)

[![紧凑的归档索引，按年份列出日期和标题](docs/index.png)](docs/index.png)

</details>

<details>
<summary>还有一只上夜班的猫</summary>

本地打开 `/night-shift/`，点一下阿卷。想给自己的博客加个独立页面，可以从[这份源码](sites/template/pages/night-shift.astro)改起。

[![夜班签到页，阿卷睡着了](docs/cat.png)](docs/cat.png)

</details>

## 致谢与许可

感谢 [saicaca/Fuwari](https://github.com/saicaca/fuwari)。Pounce 保留了原项目的 [MIT 许可与署名](LICENSE)。MiSans 等第三方资源的许可见[许可目录](public/licenses/)。

「靠窗那桌」里的阿泊、阿卷和故事都是虚构的，示例插画由 AI 生成。
