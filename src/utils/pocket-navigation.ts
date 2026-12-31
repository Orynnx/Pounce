import { phone, tocSelector } from "./pocket-motion";

// 顶栏和底栏都在 Swup 的替换范围外。只在首次挂载时绑定一次。
export function installPocketNavigation(root: HTMLElement): void {
  // 手机阅读保留真实历史条目，原生返回时恢复列表位置和筛选条件。
  window.addEventListener(
    "click",
    (e) => {
      if (
        !phone.matches ||
        e.defaultPrevented ||
        e.button ||
        e.ctrlKey ||
        e.metaKey
      )
        return;
      const a = (e.target as Element).closest<HTMLAnchorElement>("a[href]");
      if (
        !a ||
        a.origin !== location.origin ||
        a.target ||
        a.pathname === location.pathname
      )
        return;
      // 从站内进入文章时，返回只退一条记录，包括目录产生的锚点记录。
      if (
        a.hasAttribute("data-return") &&
        document.referrer &&
        new URL(document.referrer).origin === location.origin &&
        history.length > 1
      ) {
        e.preventDefault();
        e.stopPropagation();
        history.back();
        return;
      }
      if (a.pathname.includes("/posts/") || a.hasAttribute("data-return")) {
        // 只让这次点击跳过 Swup，保留当前列表的筛选条件和滚动位置。
        a.setAttribute("data-no-swup", "");
        setTimeout(() => a.removeAttribute("data-no-swup"), 0);
        history.replaceState({ ...history.state, pocketY: scrollY }, "");
      }
    },
    true,
  );
  // 从浏览器的页面缓存返回时也会触发 pageshow，等下一帧再恢复位置。
  window.addEventListener("pageshow", () => {
    if (phone.matches && history.state?.pocketY != null)
      requestAnimationFrame(() =>
        scrollTo({ top: history.state.pocketY, behavior: "instant" }),
      );
  });

  let lastY = 0;
  window.addEventListener(
    "scroll",
    () => {
      if (innerWidth >= 768 || Math.abs(scrollY - lastY) < 12) return;
      // 小幅抖动时底栏保持原位，接近页尾时重新显示。
      document.body.classList.toggle(
        "p-down",
        scrollY > lastY &&
          scrollY > 140 &&
          scrollY + innerHeight < document.documentElement.scrollHeight - 30,
      );
      lastY = scrollY;
    },
    { passive: true },
  );
  document.addEventListener("click", (e) => {
    const t = e.target as Element;
    if (
      phone.matches &&
      t.closest(".markdown-content") &&
      !t.closest("a,button,summary,pre,video,input,select,label") &&
      !getSelection()?.toString()
    )
      document.body.classList.toggle("p-down");
  });

  // Swup 只替换正文和桌面目录，底栏要重新匹配路由和当前文章的标题。
  function update() {
    document.body.classList.remove("p-down");
    root
      .querySelectorAll<HTMLAnchorElement>(".p-nav a")
      .forEach((a, i) =>
        a.classList.toggle(
          "here",
          i === 0
            ? location.pathname === a.pathname
            : location.pathname.startsWith(a.pathname),
        ),
      );
    const nav = root.querySelector<HTMLElement>(".p-nav")!;
    const index = Array.from(nav.children).findIndex((a) =>
      a.classList.contains("here"),
    );
    nav.style.setProperty("--tab", String(index));
    nav.classList.toggle("with-tab", index >= 0);
    root.querySelector("dialog")?.close();
    const toc = root.querySelector<HTMLButtonElement>("[data-sheet=toc]")!;
    toc.hidden = !document.querySelector(`.markdown-content :is(${tocSelector})`);
  }
  update();
  document.addEventListener("swup:page:view", update);
}
