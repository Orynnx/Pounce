import path from "node:path";
import type { ImageMetadata, Page } from "astro";
import { getImage } from "astro:assets";
import type { CollectionEntry } from "astro:content";
import { homeCover } from "@/config";
import { url } from "./url-utils";

type Post = CollectionEntry<"posts">;

const covers = import.meta.glob<ImageMetadata>("../content/posts/**/*.{jpg,jpeg,png,gif,webp,avif,svg}", {
    import: "default",
});

// 分享卡片使用页面已有的图片产物。文章相对路径以 Markdown 文件所在目录为准。
export async function getShareImage(post?: Post): Promise<string> {
    const image = post?.data.image;
    const site = import.meta.env.SITE;
    if (image && /^(?:https?:)?\/\//i.test(image)) return new URL(image, site).href;
    if (image?.startsWith("/")) return new URL(url(image), site).href;

    const cover = post && image && covers[path.posix.join("../content/posts", path.posix.dirname(post.id), image)];
    const src = cover ? await cover() : homeCover.day;
    return new URL((await getImage({ src })).src, site).href;
}

export function sampleTitles(posts: readonly Post[]): string {
    return posts.slice(0, 3).map(post => `《${post.data.title}》`).join("、");
}

export function listingMetadata(name: string, page: Page<Post>) {
    const { currentPage, lastPage, total, data } = page;
    const title = currentPage > 1 ? `${name} · 第 ${currentPage} 页` : name;
    const position = lastPage > 1 ? `第 ${currentPage} 页` : "本页";
    const examples = data.length ? `${position}收录了${sampleTitles(data)}${data.length > 3 ? "等文章" : ""}。` : "";
    return { title, description: `${name}，共 ${total} 篇。${examples}` };
}
