import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmdirSync, unlinkSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { GithubCardComponent } from "../src/plugins/rehype-component-github-card.mjs";
import { normalizeRssHtml } from "../src/utils/rss-html.ts";

test("创建文章时保留标题原文和字符串类型", async (t) => {
	// 用 Astro 自己的解析器检查实际生成的文件，不向站点写入测试文章。
	const resolveAstro = createRequire(createRequire(import.meta.url).resolve("astro"));
	const parser = pathToFileURL(resolveAstro.resolve("@astrojs/markdown-remark"));
	const { parseFrontmatter } = await import(parser.href);
	const script = fileURLToPath(new URL("../scripts/new-post.js", import.meta.url));
	const cwd = mkdtempSync(join(tmpdir(), "pounce-posts-"));
	const base = join(cwd, "sites", "template", "content", "posts");
	t.after(() => {
		for (const dir of [base, join(base, ".."), join(base, "../.."), join(cwd, "sites"), cwd]) {
			rmdirSync(dir);
		}
	});
	for (const title of ["2027", "2027-01-01", "true", "hello #2"]) {
		execFileSync(process.execPath, [script, "--template", title], { cwd });
		const path = join(base, title + ".md");
		const generated = readFileSync(path, "utf8");
		unlinkSync(path);
		assert.equal(parseFrontmatter(generated).frontmatter.title, title);
	}
});

test("订阅正文保留音频、互动链接、公式和代码示例", () => {
	const content = normalizeRssHtml(
		'<pounce-audio data-src="/music.mp3" data-title="A &amp; B" data-artist="C"></pounce-audio>' +
			'<iframe src="/lab" title="演示"></iframe>' +
			'<video poster="./cover.webp"><source src="/clip.mp4"></video>' +
			'<span class="katex"><annotation encoding="application/x-tex">x^2</annotation></span>' +
			'<pre><code>::audio{src="音频示例"}</code></pre><script>window.play()</script>',
		new URL("https://example.org/posts/foo/"),
	);
	assert.ok(content.includes('<a href="https://example.org/music.mp3">A &amp; B — C</a>'));
	assert.ok(content.includes('<a href="https://example.org/lab">演示</a>'));
	assert.ok(content.includes('poster="https://example.org/posts/foo/cover.webp"'));
	assert.ok(content.includes('src="https://example.org/clip.mp4"'));
	assert.ok(content.includes("<code>x^2</code>"));
	assert.ok(content.includes("::audio{"));
	assert.doesNotMatch(content, /<iframe|<script|<pounce-audio|<annotation/);
});

test("GitHub 卡片无需 JavaScript 也能打开仓库", () => {
	const card = GithubCardComponent({ repo: "example/repo" }, []);
	const anchor = card.children.find((child) => child.tagName === "a");
	assert.equal(anchor.properties.href, "https://github.com/example/repo");
	assert.equal(anchor.properties.className.includes("fetch-waiting"), false);
	assert.equal(card.children.some((child) => child.tagName === "script"), false);
});
