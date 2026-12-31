import { icons as material } from "@iconify-json/material-symbols";
import { icons as solid } from "@iconify-json/fa6-solid";
import { cpSync, existsSync, readFileSync, rmSync, statSync, watch, writeFileSync } from "node:fs";
import { join } from "node:path";

// 先检查整份输入，避免配置缺失时清空上一次的工作目录。
export function siteInputs(site) {
  const profile = join("sites", site);
  const shared = ["src", "public", "astro.config.mjs", "tailwind.config.cjs", "svelte.config.js",
    "postcss.config.mjs", "tsconfig.json", "package.json", "pagefind.yml"];
  const files = ["config.ts", "personality.ts", "footer-quotes.json", "error-art.json", "content", "assets"];
  if (existsSync(join(profile, "pages"))) files.push("pages");
  const inputs = [
    ...shared.map(name => [name, name]),
    ...files.map(name => [join(profile, name), join("src", name)]),
    [join(profile, "public"), "public"],
    [join(profile, "site.json"), "site.json"],
  ];
  for (const [from] of inputs) {
    if (!existsSync(from)) throw Error("缺少站点输入文件或目录：" + from);
  }
  return inputs;
}

function mirror(from, dest) {
  const isFile = statSync(from).isFile();
  return watch(from, { recursive: !isFile }, (_, name) => {
    if (!name) return;
    const source = isFile ? from : join(from, name);
    const target = isFile ? dest : join(dest, name);
    if (existsSync(source)) cpSync(source, target, { recursive: true });
    else rmSync(target, { recursive: true, force: true });
  });
}

// Svelte 导航使用离线图标。只写出组件引用的六个图形，避免把整套图标带入浏览器。
function prepareIcons(cwd) {
  const navIcons = {};
  for (const [set, names] of [
    [material, ["search", "close-rounded", "wb-sunny-outline-rounded", "dark-mode-outline-rounded", "radio-button-partial-outline"]],
    [solid, ["chevron-right"]],
  ]) {
    for (const name of names) {
      const icon = set.icons[name];
      if (!icon) throw Error("Missing navigation icon: " + name);
      navIcons[name] = { width: set.width, height: set.height, ...icon };
    }
  }
  writeFileSync(join(cwd, "src/nav-icons.json"), JSON.stringify(navIcons));
}

// 字体清单由 CSS 决定。只复制用到的分片，避免把字体库整体打包。
function prepareFonts(cwd) {
  const fontDir = join(cwd, "public/fonts/misans");
  const css = readFileSync(join(fontDir, "fonts.css"), "utf8");
  for (const [, file, family] of css.matchAll(/url\('((?:MiSans)([A-Za-z]*)VF[.a-z0-9]*\.woff2)'\)/g)) {
    cpSync(join("node_modules/misans/lib", family || "Normal", file), join(fontDir, file));
  }
}

export function prepareSite(inputs, cwd, watchers) {
  for (const dir of ["src", "public"]) rmSync(join(cwd, dir), { recursive: true, force: true });
  for (const [from, to] of inputs) {
    const dest = join(cwd, to);
    cpSync(from, dest, { recursive: true });
    if (watchers) watchers.push(mirror(from, dest));
  }
  prepareIcons(cwd);
  prepareFonts(cwd);
}
