import type { CollectionEntry } from "astro:content";
import { homeAutoCover, homeCategories } from "@/config";
import { PAGE_SIZE } from "@constants/constants";
import { type Category, type Tag, getCategoryList, getTagList } from "@utils/content-utils";

type Post = CollectionEntry<"posts">;

export function autoCover(post: Post, suggested: boolean): boolean {
    if (post.data.image) return false;
    return post.data.autoCover ?? (
        homeAutoCover === "all" || (homeAutoCover === "balanced" && suggested)
    );
}

function selectHighlights(posts: Post[]) {
    // 最新文章保留在主栏首位，即使被选为精选也只能追加到轮播末尾。
    const candidates = posts.slice(1);
    const featured = candidates.filter(post => post.data.featured);
    const highlights = [
        ...featured,
        ...candidates.filter(post => !post.data.featured && post.data.image),
    ].slice(0, Math.max(4, featured.length));
    if (!highlights.length && candidates.length) highlights.push(candidates[0]);
    if (highlights.length && posts[0].data.featured) highlights.push(posts[0]);
    return highlights;
}

type YearGroup = { year: number; count: number; months: number[] };

function groupByYear(posts: Post[]) {
    const years = new Map<number, YearGroup>();
    for (const { data } of posts) {
        const year = data.published.getUTCFullYear();
        const group = years.get(year) ?? { year, count: 0, months: Array(12).fill(0) };
        group.count++;
        group.months[data.published.getUTCMonth()]++;
        years.set(year, group);
    }
    return Array.from(years.values());
}

type HomeFeed = {
    cards: Card[];
    lowerRows: number;
    highlights: Post[];
    popular: Category[];
    years: YearGroup[];
    tagIndex: Tag[];
};

export async function getHomeFeed(posts: Post[]): Promise<HomeFeed> {
    const [categories, tags] = await Promise.all([getCategoryList(posts), getTagList(posts)]);
    const ordered = categories.toSorted((a, b) => b.count - a.count);
    const preferred = homeCategories.map(name => categories.find(c => c.name === name));
    const popular = [...new Set([...preferred.filter(c => c !== undefined), ...ordered])].slice(0, 5);
    const highlights = selectHighlights(posts);
    // 先按文章页截取，再去掉轮播首篇，防止把第二页的首篇提前到首页。
    const entries = posts.slice(0, PAGE_SIZE).filter(post => post !== highlights[0]);
    const cards = await Promise.all(entries.map(async (post, index): Promise<Card> => {
        const { remarkPluginFrontmatter } = await post.render();
        return {
            post,
            minutes: Math.max(1, remarkPluginFrontmatter.minutes || 1),
            illustrated: !!post.data.image || autoCover(post, index === 0),
            slot: "",
            left: false,
            layout: index === 0 ? "lead" : "paired",
        };
    }));
    const lowerRows = arrangeCards(cards);
    return {
        cards, lowerRows, highlights, popular,
        years: groupByYear(posts),
        tagIndex: tags.toSorted((a, b) => b.count - a.count),
    };
}

type Card = {
    post: Post;
    minutes: number;
    illustrated: boolean;
    slot: string;
    left: boolean;
    layout: "lead" | "paired" | "tall" | "wide";
};

// 前两行留给分类栏和首篇文章，其余卡片从第三行起排。
function arrangeCards(cards: Card[]) {
    let row = 3;
    for (let i = 1; i < cards.length; row++) {
        const first = cards[i];
        const second = cards[i + 1];
        const third = cards[i + 2];
        // 连续三篇纯文字或末组仅一张配图时，按文章和站点的封面设置尝试补图。
        if (second && !first.illustrated && !second.illustrated && third?.illustrated === false) {
            first.illustrated = autoCover(first.post, true);
        }
        if (second && !third && first.illustrated !== second.illustrated) {
            const missing = first.illustrated ? second : first;
            missing.illustrated = autoCover(missing.post, true);
        }

        if (second && first.illustrated === second.illustrated) {
            first.left = true;
            first.slot = `${row} / 1`;
            second.slot = `${row} / 2`;
            i += 2;
        } else if (second && third?.illustrated === false) {
            // 一张图与两到三篇文字并排，保持原有阅读顺序和左右列方向。
            const span = cards[i + 3]?.illustrated === false ? 3 : 2;
            const image = first.illustrated ? first : second;
            image.left = image === first;
            image.layout = "tall";
            image.slot = `${row} / ${image.left ? 1 : 2} / span ${span}`;
            const notes = cards.slice(i, i + span + 1).filter(card => card !== image);
            notes.forEach((note, offset) => {
                note.left = !image.left;
                note.slot = `${row + offset} / ${note.left ? 1 : 2}`;
            });
            i += span + 1;
            row += span - 1;
        } else {
            first.layout = "wide";
            first.slot = `${row} / 1 / auto / 3`;
            i++;
        }
    }
    return row - 3;
}
