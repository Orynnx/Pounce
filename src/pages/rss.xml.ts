import rss from "@astrojs/rss";
import { getSortedPosts } from "@utils/content-utils";
import { url } from "@utils/url-utils";
import type { APIContext } from "astro";
import { experimental_AstroContainer } from "astro/container";
import { normalizeRssHtml } from "../utils/rss-html";
import { siteConfig } from "@/config";

export async function GET(context: APIContext): Promise<Response> {
	const site = context.site!;
	const blog = await getSortedPosts();
	const container = await experimental_AstroContainer.create();

	const items = await Promise.all(
		blog.map(async (post) => {
			const { Content } = await post.render();
			const rendered = await container.renderToString(Content);
			const link = url(`/posts/${post.slug}/`);
			return {
				title: post.data.title,
				pubDate: post.data.published,
				description: post.data.description || "",
				link,
				content: normalizeRssHtml(rendered, new URL(link, site)),
			};
		}),
	);

	return rss({
		title: siteConfig.title,
		description: siteConfig.subtitle || "No description",
		site,
		items,
		customData: `<language>${siteConfig.lang}</language>`,
	});
}
