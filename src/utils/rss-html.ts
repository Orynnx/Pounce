import sanitizeHtml from "sanitize-html";

function stripInvalidXmlChars(str: string): string {
	return str.replace(
		// biome-ignore lint/suspicious/noControlCharactersInRegex: https://www.w3.org/TR/xml/#charsets
		/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F\uFDD0-\uFDEF\uFFFE\uFFFF]/g,
		"",
	);
}

function absolutizeUrl(value: string, site: URL): string {
	if (!value || /^(https?:|mailto:|tel:|data:|#)/i.test(value)) return value;
	try {
		return new URL(value, site).href;
	} catch {
		return value;
	}
}

function decodeAttr(value: string): string {
	return value
		.replace(/&amp;/g, "&")
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">");
}

function escapeAttr(value: string): string {
	return value
		.replace(/&/g, "&amp;")
		.replace(/"/g, "&quot;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;");
}

function escapeText(value: string): string {
	return value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;");
}

function replaceKatex(input: string): string {
	let html = input;
	let searchFrom = 0;
	while (searchFrom < html.length) {
		const match = html.slice(searchFrom).match(/<span\b[^>]*class="[^"]*\bkatex(?:-display)?\b[^"]*"[^>]*>/i);
		if (!match || match.index === undefined) break;
		const start = searchFrom + match.index;
		const openTag = match[0];
		const isDisplay = /\bkatex-display\b/i.test(openTag);
		let depth = 1;
		let pos = start + openTag.length;
		const tagRe = /<\/?span\b[^>]*>/gi;
		tagRe.lastIndex = pos;
		let end = -1;
		for (let t = tagRe.exec(html); t; t = tagRe.exec(html)) {
			if (t[0].startsWith("</")) depth -= 1;
			else depth += 1;
			if (depth === 0) {
				end = t.index + t[0].length;
				break;
			}
		}
		if (end === -1) break;
		const block = html.slice(start, end);
		const texMatch = block.match(
			/<annotation\b[^>]*encoding="application\/x-tex"[^>]*>([\s\S]*?)<\/annotation>/i,
		);
		if (!texMatch) {
			searchFrom = end;
			continue;
		}
		const tex = texMatch[1].trim();
		const replacement = isDisplay
			? `<pre><code>${tex}</code></pre>`
			: `<code>${tex}</code>`;
		html = html.slice(0, start) + replacement + html.slice(end);
		searchFrom = start + replacement.length;
	}
	return html;
}

export function normalizeRssHtml(rawHtml: string, site: URL): string {
	let html = stripInvalidXmlChars(rawHtml);

	// 阅读器不能执行播放器脚本，保留可直接打开的音频链接和曲目信息。
	html = html.replace(
		/<pounce-audio\b([^>]*)>[\s\S]*?<\/pounce-audio>/gi,
		(_, attrs: string) => {
			const srcMatch = attrs.match(/\bdata-src="([^"]*)"/i);
			const titleMatch = attrs.match(/\bdata-title="([^"]*)"/i);
			const artistMatch = attrs.match(/\bdata-artist="([^"]*)"/i);
			const src = srcMatch ? absolutizeUrl(decodeAttr(srcMatch[1]), site) : "";
			const title = titleMatch ? decodeAttr(titleMatch[1]) : "音频";
			const artist = artistMatch ? decodeAttr(artistMatch[1]) : "";
			const label = artist ? `${title} — ${artist}` : title;
			if (!src) return `<p>${escapeText(label)}</p>`;
			return `<p><a href="${escapeAttr(src)}">${escapeText(label)}</a></p>`;
		},
	);

	// 保留公式的 TeX，避免阅读器重复展示 MathML 与渲染文本。
	html = replaceKatex(html);

	// 去掉标题旁的装饰链接和仅用于网页的脚本、样式。
	html = html.replace(/<a\b[^>]*class="[^"]*\banchor\b[^"]*"[^>]*>[\s\S]*?<\/a>/gi, "");
	html = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
	html = html.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "");

	const allowedTags = sanitizeHtml.defaults.allowedTags.concat([
		"img",
		"figure",
		"figcaption",
		"details",
		"summary",
		"video",
		"source",
		"audio",
		"sup",
		"sub",
		"section",
	]);

	function resolveUrls(tagName: string, attrs: Record<string, string>) {
		const attribs = { ...attrs };
		for (const key of ["href", "src", "poster"]) {
			if (attribs[key]) attribs[key] = absolutizeUrl(attribs[key], site);
		}
		return { tagName, attribs };
	}

	return sanitizeHtml(html, {
		allowedTags,
		allowedAttributes: {
			...sanitizeHtml.defaults.allowedAttributes,
			a: ["href", "title", "id"],
			img: ["src", "alt", "title", "width", "height"],
			video: ["src", "poster", "controls", "width", "height"],
			audio: ["src", "controls"],
			source: ["src", "type"],
			li: ["id"],
			section: ["class"],
			sup: ["id"],
			ol: ["start"],
		},
		transformTags: {
			a: resolveUrls,
			img: resolveUrls,
			video: resolveUrls,
			audio: resolveUrls,
			source: resolveUrls,
			iframe: (_, attrs) => ({
				tagName: "a",
				attribs: { href: absolutizeUrl(attrs.src || "", site) },
				text: attrs.title || "打开互动内容",
			}),
		},
	});
}
