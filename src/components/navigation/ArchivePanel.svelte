<script lang="ts">
import { tick } from "svelte";
import { getPostUrlBySlug, url } from "../../utils/url-utils";
import I18nKey from "../../i18n/i18nKey";
import { i18n } from "../../i18n/translation";

interface Post {
    slug:string; title:string; tags:string[]; category?:string|null; published:Date;
    cover:string; description:string;
}
export let sortedPosts:Post[] = [];
const modes = [
    {id:"annual", label:"年鉴", path:"M3 4h18v16H3zM3 10h18M10 10v10M14 14h4M14 17h4"},
    {id:"index", label:"索引", path:"M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12"}
];
const date = (p:Post) => p.published.toISOString().slice(0,10);
const params = new URLSearchParams(location.search);
const tags = params.getAll("tag"), categories = params.getAll("category");
const year = params.get("year");
const filtered = !!(year || tags.length || categories.length || params.get("uncategorized"));
const posts = sortedPosts.filter(p =>
    (!year || date(p).slice(0,4) === year) &&
    (!tags.length || p.tags.some(t=>tags.includes(t))) &&
    (!categories.length || (p.category && categories.includes(p.category))) &&
    (!params.get("uncategorized") || !p.category)
);
let preferred = params.get("view");
try { preferred ||= localStorage.getItem("archive-view"); } catch {}
let mode = modes.find(m=>m.id===preferred)?.id ?? (innerWidth<768 ? "index" : "annual");
let root:HTMLElement;
let generation = 0;

function saveView(){
    const link = new URL(location.href);
    link.searchParams.set("view",mode);
    // 旧版分页链接只保留筛选条件。
    link.searchParams.delete("shelf");
    history.replaceState({...history.state, url:link.pathname+link.search+link.hash},"",link);
}

function color(p:Post) {
    const seed = Array.from(p.slug).reduce((n,c)=> (Math.imul(n,31)+c.charCodeAt(0))>>>0, 7);
    const tones = [
        ["var(--solid-action)","#fff"],["#f1d39c","#39291c"],["#285c57","#fff8df"],
        ["#b7432d","#fff7dc"],["#a5c3ea","#142947"],["#222e46","#ffdf80"],
        ["#f1e7d3","#3a3430"],["#603e66","#ffebce"]
    ];
    const [paper,ink] = tones[seed%tones.length];
    const patterns = [
        "repeating-linear-gradient(122deg,transparent 0 10px,var(--type) 10px 12px)",
        "repeating-radial-gradient(ellipse at 100% 0%,transparent 0 7%,var(--type) 7.2% 8%,transparent 8.2% 12%)",
        "radial-gradient(circle at 30% 38%, var(--type) 0 15%,transparent 15.5%),linear-gradient(155deg,transparent 0 57%,var(--type) 57.5% 73%,transparent 73.5%)",
    ];
    return `--print:${patterns[seed%patterns.length]};--cover:${paper};--type:${ink}`;
}
async function change(next:string) {
    if (next === mode) return;
    const run = ++generation;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const before = new Map<Element,DOMRect>();
    if (!reduce) {
        const rows = root.querySelectorAll(".volumes > *");
        for (const row of rows) before.set(row,row.getBoundingClientRect());
        for (const row of rows) row.getAnimations().forEach(anim=>anim.cancel());
    }
    mode = next;
    try { localStorage.setItem("archive-view",next); } catch {}
    saveView();
    await tick();
    if (run!==generation || reduce) return;
    // 年份与条目同步对齐。展开时按行距揭开摘要，避免相邻两行的文字相撞。
    const moves = Array.from(before,([el,old])=>({el,old,rect:el.getBoundingClientRect()}));
    for (const {el,old,rect} of moves) {
        if (Math.min(old.top,rect.top)>innerHeight) continue;
        const dy=old.top-rect.top;
        const crop=Math.max(0,rect.height-old.height);
        if (!dy && !crop) continue;
        el.animate([
            {transform:`translateY(${dy}px)`,clipPath:`inset(0 0 ${crop}px)`},
            {transform:"none",clipPath:"inset(0)"}
        ],{duration:285,easing:"cubic-bezier(.2,.75,.2,1)"});
    }
}
</script>

