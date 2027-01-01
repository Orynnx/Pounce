import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { subsetFonts } from "../scripts/subset-fonts.mjs";

test("页面和组件共用一份 MiSans 子集，动态新字和下载失败仍可使用原片", async t => {
  const out = mkdtempSync(join(tmpdir(), "pounce-fonts-"));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  const dir = join(out, "fonts/misans");
  mkdirSync(dir, { recursive: true });
  mkdirSync(join(out, "_astro"));

  // 直接取项目使用的字表和字体，覆盖独立码位、连续区间和中文标点。
  const css = readFileSync(new URL("../public/fonts/misans/fonts.css", import.meta.url), "utf8");
  const lines = css.split("\n");
  const mixed = lines.find(line => line.includes("MiSansVF.") && line.includes("U+20,"));
  const han = lines.find(line => line.includes("MiSansVF.") && line.includes("U+4fc3-4fc4"));
  const file = han.match(/url\('([^']+)'/)[1];
  const original = new URL("../node_modules/misans/lib/Normal/" + file, import.meta.url);
  copyFileSync(original, join(dir, file));
  writeFileSync(join(dir, "fonts.css"), [mixed, han].join("\n"));

  const link = '<link rel="stylesheet" href="/fonts/misans/fonts.css">';
  writeFileSync(join(out, "index.html"), link + "丁，");
  writeFileSync(join(out, "page.html"), link + "丝");
  writeFileSync(join(out, "_astro", "widget.js"), 'const label = "促";');
  await subsetFonts(out);

  const [unchanged, fallback, selected] = readFileSync(join(dir, "fonts.css"), "utf8").split("\n");
  assert.equal(unchanged, mixed);
  assert.match(selected, /font-weight:150 700;/);
  assert.match(selected, /unicode-range:U\+4e01,U\+4e1d,U\+4fc3;/);
  assert.match(fallback, /U\+4fc4,/);
  assert.doesNotMatch(fallback, /U\+(4e01|4e1d|4fc3)[,;-]/);
  const urls = [...selected.matchAll(/url\('([^']+)'/g)].map(match => match[1]);
  assert.equal(urls[1], file);
  const bytes = readFileSync(join(dir, urls[0]));
  assert.equal(bytes.toString("ascii", 0, 4), "wOF2");
  assert.ok(bytes.length < readFileSync(original).length);
  assert.deepEqual(readFileSync(join(dir, file)), readFileSync(original));

  const home = readFileSync(join(out, "index.html"), "utf8");
  assert.match(home, /fonts\.css\?v=[0-9a-f]+"/);
  assert.equal(readFileSync(join(out, "page.html"), "utf8"), home.replace("丁，", "丝"));
});
