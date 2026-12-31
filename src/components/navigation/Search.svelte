<script lang="ts">
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import Icon from "@iconify/svelte/dist/OfflineIcon.svelte";
import icons from "../../nav-icons.json";
import {
	loadSearchIndex,
	prefetchSearchIndex,
	querySearchIndex,
	type SiteSearchHit,
} from "@utils/site-search";
import { onMount } from "svelte";
import { setPanelOpen } from "@utils/nav-panels";

let keyword = "";
let result: SiteSearchHit[] = [];
let activeQuery = "";
// 防抖时保留原来的列表，只有与输入相符的已完成查询才能被选中。
let resultQuery = "";
let activeIndex = -1;
let isSearching = false;
let loadError = false;
let debounceTimer = 0;
let seq = 0;
let desktopInput: HTMLInputElement;
let mobileInput: HTMLInputElement;
let panelEl: HTMLDivElement;
let restoringFocus = false;

const isDesktopView = () =>
	typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches;

const closePanel = () => setPanelOpen("search-panel", false);
const openPanel = () => setPanelOpen("search-panel", true);

function cancelSearch() {
    window.clearTimeout(debounceTimer);
    seq++;
    activeIndex = -1;
    isSearching = false;
}

function togglePanel() {
    if (!panelEl.inert) {
        closePanel();
        return;
    }
    prefetchSearchIndex();
    openPanel();
    if (keyword.trim()) runSearch(keyword, false);
    requestAnimationFrame(() => {
        if (!panelEl.inert) mobileInput?.focus();
    });
}

async function runSearch(raw: string, desktop: boolean) {
	const query = raw.trim();
	const id = ++seq;
	window.clearTimeout(debounceTimer);
	activeQuery = query;
	activeIndex = -1;
	loadError = false;

	if (!query) {
		result = [];
		isSearching = false;
		if (desktop) closePanel();
		return;
	}

	isSearching = true;

	try {
		const items = await loadSearchIndex();
		if (id !== seq) return;
		result = querySearchIndex(items, query);
		resultQuery = query;
	} catch {
		if (id !== seq) return;
		result = [];
		loadError = true;
	} finally {
		if (id === seq) isSearching = false;
	}
}

function scheduleSearch(raw: string, desktop: boolean) {
    // 输入一变化就让旧任务失效，防抖回调只算结果，不能重新打开已关闭的面板。
    cancelSearch();
    const query = raw.trim();
    if (!query) {
        runSearch("", desktop);
        return;
    }
    activeQuery = query;
    loadError = false;
    isSearching = true;
    if (desktop) openPanel();
    debounceTimer = window.setTimeout(() => runSearch(raw, desktop), 60);
}

function clearKeyword(desktop: boolean) {
    keyword = "";
    runSearch("", desktop);
    (desktop ? desktopInput : mobileInput)?.focus();
}

function handleKeydown(e: KeyboardEvent, desktop: boolean) {
	if (e.key === "Escape") {
		e.preventDefault();
		closePanel();
		if (desktop) desktopInput?.blur();
		else document.getElementById("search-switch")?.focus();
		return;
	}
	if (isSearching || !result.length || resultQuery !== keyword.trim()) return;
	if (e.key === "ArrowDown" || e.key === "ArrowUp") {
		e.preventDefault();
		openPanel();
		activeIndex = e.key === "ArrowDown"
			? (activeIndex + 1) % result.length
			: activeIndex <= 0 ? result.length - 1 : activeIndex - 1;
		panelEl.querySelectorAll("a.search-item")[activeIndex]?.scrollIntoView({ block: "nearest" });
	} else if (e.key === "Enter" && activeIndex >= 0) {
		// 程序触发的 click 不受 inert 约束，关闭中的面板仍可能有布局框。
		const link = panelEl.querySelectorAll<HTMLAnchorElement>("a.search-item")[activeIndex];
		if (!link || link.closest("[inert]") || !link.getClientRects().length) return;
		e.preventDefault();
		link.click();
	}
}

onMount(() => {
    const panel = panelEl;
    // 输入框原有的 Escape 逻辑优先，结果链接和重试按钮也应能回到搜索入口。
    function escapePanel(event: KeyboardEvent) {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        event.preventDefault();
        closePanel();
        restoringFocus = true;
        (isDesktopView() ? desktopInput : document.getElementById("search-switch"))?.focus();
        restoringFocus = false;
    }
    panel.addEventListener("keydown", escapePanel);
    panel.addEventListener("panel:close", cancelSearch);
    document.addEventListener("swup:page:view", closePanel);
    return () => {
        cancelSearch();
        panel.removeEventListener("keydown", escapePanel);
        panel.removeEventListener("panel:close", cancelSearch);
        document.removeEventListener("swup:page:view", closePanel);
    };
});
</script>

<!-- search bar for desktop view -->
<div id="search-bar" class="hidden lg:flex relative transition-all items-center h-11 mr-2 rounded-lg
      bg-black/[0.04] hover:bg-black/[0.06] focus-within:bg-black/[0.06]
      dark:bg-white/5 dark:hover:bg-white/10 dark:focus-within:bg-white/10
