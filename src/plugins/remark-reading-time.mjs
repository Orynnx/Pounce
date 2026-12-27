import sanitizeHtml from "sanitize-html";

export function estimateReadingTime(tree) {
	let characters = 0;
	let words = 0;
	let images = 0;
	let lines = 0;

	function count(text) {
		const prose = text.replace(/https?:\/\/[^\s<>\p{Script=Han}]+/gu, " ")
			.replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu, () => {
				characters++;
				return " ";
			});
		words += prose.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:[.’'-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
	}

	function visit(node) {
		switch (node.type) {
			case "text":
			case "inlineCode":
				count(node.value);
				break;
			case "code":
				lines += node.value.split(/\r?\n/).filter(line => line.trim()).length;
				break;
			case "image":
			case "imageReference":
				images++;
				break;
			case "html": {
				// Count visible captions, never markup, video fallback text or Mermaid source.
				const text = sanitizeHtml(node.value, {
					allowedTags: [],
					nonTextTags: ["script", "style", "textarea", "option", "video", "iframe", "blog-diagram"],
					transformTags: {
						img: () => {
							images++;
							return { tagName: "img", attribs: {} };
						},
					},
				});
				count(text.replace(/&(?:#\d+|\w+);/g, " "));
				break;
			}
			default:
				node.children?.forEach(visit);
		}
	}
	visit(tree);
	const minutes = characters / 400 + words / 200 + (lines * 2 + images * 5) / 60;
	return { words: characters + words, minutes: Math.max(1, Math.round(minutes)) };
}

export function remarkReadingTime() {
	return (tree, { data }) => {
		Object.assign(data.astro.frontmatter, estimateReadingTime(tree));
	};
}
