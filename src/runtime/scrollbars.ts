import { OverlayScrollbars } from "overlayscrollbars";
import "overlayscrollbars/overlayscrollbars.css";

export function initBodyScrollbar(): void {
	OverlayScrollbars({
		target: document.body,
		cancel: { nativeScrollbarsOverlaid: true },
	}, {
		scrollbars: {
			theme: "scrollbar-base scrollbar-auto py-1",
			autoHide: "move",
			autoHideDelay: 500,
			autoHideSuspend: false,
		},
	});
}

// 只观察当前正文，公式进入视口附近时再创建滚动条。
export function mountMathScrollbars(root: HTMLElement): (() => void) | undefined {
	const formulas = root.querySelectorAll<HTMLElement>(".katex-display");
	if (!formulas.length) return;

	const instances: OverlayScrollbars[] = [];
	const observer = new IntersectionObserver(entries => {
		for (const { target, isIntersecting } of entries) {
			if (!isIntersecting || !root.contains(target)) continue;
			observer.unobserve(target);
			if (target.closest(".katex-display-container")) continue;

			const container = document.createElement("div");
			container.className = "katex-display-container";
			container.setAttribute("aria-label", "scrollable container for formulas");
			target.replaceWith(container);
			container.append(target);
			instances.push(OverlayScrollbars(container, {
				scrollbars: {
					theme: "scrollbar-base scrollbar-auto",
					autoHide: "leave",
					autoHideDelay: 500,
					autoHideSuspend: false,
				},
			}));
		}
	}, { rootMargin: "100px", threshold: 0.1 });

	for (const formula of formulas) observer.observe(formula);
	return () => {
		observer.disconnect();
		observer.takeRecords();
		for (const instance of instances) instance.destroy();
	};
}
