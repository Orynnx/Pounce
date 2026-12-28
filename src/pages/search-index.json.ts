import { getEntry } from "astro:content";
import { getSortedPosts } from "@utils/content-utils";
import { getPostUrlBySlug, url } from "@utils/url-utils";
import type { APIRoute } from "astro";
import { profileConfig } from "../config";

export interface SearchIndexItem {
	url: string;
	title: string;
	description: string;
	category: string;
	tags: string[];
	date: string;
	body: string;
}

function toPlainText(raw: string): string {
	return raw
		.replace(/<!--[\s\S]*?-->/g, " ")
		.replace(/```mermaid[\s\S]*?```/gi, " ")
		.replace(/```[^\n]*\n([\s\S]*?)```/g, " $1 ")
		.replace(/::audio\{[^}]*\}/g, " ")
		.replace(/^:::\w*.*$/gm, " ")
		.replace(/^::\w+(\{[^}]*\})?\s*$/gm, " ")
		.replace(/!\[([^\]]*)\]\([^)]*\)/g, " $1 ")
		.replace(/\[([^\]]*)\]\([^)]*\)/g, " $1 ")
		.replace(/<[^>]+>/g, " ")
		.replace(/\|?[\s:-]{3,}\|/g, " ")
		.replace(/[`*_~>#|]+/g, " ")
		.replace(/\s+/g, " ")
		.trim();
}

export const GET: APIRoute = async () => {
	const posts = await getSortedPosts();
	const items: SearchIndexItem[] = posts.map((post) => ({
		url: getPostUrlBySlug(post.slug),
		title: post.data.title,
		description: post.data.description || "",
		category: post.data.category || "",
		tags: post.data.tags || [],
		date: post.data.published.toISOString().slice(0, 10),
		body: toPlainText(post.body || ""),
	}));

	const about = await getEntry("spec", "about");
	if (about) {
		const { badges = [], school, city, projects = [] } = about.data;
		const extras = [
			profileConfig.name,
			profileConfig.bio,
			...badges.map((b) => b.replace(/^:\w+:\s*/, "")),
			city?.name,
			school?.name,
			school?.initials,
			school?.expansion,
			school?.alternate,
			...projects.flatMap((p) => [p.title, p.description]),
		].filter(Boolean);
		items.push({
			url: url("/about/"),
			title: "关于我",
			description: profileConfig.bio || "",
			category: "",
			tags: [],
			date: "",
			body: toPlainText([about.body || "", ...extras].join(" ")),
		});
	}

	return new Response(JSON.stringify(items), {
		headers: {
			"Content-Type": "application/json; charset=utf-8",
		},
	});
};
