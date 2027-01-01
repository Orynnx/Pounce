import { isUtf8 } from "node:buffer";
import { readFileSync, readdirSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

// 只读比对两个工作树。站点目录只进入公开示例，允许在提交前检查新增文件。
const roots = ["src", "scripts", "tests", "public", "sites/template"];
// 根目录只比对共用的工程文件，不读本地站点选择、部署设置和环境变量。
const projectFiles = [
  "package.json", "pnpm-lock.yaml", "tsconfig.json", "biome.json",
  "astro.config.mjs", "svelte.config.js", "postcss.config.mjs", "tailwind.config.cjs",
  ".gitattributes", ".npmrc", "ERROR-PAGES.md", "LICENSE",
];
const text = /\.(astro|svelte|[cm]?[jt]s|py|css|styl|html|json|md|txt|svg|ya?ml)$/i;

// 单侧可选的独立交互。若两边都存在，仍按普通文件逐字比较。
const optional = new Set([
  "src/components/common/Analytics.astro", // 仅个人站启用 Vercel 统计
  "src/components/about/NamePeek.astro", "src/components/about/ProfileAge.astro",
  "src/plugins/profile-age.mjs", "src/styles/konami.css", "src/utils/konami.ts",
  // 标题动画分别由首页组件和常驻导航加载。
  "src/components/home/period.ts", "src/utils/period.ts",
]);

// 两边都必须存在，但交互或排版有意不同。不要把整个目录列为例外。
const variants = new Set([
  "src/components/about/AboutFlow.astro", // 自我介绍的交互插槽
  "src/components/home/HomeCover.astro", // 手机封面的点击委托位置
  "src/components/navigation/Navbar.astro", // 平板工具栏的入口和宽度
  "src/styles/pocket.css", "src/utils/pocket-motion.ts", // 阅读目录的层级和脚注
  "src/utils/avatar-animation.ts", // 站点特有的头像交互动作，渲染与生命周期仍需同步
]);

// 仅有局部差异的文件仍检查其余部分，避免放过布局及索引等共享逻辑的改动。
function commonPart(path, source) {
  switch (path) {
    // 只忽略统计 SDK 自身的依赖项，其他依赖及版本仍逐字核对。
    case "package.json":
      return source.replace(/^    "@vercel\/analytics": "[^"]+",\n/m, "");
    case "pnpm-lock.yaml":
      return source.replace(/^      '@vercel\/analytics':\n(?:        .*\n)+/m, "")
        .replace(/^  '@vercel\/analytics@[^']+':\n(?:    .*\n)+\n/gm, "");
    case "src/components/Pocket.astro":
      return source.replace('import "../utils/period";\n', "");
    case "src/components/navigation/Search.svelte":
      // 仅打开面板时的菜单互斥操作及其层级不同，输入、查询、焦点仍应一致。
      return source.replace(/const openPanel = \(\) => \{\n[\s\S]*?\n\};/, 'const openPanel = () => setPanelOpen("search-panel", true);')
        .replace("search-panel absolute z-30 md:", "search-panel absolute md:");
    case "src/layouts/Layout.astro":
      return source.replace('import Analytics from "@components/common/Analytics.astro";\n', "")
        .replace("\t\t<Analytics />\n", "")
        .replace('import "../styles/konami.css";\n', "").replace(' import "../utils/konami.ts";\n', "");
    case "src/content/config.ts":
      return source.replace("        projectsTitle: z.string().optional(),\n", "");
    case "src/pages/about.astro":
      return source.replace('{page?.data.projectsTitle ?? "公开项目"}', "公开项目");
    case "src/pages/search-index.json.ts":
      return source.replace('\t\t.replace(/:age\\[\\]/g, "")\n', "").replace("\t\t\tabout.data.projectsTitle,\n", "");
    case "src/styles/markdown.css":
      return source.replace(",\n    button[data-copy-email] {", " {");
    case "src/utils/pocket-navigation.ts":
      // 目录标题选择器在两端的组合方式不同。
      return source.replace('document.querySelector(".markdown-content")?.querySelector(tocSelector)',
        'document.querySelector(`.markdown-content :is(${tocSelector})`)');
    default:
      return source;
  }
}

function files(root) {
  const result = new Set(readdirSync(root).filter(name => projectFiles.includes(name)));
  function visit(dir) {
    for (const entry of readdirSync(resolve(root, dir), { withFileTypes: true })) {
      if (["__pycache__", ".DS_Store", "Thumbs.db"].includes(entry.name)) continue;
      const path = dir + "/" + entry.name;
      if (entry.isDirectory()) visit(path);
      else if (entry.isFile()) result.add(path);
      else throw new Error("无法按普通文件比对 " + path);
    }
  }
  roots.forEach(visit);
  return result;
}

function compare(here, peer) {
  if (here === peer) throw new Error("需要指定另一个仓库。");
  const local = files(here);
  const other = files(peer);
  let checked = 0, skipped = 0, failed = 0;
  for (const path of [...new Set([...local, ...other])].sort()) {
    if (!local.has(path) || !other.has(path)) {
      if (optional.has(path)) { skipped++; continue; }
      console.error(local.has(path) ? "对方缺少" : "当前仓库缺少", path);
    } else {
      if (variants.has(path)) { skipped++; continue; }
      checked++;
      const a = readFileSync(resolve(here, path));
      const b = readFileSync(resolve(peer, path));
      if (a.equals(b)) continue;
      if ((projectFiles.includes(path) || text.test(path)) && isUtf8(a) && isUtf8(b)) {
        const normalize = data => commonPart(path, data.toString("utf8").replaceAll("\r\n", "\n"));
        if (normalize(a) === normalize(b)) continue;
      }
      console.error("内容不一致", path);
    }
    failed++;
  }
  console.log(`已比对 ${checked} 个文件，保留 ${skipped} 个站点差异，发现 ${failed} 个问题。`);
  if (failed) process.exitCode = 1;
}

try {
  const args = process.argv.slice(2);
  if (args[0] === "--") args.shift();
  if (args.length !== 1) throw new Error("用法：pnpm check:shared <另一个仓库的路径>");
  compare(realpathSync(fileURLToPath(new URL("../", import.meta.url))), realpathSync(args[0]));
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
