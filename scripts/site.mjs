import { profileName } from "./profile.mjs";
import { icons as material } from "@iconify-json/material-symbols";
import { icons as solid } from "@iconify-json/fa6-solid";
import { writeFileSync, cpSync, readdirSync, readFileSync, existsSync, mkdirSync, rmSync, statSync, watch } from "node:fs";
import { spawn } from "node:child_process";
import { join, resolve } from "node:path";

const [mode, command, ...args] = process.argv.slice(2);
const site = profileName(mode);
const profile = join("sites", site);
const cwd = resolve(".work", site);
const out = resolve(mode === "template" ? "dist-template" : "dist");
const inputs = [
  ["src", "src"], ["public", "public"],
  ...["astro.config.mjs","tailwind.config.cjs","svelte.config.js","postcss.config.mjs",
      "tsconfig.json","package.json","pagefind.yml"].map(file => [file, file]),
  ...["config.ts","personality.ts","footer-quotes.json","error-art.json",
      "content","assets","pages","public","site.json"].map(file =>
    [join(profile, file), ["public","site.json"].includes(file) ? file : join("src", file)]),
];

// Astro 的内容集合、图片 glob 和静态文件都只看当前站点。
mkdirSync(cwd, { recursive: true });
// CI can restore cached Markdown without restoring the generated public directory.
if (["dev", "build"].includes(command) && !args.includes("--force")) args.push("--force");
for (const dir of ["src","public"]) rmSync(join(cwd,dir), {recursive:true,force:true});
const watchers = [];
for (const [from, to] of inputs) {
  if (!existsSync(from)) {
    if (from === join(profile,"pages")) continue;
    throw Error("Missing input: " + from);
  }
  const dest = join(cwd,to);
  cpSync(from, dest, {recursive:true});
  if (command === "dev") {
    const isFile = statSync(from).isFile();
    watchers.push(watch(from, { recursive: !isFile }, (_, name) => {
      if (!name) return;
      const source = isFile ? from : join(from,name);
      const target = isFile ? dest : join(dest,name);
      if (existsSync(source)) cpSync(source,target,{recursive:true});
      else rmSync(target,{recursive:true,force:true});
    }));
  }
}
// 只把导航用到的图标写入构建目录，避免浏览器下载整套图标或请求外部 API。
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

// Keep MiSans binaries out of Git. Copy only the subsets requested by fonts.css.
const fontDir = join(cwd, "public/fonts/misans");
const css = readFileSync(join(fontDir, "fonts.css"), "utf8");
for (const [, file, family] of css.matchAll(/url\('((?:MiSans)([A-Za-z]*)VF[.a-z0-9]*\.woff2)'\)/g)) {
  cpSync(join("node_modules/misans/lib", family || "Normal", file), join(fontDir, file));
}
function run(bin, params) {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [resolve("node_modules",bin), ...params], {cwd,stdio:"inherit"});
    child.on("error",fail);
    child.on("exit", code => code === 0 ? done() : fail(Error(bin+" exited "+code)));
  });
}
try {
  if (command === "type-check") await run("typescript/bin/tsc",["--noEmit","--isolatedDeclarations",...args]);
  else {
    process.env.BLOG_OUTPUT = out;
    await run("astro/astro.js",[...(command === "astro" ? [] : [command]), ...args]);
    if (command === "build") {
      for (const path of readdirSync(out, { recursive: true })) {
        if (!path.endsWith(".html")) continue;
        const html = readFileSync(join(out, path), "utf8");
        for (const [tag] of html.matchAll(/<pounce-audio\b[^>]*>/g)) {
          for (const [, asset] of tag.matchAll(/data-(?:src|cover)="(\/_tracks\/[^"]+)"/g)) {
            const file = join(out, asset);
            if (!existsSync(file) || !statSync(file).size) throw Error(path + " missing " + asset);
          }
        }
      }
    }
  }
} finally {
  for (const watcher of watchers) watcher.close();
}