">
    <Icon icon={icons["search"]} class="iconify iconify--material-symbols absolute left-3 text-[1.25rem] pointer-events-none transition text-[var(--secondary-text)]"></Icon>
    <input bind:this={desktopInput}
           type="search"
           aria-label={i18n(I18nKey.search)}
           placeholder={i18n(I18nKey.search)}
           bind:value={keyword}
           on:focus={() => {
               if (restoringFocus) return;
               prefetchSearchIndex();
               if (keyword.trim()) { openPanel(); runSearch(keyword, true); }
           }}
           on:input={(e) => scheduleSearch((e.currentTarget as HTMLInputElement).value, true)}
           on:keydown={(e) => handleKeydown(e, true)}
           class="search-input transition-all pl-10 pr-8 text-sm bg-transparent outline-0
         h-full w-40 active:w-60 focus:w-60 text-[var(--ink)]"
    >
    {#if keyword}
        <button type="button" class="clear-btn" aria-label="清空搜索" on:click={() => clearKeyword(true)}>
            <Icon icon={icons["close-rounded"]} class="iconify iconify--material-symbols text-[1rem]"></Icon>
        </button>
    {/if}
</div>

<!-- toggle btn for phone/tablet view -->
<button on:click={togglePanel} on:pointerenter={prefetchSearchIndex}
        aria-label={i18n(I18nKey.search)} aria-controls="search-panel" aria-expanded="false" id="search-switch"
        class="btn-plain scale-animation lg:!hidden rounded-lg w-11 h-11 active:scale-90">
    <Icon icon={icons["search"]} class="iconify iconify--material-symbols text-[1.25rem]"></Icon>
</button>

<!-- search panel -->
<div inert bind:this={panelEl} id="search-panel" class="float-panel float-panel-closed search-panel absolute md:w-[30rem]
top-20 left-4 md:left-[unset] right-4 shadow-2xl rounded-2xl p-2">

    <!-- search bar inside panel for phone/tablet -->
    <div id="search-bar-inside" class="flex relative lg:hidden transition-all items-center h-11 rounded-xl
      bg-black/[0.04] hover:bg-black/[0.06] focus-within:bg-black/[0.06]
      dark:bg-white/5 dark:hover:bg-white/10 dark:focus-within:bg-white/10
  ">
        <Icon icon={icons["search"]} class="iconify iconify--material-symbols absolute left-3 text-[1.25rem] pointer-events-none transition text-[var(--secondary-text)]"></Icon>
        <input bind:this={mobileInput}
               type="search"
               aria-label={i18n(I18nKey.search)}
               placeholder={i18n(I18nKey.search)}
               bind:value={keyword}
               on:focus={prefetchSearchIndex}
               on:input={(e) => scheduleSearch((e.currentTarget as HTMLInputElement).value, false)}
               on:keydown={(e) => handleKeydown(e, false)}
               class="search-input pl-10 pr-9 w-full h-full text-sm bg-transparent outline-0 text-[var(--ink)]"
        >
        {#if keyword}
            <button type="button" class="clear-btn" aria-label="清空搜索" on:click={() => clearKeyword(false)}>
                <Icon icon={icons["close-rounded"]} class="iconify iconify--material-symbols text-[1rem]"></Icon>
            </button>
        {/if}
    </div>

    <!-- search results -->
    {#if isSearching && !result.length}
        <p class="search-status">搜索中…</p>
    {:else if loadError}
        <p class="search-status">搜索索引加载失败，<button type="button" class="retry-btn" on:click={() => runSearch(activeQuery, isDesktopView())}>点击重试</button></p>
    {:else if activeQuery && !result.length}
        <p class="search-status">没有找到「{activeQuery}」相关内容</p>
    {:else}
        {#each result as item, i (item.url)}
            <a href={item.url}
               inert={resultQuery !== activeQuery}
               class="search-item transition first-of-type:mt-2 lg:first-of-type:mt-0 group block
       rounded-[var(--radius-medium)] text-lg px-3 py-2 hover:bg-[var(--btn-plain-bg-hover)] active:bg-[var(--btn-plain-bg-active)]"
               class:is-active={i === activeIndex}
               on:click={closePanel}>
                <div class="transition text-90 inline-flex items-center gap-1 font-bold group-hover:text-[var(--btn-content)]">
                    {item.title}<Icon icon={icons["chevron-right"]} class="iconify iconify--fa6-solid transition text-[0.72rem] translate-x-0.5 text-[var(--btn-content)]"></Icon>
                </div>
                {#if item.category || item.date}
                    <div class="text-xs text-50 mt-0.5">{[item.category, item.date].filter(Boolean).join(" · ")}</div>
                {/if}
                {#if item.segments.length}
                    <div class="transition text-sm text-50 mt-0.5 leading-relaxed">
                        {#each item.segments as seg}{#if seg.hit}<mark>{seg.text}</mark>{:else}{seg.text}{/if}{/each}
                    </div>
                {/if}
            </a>
        {/each}
    {/if}
</div>

<style>
  input::placeholder { color: var(--secondary-text); opacity: 1; }
  input:focus { outline: 0; }
  .search-input::-webkit-search-cancel-button { display: none; }
  .search-panel {
    max-height: calc(100vh - 100px);
    overflow-y: auto;
  }
  .clear-btn {
    position: absolute;
    right: 0.4rem;
    display: grid;
    place-items: center;
    width: 1.75rem;
    height: 1.75rem;
    border-radius: 999px;
    color: var(--secondary-text);
    transition: background-color 0.15s, color 0.15s;
  }
  .clear-btn:hover {
    background: var(--btn-plain-bg-hover);
    color: var(--ink);
  }
  .search-status {
    padding: 0.85rem 0.75rem;
    text-align: center;
    font-size: 0.875rem;
    color: var(--secondary-text);
  }
  .retry-btn {
    color: var(--btn-content);
    text-decoration: underline;
    text-underline-offset: 2px;
  }
  .search-item.is-active {
    background: var(--btn-plain-bg-hover);
  }
</style>
