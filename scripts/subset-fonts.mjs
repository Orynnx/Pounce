import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import subsetFont from "subset-font";

function version(content) {
  return createHash("sha256").update(content).digest("hex").slice(0, 16);
}

// 只拆纯汉字分片。保留标点、拉丁字母等混排分片中的字距和替换规则。
function hanCharacters(ranges) {
  const chars = [];
  for (const part of ranges.split(",")) {
    const [first, last = first] = part.slice(2).split("-").map(hex => parseInt(hex, 16));
    if (first < 0x4e00 || last > 0x9fff) return [];
    for (let code = first; code <= last; code++) chars.push(String.fromCharCode(code));
  }
  return chars;
}

function unicodeRange(chars) {
  return chars.map(char => "U+" + char.charCodeAt(0).toString(16)).join(",");
}

export async function subsetFonts(out) {
  // 全站共用一套字表，Swup 换页时不用更换字体。只读本站本次构建的页面和组件。
  const pages = [];
  const used = new Set();
  for (const file of readdirSync(out, { recursive: true })) {
    const page = file.endsWith(".html");
    if (!page && !/^_astro[\\/].*\.(js|css)$/.test(file)) continue;
    const path = join(out, file);
    const text = readFileSync(path, "utf8");
    if (page && text.includes("/fonts/misans/fonts.css")) pages.push(path);
    for (const char of text.match(/[\u4e00-\u9fff]/g) ?? []) used.add(char);
  }

  const dir = join(out, "fonts/misans");
  const sheet = join(dir, "fonts.css");
  const lines = readFileSync(sheet, "utf8").split("\n");
  for (const [i, line] of lines.entries()) {
    const match = line.match(/url\('(MiSansVF\.[\w.]+\.woff2)'\) format\('woff2'\);unicode-range:([^;]+);/);
    if (!match) continue;
    const [, file, ranges] = match;
    const chars = hanCharacters(ranges);
    const selected = chars.filter(char => used.has(char));
    // 已经会用到九成以上的字，直接沿用原片，避免多存一份近乎相同的字体。
    if (!selected.length || selected.length >= chars.length * 0.9) continue;
    const original = readFileSync(join(dir, file));
    const subset = await subsetFont(original, selected.join(""), { targetFormat: "woff2" });
    const name = "MiSansVF-site." + version(subset) + ".woff2";
    writeFileSync(join(dir, name), subset);

    // 搜索输入、实时卡片等新文字仍可命中原片。旧缓存里的子集失效时也能下载原片。
    const extra = chars.filter(char => !used.has(char));
    lines[i] = line.replace(ranges, unicodeRange(extra)) + "\n" +
      line.replace(ranges, unicodeRange(selected)).replace("src:", "src:url('" + name + "') format('woff2'),");
  }

  const css = lines.join("\n");
  writeFileSync(sheet, css);
  const url = "/fonts/misans/fonts.css?v=" + version(css);
  for (const path of pages) {
    const html = readFileSync(path, "utf8");
    writeFileSync(path, html.replace('/fonts/misans/fonts.css"', url + '"'));
  }
}
