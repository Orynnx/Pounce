import { phone } from "./pocket-motion";

const reduced = matchMedia("(prefers-reduced-motion: reduce)");

export class PocketFeed extends HTMLElement {
  private observer = new ResizeObserver(() => this.arrange());

  connectedCallback(): void {
    this.observer.observe(this);
    this.querySelectorAll("a").forEach(a => this.observer.observe(a));
    const filters = this.querySelectorAll("button");
    filters.forEach((button, i) => {
      button.onclick = event => this.filter(button, i === 0, event.isTrusted && !reduced.matches);
    });
    // 返回列表时复用筛选逻辑，程序触发的点击不会重播卡片动画。
    const saved = history.state?.pocketFilter;
    if (saved && phone.matches)
      Array.from(filters).find(button => button.textContent === saved)?.click();
    this.arrange();
  }

  private filter(button: HTMLButtonElement, all: boolean, animate: boolean) {
    // 筛选前记录屏幕坐标。重排和滚动完成后，再从原位置过渡到新位置。
    const old = new Map<HTMLAnchorElement, DOMRect>();
    if (animate) {
      this.querySelectorAll<HTMLAnchorElement>("a:not([hidden])").forEach(
        a => old.set(a, a.getBoundingClientRect()),
      );
    }
    this.querySelectorAll("button").forEach(b =>
      b.setAttribute("aria-pressed", String(b === button)),
    );
    const category = button.textContent;
    this.querySelectorAll("a").forEach(a => {
      a.hidden = !all && a.dataset.type !== category;
    });
    history.replaceState({ ...history.state, pocketFilter: category }, "");
    this.arrange();
    if (this.getBoundingClientRect().top < 0)
      this.scrollIntoView({ block: "start", behavior: "instant" });
    if (animate) this.animateReflow(old);
  }

  private animateReflow(old: Map<HTMLAnchorElement, DOMRect>) {
    const items = Array.from(
      this.querySelectorAll<HTMLAnchorElement>("a:not([hidden])"),
    );
    for (const item of items)
      item
        .getAnimations()
        .find((a) => a.id === "reflow")
        ?.cancel();
    const poses = items.map((a) => a.getBoundingClientRect());
    items.forEach((a, n) => {
      const before = old.get(a),
        now = poses[n];
      if (now.top > innerHeight) return;
      const x = before ? before.left - now.left : 0;
      const y = before
        ? Math.max(-100, Math.min(100, before.top - now.top))
        : 14;
      a.animate(
        [
          {
            transform: "translate(" + x + "px," + y + "px)",
            opacity: before ? 1 : 0,
          },
          { transform: "none", opacity: 1 },
        ],
        {
          id: "reflow",
          duration: 315,
          delay: before ? 0 : Math.min(n, 5) * 24,
          fill: "backwards",
          easing: "cubic-bezier(.22,.84,.27,1)",
        },
      );
    });
  }

  arrange(): void {
    if (!this.offsetWidth) return;
    const heights = [0, 0];
    const list = Array.from(
      this.querySelectorAll<HTMLAnchorElement>("a:not([hidden])"),
      (a) => ({ a, h: a.offsetHeight }),
    );
    list.forEach(({ a, h }) => {
      const col = heights[0] <= heights[1] ? 0 : 1;
      a.style.top = heights[col] + "px";
      a.style.left = col ? "calc(50% + 5px)" : "0";
      heights[col] += h + 10;
    });
    this.querySelector<HTMLElement>(".p-stream")!.style.height =
      Math.max(...heights) + "px";
  }
  disconnectedCallback(): void {
    this.observer.disconnect();
  }
}
