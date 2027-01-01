import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { ImageMetadata } from "astro";
import { getImage } from "astro:assets";
import { imageMetadata } from "astro/assets/utils";

export type CardImage = { first: boolean } & (
	| { layout: "pocket"; aspect: number }
	| { layout: "lead" | "paired" | "tall" | "wide" | "feature" }
);

// public 里的海报也可能用于正文和视频。只读卡片实际用到的文件，
// 避免把整个 public 目录的原图再打包进 _astro。文件内容参与缩略图缓存键。
async function publicImage(src: string): Promise<ImageMetadata | undefined> {
	if (!/^\/[^/].*\.(jpe?g|png|webp|avif)$/i.test(src)) return;
	const dir = path.resolve("public");
	const file = path.resolve(dir, "." + src);
	if (!file.startsWith(dir + path.sep)) return;
	const bytes = await readFile(file).catch(() => null);
	if (!bytes) return;
	// 动态 PNG、WebP 和 AVIF 沿用原文件，避免缩略图只剩第一帧。
	if (bytes.includes("acTL") || bytes.includes("ANIM") || bytes.includes("avis")) return;
	const data = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const version = createHash("sha256").update(data).digest("hex").slice(0, 16);
	return { ...await imageMetadata(data, src), src: src + "?v=" + version };
}

function cardSizes(image: ImageMetadata, card: CardImage): string {
	const ratio = image.width / image.height;
	// object-fit:cover 会裁掉横图两侧。按整张图缩放后的宽度选源，额外为细线和放大动画留余量。
	if (card.layout === "pocket") {
		// 两边各 12px，双栏中间还有 10px。浏览器会在此基础上乘以像素密度。
		const scale = 1.55 * Math.max(1, ratio / card.aspect);
		const slot = `calc(${(50 * scale).toFixed(2)}vw - ${(17 * scale).toFixed(2)}px)`;
		// 低倍屏的双栏卡片经两次缩放后，小字和网点会发糊，这时保留原图。
		return `(max-resolution: 1.25dppx) ${image.width}px, ${slot}`;
	}
	// 桌面卡片高度随文案浮动。刚好 768px 时精选区和末张卡片都有可能横跨整行。
	const feature = card.layout === "feature";
	const column = feature ? "clamp(510px,59vw,740px)" : "min(57vw,630px)";
	const height = feature ? 330 : card.layout === "tall" ? 485 : 355;
	return `(max-width: 768px) 150vw, max(${column},${Math.ceil(ratio * height)}px)`;
}

export async function cardImageProps(source: ImageMetadata | string, card: CardImage) {
	// 文章配图沿用原先的 Astro 输出，小图和高倍屏可以直接复用，不再压缩一遍。
	const original = typeof source === "string" ? null : await getImage({ src: source });
	const image = typeof source === "string" ? await publicImage(source) : original?.options.src;
	if (!image || typeof image === "string") return;
	const { width, height, format } = image;
	const src = original?.src ?? String(source);
	const base = { src, width, height, srcset: undefined, sizes: undefined };
	if (!["jpeg", "jpg", "png", "webp", "avif"].includes(format)) return base;
	const widths = [384, 640, 800, 960, 1200].filter(size => size <= width * 0.7);
	if (!widths.length || (import.meta.env.DEV && !original)) return base;
	const candidates = await Promise.all(widths.map(async size => {
		const result = await getImage({ src: typeof source === "string" ? image : source, width: size, quality: 88 });
		return `${result.src} ${size}w`;
	}));
	candidates.push(`${src} ${width}w`);
	return { ...base, srcset: candidates.join(", "), sizes: cardSizes(image, card) };
}
