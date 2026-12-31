import { url } from "./url-utils";

export interface SearchIndexItem {
	url: string;
	title: string;
	description: string;
	category: string;
	tags: string[];
	date: string;
	body: string;
}

export interface HighlightSegment {
	text: string;
	hit: boolean;
}

export interface SiteSearchHit {
	url: string;
	title: string;
	category: string;
	date: string;
	score: number;
	segments: HighlightSegment[];
}

const INDEX_URL = url("/search-index.json");
let indexPromise: Promise<SearchIndexItem[]> | null = null;
let cachedItems: SearchIndexItem[] | null = null;

// 桌面搜索和手机抽屉共用一次下载。关闭面板只让本次查询失效，不能取消另一端正在等的索引。
export function loadSearchIndex(): Promise<SearchIndexItem[]> {
	if (cachedItems) return Promise.resolve(cachedItems);
	if (!indexPromise) {
		indexPromise = fetch(INDEX_URL)
			.then((res) => {
				if (!res.ok) throw new Error(`search index HTTP ${res.status}`);
				return res.json() as Promise<SearchIndexItem[]>;
			})
			.then((data) => {
				cachedItems = data;
				return data;
			})
			.catch((err) => {
				indexPromise = null;
				throw err;
			});
	}
	return indexPromise;
}

export function prefetchSearchIndex(): void {
	if (cachedItems || indexPromise) return;
	loadSearchIndex().catch(() => {});
}

export function isSearchIndexReady(): boolean {
	return cachedItems !== null;
}

function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function highlight(text: string, terms: string[]): HighlightSegment[] {
	if (!text || !terms.length) return text ? [{ text, hit: false }] : [];
	const unique = [...new Set(terms)].sort((a, b) => b.length - a.length);
	const pattern = new RegExp(`(${unique.map(escapeRegExp).join("|")})`, "gi");
	const parts = text.split(pattern);
	const lowerSet = new Set(unique.map((t) => t.toLowerCase()));
	return parts
		.filter(Boolean)
		.map((part) => ({ text: part, hit: lowerSet.has(part.toLowerCase()) }));
}

function buildExcerpt(item: SearchIndexItem, terms: string[]): string {
	const body = item.body || "";
	const desc = item.description || "";
	const lowerBody = body.toLowerCase();
	let first = -1;
	for (const term of terms) {
		const idx = lowerBody.indexOf(term);
		if (idx !== -1 && (first === -1 || idx < first)) first = idx;
	}
	if (first === -1) return desc || body.slice(0, 72);
	const start = Math.max(0, first - 22);
	const end = Math.min(body.length, first + 56);
	return (
		(start > 0 ? "…" : "") +
		body.slice(start, end).trim() +
		(end < body.length ? "…" : "")
	);
}

function countOccurrences(haystack: string, needle: string): number {
	let count = 0;
	let pos = 0;
	while ((pos = haystack.indexOf(needle, pos)) !== -1) {
		count++;
		pos += needle.length;
		if (count >= 10) break;
	}
	return count;
}

export function querySearchIndex(
	items: SearchIndexItem[],
	rawQuery: string,
): SiteSearchHit[] {
	const terms = rawQuery
		.trim()
		.toLowerCase()
		.split(/\s+/)
		.filter(Boolean);
	if (!terms.length) return [];

	const hits: SiteSearchHit[] = [];
	for (const item of items) {
		const title = item.title.toLowerCase();
		const category = item.category.toLowerCase();
		const tags = item.tags.map((t) => t.toLowerCase());
		const desc = item.description.toLowerCase();
		const body = item.body.toLowerCase();

		let score = 0;
		let matchedAll = true;
		for (const term of terms) {
			const inTitle = title.includes(term);
			const inCategory = category.includes(term);
			const inTags = tags.some((t) => t.includes(term));
			const inDesc = desc.includes(term);
			const inBody = body.includes(term);
			if (!inTitle && !inCategory && !inTags && !inDesc && !inBody) {
				matchedAll = false;
				break;
			}
			if (title === term) score += 200;
			else if (inTitle) score += 80;
			if (inCategory) score += 35;
			if (inTags) score += 30;
			if (inDesc) score += 18;
			if (inBody) score += 6 + countOccurrences(body, term) * 2;
		}
		if (!matchedAll) continue;

		const excerpt = buildExcerpt(item, terms);
		hits.push({
			url: item.url,
			title: item.title,
			category: item.category,
			date: item.date,
			score,
			segments: highlight(excerpt, terms),
		});
	}

	return hits.sort((a, b) => b.score - a.score || b.date.localeCompare(a.date));
}
