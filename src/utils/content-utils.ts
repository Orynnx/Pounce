import { type CollectionEntry, getCollection } from "astro:content";
import { categoryName, getCategoryUrl } from "@utils/url-utils.ts";

type Post = CollectionEntry<"posts">;

function getVisiblePosts() {
    return getCollection("posts", ({ data }) => !import.meta.env.PROD || !data.draft);
}

async function getRawSortedPosts() {
    const posts = await getVisiblePosts();
    // 同一天发布的文章保留集合中的先后顺序。
    return posts.toSorted((a, b) => b.data.published.getTime() - a.data.published.getTime());
}

export async function getSortedPosts(): Promise<Post[]> {
    const posts = await getRawSortedPosts();
    // 相邻文章取决于本次排序，不能写回内容集合的原始数据。
    return posts.map((post, i) => {
        const newer = posts[i - 1];
        const older = posts[i + 1];
        return {
            ...post,
            data: {
                ...post.data,
                ...(newer && { nextSlug: newer.slug, nextTitle: newer.data.title }),
                ...(older && { prevSlug: older.slug, prevTitle: older.data.title }),
            },
        };
    });
}

export type PostForList = Pick<Post, "slug" | "data">;
export async function getSortedPostsList(): Promise<PostForList[]> {
    return (await getRawSortedPosts()).map(({ slug, data }) => ({ slug, data }));
}

export type Tag = { name: string; count: number };
export type Category = { name: string; count: number; url: string };

function alphabetical(counts: Map<string, number>): Tag[] {
    return Array.from(counts, ([name, count]) => ({ name, count }))
        .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
}

export async function getTagList(posts?: readonly Post[]): Promise<Tag[]> {
    const counts = new Map<string, number>();
    for (const { data } of posts ?? await getVisiblePosts()) {
        for (const tag of new Set(data.tags)) {
            counts.set(tag, (counts.get(tag) ?? 0) + 1);
        }
    }
    return alphabetical(counts).filter(tag => tag.count > 1);
}

export async function getCategoryList(posts?: readonly Post[]): Promise<Category[]> {
    const counts = new Map<string, number>();
    for (const { data } of posts ?? await getVisiblePosts()) {
        const name = data.category ? data.category.trim() : categoryName(null);
        counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return alphabetical(counts).map(category => ({
        ...category,
        url: getCategoryUrl(category.name),
    }));
}
