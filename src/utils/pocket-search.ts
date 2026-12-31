import { loadSearchIndex, prefetchSearchIndex, querySearchIndex, type SiteSearchHit } from "./site-search";

function renderMobileHits(container: HTMLElement, hits: SiteSearchHit[]) {
  container.replaceChildren(
    ...hits.map((item) => {
      const a = document.createElement("a");
      a.className = "p-search-hit";
      a.href = item.url;
      const head = document.createElement("div");
      head.className = "p-search-head";
      const strong = document.createElement("strong");
      strong.textContent = item.title;
      head.append(strong);
      if (item.category || item.date) {
        const meta = document.createElement("small");
        meta.textContent = [item.category, item.date].filter(Boolean).join(" · ");
        head.append(meta);
      }
      a.append(head);
      if (item.segments.length) {
        const excerpt = document.createElement("span");
        excerpt.className = "p-search-excerpt";
        for (const seg of item.segments) {
          if (seg.hit) {
            const mark = document.createElement("mark");
            mark.textContent = seg.text;
            excerpt.append(mark);
          } else {
            excerpt.append(seg.text);
          }
        }
        a.append(excerpt);
      }
      return a;
    }),
  );
}

// 抽屉常驻，关闭后保留上次查询。只有最近一次输入可以更新结果。
export function bindPocketSearch(pane: HTMLElement): () => void {
  const input = pane.querySelector("input")!;
  const defaults = pane.querySelector<HTMLElement>(".p-search-default")!;
  const results = pane.querySelector<HTMLElement>(".p-search-results")!;
  const empty = pane.querySelector<HTMLElement>("p")!;
  let sequence = 0;
  let timer = 0;

  document.addEventListener("input", event => {
    if (event.target !== input) return;
    const query = input.value.trim();
    const id = ++sequence;
    window.clearTimeout(timer);
    if (!query) {
      defaults.hidden = false;
      results.hidden = true;
      results.replaceChildren();
      empty.hidden = true;
      return;
    }
    defaults.hidden = true;
    timer = window.setTimeout(async () => {
      try {
        const items = await loadSearchIndex();
        if (id !== sequence) return;
        const hits = querySearchIndex(items, query);
        renderMobileHits(results, hits);
        results.hidden = !hits.length;
        empty.textContent = "没有找到相关文章";
        empty.hidden = !!hits.length;
      } catch {
        if (id !== sequence) return;
        results.hidden = true;
        empty.textContent = "搜索索引加载失败，请重试";
        empty.hidden = false;
      }
    }, 60);
  });

  return () => {
    prefetchSearchIndex();
    input.focus();
  };
}