<section class="archive card-base" bind:this={root} data-mode={mode}>
    <header>
        <h1>{year || i18n(I18nKey.archive)} <small>{posts.length} 篇</small></h1>
        {#if filtered}<a class="reset" href={url("/archive/")}>清除筛选</a>{/if}
        {#if posts.length}
        <div class="modes" role="group" aria-label="归档视图">
            {#each modes as m}
                <button type="button" aria-pressed={mode===m.id} on:click={()=>change(m.id)}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d={m.path}/></svg>{m.label}
                </button>
            {/each}
        </div>
        {/if}
    </header>
    {#if !posts.length}<p class="empty">暂无文章</p>
    {:else}
        <div class="volumes">
            {#each posts as p,i (p.slug)}
                {#if !i || date(posts[i-1]).slice(0,4)!==date(p).slice(0,4)}
                    <h2>{date(p).slice(0,4)}</h2>
                {/if}
                <a class="volume" href={getPostUrlBySlug(p.slug)}>
                    <div class="binding">
                        {#if mode==="index"}<time datetime={date(p)}>{date(p).slice(5).replace("-", " / ")}</time>{/if}
                        <div class="caption">
                            {#if mode==="annual"}
                                <div class="dateline">
                                    <time datetime={date(p)}>{Number(date(p).slice(5,7))}月{Number(date(p).slice(8))}日</time>
                                    {#if p.category}<small>{p.category}</small>{/if}
                                </div>
                            {/if}
                            <b>{p.title}</b>
                            {#if mode==="annual" && p.description}<p>{p.description}</p>{/if}
                        </div>
                        {#if mode==="index"}
                            <small>{p.category || ""}</small>
                        {:else if p.cover}
                            <img src={p.cover} loading="lazy" alt="" />
                        {:else}
                            <span class="pattern" style={color(p)}></span>
                        {/if}
                    </div>
                </a>
            {/each}
        </div>
    {/if}
</section>

<style>
.archive{padding:clamp(16px,3vw,32px);color:var(--ink);container-type:inline-size}
header,.modes,button{display:flex;align-items:center}
header{gap:12px;flex-wrap:wrap}
h1,h2,b{font-weight:800;letter-spacing:-.035em;line-height:1.3}
h1{font-size:1.85rem}
small,time,.reset{font-size:.82rem;font-weight:600;letter-spacing:0;line-height:1.5;color:var(--secondary-text)}
.reset{color:var(--btn-content)}
.modes{margin-left:auto;background:var(--btn-regular-bg);border-radius:var(--radius-medium);padding:4px;gap:4px}
button{gap:6px;padding:8px 13px;font-size:.9rem;border-radius:var(--radius-small);font-weight:700;color:var(--secondary-text)}
button:hover{background:var(--selected-surface)}
button[aria-pressed=true]{background:var(--solid-action);color:white}
button svg{width:17px;height:17px}
a:focus-visible,button:focus-visible{outline:3px solid var(--primary);outline-offset:3px}
.volume{display:block;min-width:0}
.binding{display:flex;align-items:center;gap:16px}
.caption{min-width:0;flex:1;overflow-wrap:anywhere}
.caption b{display:block}
time{font-variant-numeric:tabular-nums}
.empty{padding:4rem 0;text-align:center}
.pattern{display:block;background:var(--print),var(--cover)}
.caption p{color:var(--secondary-text);font-size:.9rem;line-height:1.7;overflow-wrap:anywhere}
.volumes h2{font-size:1.8rem;margin:26px 0 8px;color:var(--btn-content)}
.volume .binding{padding:13px 4px;border-top:1px solid color-mix(in srgb,var(--ink) 14%,transparent)}
.volume:is(:hover,:focus-visible) b{color:var(--btn-content);text-decoration:underline;text-underline-offset:4px}
[data-mode=annual] .binding img,[data-mode=annual] .pattern{width:22%;aspect-ratio:1.55;object-fit:cover;border-radius:var(--radius-small)}
[data-mode=annual] .caption b{font-size:1.2rem;margin-bottom:6px}
.dateline{display:flex;align-items:center;gap:10px;margin-bottom:5px}
.dateline small{display:flex;align-items:center;gap:10px;color:var(--btn-content);overflow-wrap:anywhere}
.dateline small::before{content:"";width:3px;height:3px;border-radius:50%;background:currentColor;opacity:.6}
.dateline time{flex:none}
[data-mode=annual] .caption p{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
[data-mode=index] .binding small{max-width:16%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
@media(prefers-reduced-motion:no-preference){
    button{transition:background-color .2s,color .2s}
}
@container(max-width:540px){
    .modes{margin:0}
    button{padding:7px 10px}
    .binding{gap:10px}
    [data-mode=annual] .binding{flex-wrap:wrap}
    [data-mode=annual] .caption{flex-basis:55%}
}
</style>
