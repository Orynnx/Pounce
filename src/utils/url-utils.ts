import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";

export function pathsEqual(path1: string, path2: string): boolean {
	const normalizedPath1 = path1.replace(/^\/|\/$/g, "").toLowerCase();
	const normalizedPath2 = path2.replace(/^\/|\/$/g, "").toLowerCase();
	return normalizedPath1 === normalizedPath2;
}

function joinUrl(...parts: string[]): string {
	const joined = parts.join("/");
	return joined.replace(/\/+/g, "/");
}

export function getPostUrlBySlug(slug: string): string {
	return url(`/posts/${slug}/`);
}

export function topicKey(name: string): string {
    // Keep Chinese paths readable. Escape punctuation and reserved filenames.
    return /^[a-z0-9_一-龥-]+$/.test(name) && !/^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/.test(name)
        ? name : "~" + Array.from(name, ch => ch.codePointAt(0)!.toString(16)).join("-");
}

export function categoryName(category: string | null): string {
    return category?.trim() || i18n(I18nKey.uncategorized);
}

export function getTagUrl(tag: string): string {
    return url(`/articles/topic/${topicKey(tag)}/`);
}

export function getCategoryUrl(category: string | null): string {
    return url(`/articles/category/${topicKey(categoryName(category))}/`);
}

export function activeNav(path: string, href: string): boolean {
    return pathsEqual(path, href) || (href === url("/articles/") &&
        (path.startsWith(href) || path.startsWith(url("/posts/"))));
}

export function getDir(path: string): string {
	const lastSlashIndex = path.lastIndexOf("/");
	if (lastSlashIndex < 0) {
		return "/";
	}
	return path.substring(0, lastSlashIndex + 1);
}

export function url(path: string): string {
	return joinUrl("", import.meta.env.BASE_URL, path);
}
