import { mountGallery } from "./gallery";
import { mountMathScrollbars } from "./scrollbars";

// @swup/astro 在替换正文前、以及新页就绪后分别发出这两个事件。
// 顶栏、全局滚动条和窗口级监听器跨页面常驻，不随 main 重建。
let release: (() => void) | undefined;

function mountPage() {
	const main = document.querySelector("main");
	if (!main || release) return;
	const releaseGallery = mountGallery(main);
	const releaseMath = mountMathScrollbars(main);
	release = () => {
		releaseGallery?.();
		releaseMath?.();
	};
}

document.addEventListener("astro:before-swap", () => {
	release?.();
	release = undefined;
});
document.addEventListener("astro:page-load", mountPage);
mountPage();
