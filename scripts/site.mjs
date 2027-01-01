import { profileName } from "./profile.mjs";
import { prepareSite, siteInputs } from "./prepare-site.mjs";
import { subsetFonts } from "./subset-fonts.mjs";
import { readdirSync, readFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { spawn } from "node:child_process";
import { join, resolve } from "node:path";

const [mode, command, ...args] = process.argv.slice(2);
const site = profileName(mode);
// 同一站点沿用同一份构建缓存。dev 存活时不要同时重建这个站点的工作目录。
const cwd = resolve(".work", site);
const out = resolve(mode === "template" ? "dist-template" : "dist");

function run(bin, params) {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [resolve("node_modules",bin), ...params], {cwd,stdio:"inherit"});
    child.on("error",fail);
    child.on("exit", code => code === 0 ? done() : fail(Error(bin+" exited "+code)));
  });
}

function verifyAudio() {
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

const inputs = siteInputs(site);
mkdirSync(cwd, { recursive: true });
const watchers = [];
try {
  prepareSite(inputs, cwd, command === "dev" ? watchers : null);
  if (command === "type-check" || command === "declarations") {
    // 内容集合的类型由 Astro 生成。新检出时直接跑 tsc 会把文章类型误判为 any。
    await run("astro/astro.js", ["sync"]);
    // 声明生成允许从 Zod 推导文章字段。check:isolated 另查单文件能否独立生成声明，
    // 它要求显式标注集合类型，不能代替对整个站点的检查。
    const flags = command === "declarations"
      ? ["--noEmit", "false", "--emitDeclarationOnly", "--outDir", "declarations"]
      : ["--noEmit"];
    // TypeScript 的逐文件声明模式与 allowJs 互斥。只有这一条诊断命令限于 TS，
    // 平时的严格检查与声明生成都覆盖浏览器中仍使用 JavaScript 的模块。
    if (args.includes("--isolatedDeclarations")) flags.push("--allowJs", "false", "--checkJs", "false");
    await run("typescript/bin/tsc", [...flags, ...args]);
  } else {
    // public 只含本次站点的源文件，需要重新生成 Markdown 引用的音频等资源。
    if (["dev", "build"].includes(command) && !args.includes("--force")) args.push("--force");
    process.env.BLOG_OUTPUT = out;
    await run("astro/astro.js", command === "astro" ? args : [command, ...args]);
    if (command === "build") {
      verifyAudio();
      await subsetFonts(out);
    }
  }
} finally {
  for (const watcher of watchers) watcher.close();
}
