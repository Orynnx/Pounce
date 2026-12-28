import { parseFile, selectCover } from "music-metadata";
import sharp from "sharp";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { copyFile, mkdir, realpath, writeFile } from "node:fs/promises";
import { basename, dirname, extname, resolve, sep } from "node:path";
import { visit } from "unist-util-visit";

// Astro runs inside the selected profile's generated .work directory.
async function asset(value, post, audio) {
	if (!value) return {};
	if (/^https?:\/\//i.test(value)) return { url: value };
	const absolute = value.startsWith("/");
	const base = resolve(absolute ? "public" : "src/content");
	const file = await realpath(
		resolve(absolute ? base : dirname(post), absolute ? value.slice(1) : value),
	);
	const ext = extname(file).toLowerCase();
	if (
		!file.startsWith(base + sep) ||
		!(audio ? ext === ".mp3" : /^\.(png|jpe?g|webp|avif|gif)$/.test(ext))
	) {
		throw new Error("Invalid audio asset: " + value);
	}
	if (absolute) return { file, url: value };
	// Keep URLs stable across clean checkouts and cached Markdown renders.
	const hash = createHash("sha256");
	for await (const chunk of createReadStream(file)) hash.update(chunk);
	const id = hash.digest("hex").slice(0, 20);
	const url = "/_tracks/" + id + ext;
	await copyFile(file, "public" + url);
	return { file, url };
}

async function prepare(node, post) {
	const attrs = node.attributes || {};
	if (!attrs.src) throw new Error("::audio needs src in " + post);
	await mkdir("public/_tracks", { recursive: true });
	const source = await asset(attrs.src, post, true);
	const manual = await asset(attrs.cover, post, false);
	let cover = manual.url;
	let title = attrs.title,
		artist = attrs.artist,
		duration;
	if (source.file) {
		const metadata = await parseFile(source.file, {
			duration: true,
			skipCovers: !!cover,
		});
		title ||= metadata.common.title;
		artist ||= metadata.common.artist;
		duration = metadata.format.duration;
		const picture =
			metadata.common.picture?.find((item) => item.type === "Cover (front)") ??
			selectCover(metadata.common.picture);
		if (!cover && picture) {
			const id = createHash("sha256")
				.update(picture.data)
				.digest("hex")
				.slice(0, 20);
			const url = "/_tracks/" + id + ".webp";

			try {
				const bytes = await sharp(picture.data)
					.rotate()
					.resize(432, 432, { fit: "inside", withoutEnlargement: true })
					.webp()
					.toBuffer();
				await writeFile("public" + url, bytes);
				cover = url;
			} catch {
				console.warn("Cannot decode MP3 cover:", attrs.src);
			}
		}
	}
	title ||= basename(attrs.src.split(/[?#]/)[0]).replace(/\.mp3$/i, "");
	node.data = {
		hName: "pounce-audio",
		hProperties: {
			"data-src": source.url,
			"data-title": title,
			"data-artist": artist || "",
			"data-cover": cover || "",
			"data-duration": duration || 0,
		},
	};
	node.children = [
		{
			type: "link",
			url: source.url,
			children: [{ type: "text", value: title }],
		},
	];
}

export function remarkAudio() {
	return async (tree, file) => {
		const tracks = [];
		visit(tree, "leafDirective", (node) => {
			if (node.name === "audio") tracks.push(node);
		});
		for (const node of tracks) await prepare(node, file.path);
	};
}
