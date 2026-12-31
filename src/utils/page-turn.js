/** @typedef {Window["swup"]["visit"]} Visit */
/** @typedef {{post: string, featured: boolean, y: number, restore: ScrollRestoration}} ReadingOrigin */
/** @typedef {{item: ReadingOrigin, returning: boolean}} Trip */

const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const cardLinks = ".home a.book, .entry a.title, .archive a.volume";
/** @type {Animation | undefined} */
let entrance;

function interrupt() {
	entrance?.cancel();
}

// 普通访问只移动新正文。导航、背景和固定阅读控件留在原位。
function enterPage() {
	const content = document.querySelector("#content-wrapper");
	if (!content || reduce.matches || document.querySelector(".swarm-stage"))
		return;
	entrance = content.animate(
		[
			{ opacity: 0.38, transform: "translateY(8px)" },
			{ opacity: 1, transform: "none" },
		],
		{ duration: 230, easing: "cubic-bezier(.2,.72,.25,1)" },
	);
}

/** @param {ReadingOrigin} origin */
function restoreCard({ post, featured }) {
	if (!featured) return;
	const slides = /** @type {HTMLAnchorElement[]} */ ([
		...document.querySelectorAll(".feature a.slide"),
	]);
	const source = slides.find((slide) => slide.pathname === post);
	if (!source) return;
	for (const slide of slides) slide.hidden = slide !== source;
}

async function waitForArchive() {
	// 归档是 client:only，等 Svelte 插入条目后再取返回帧。
	const main = document.querySelector("main");
	if (
		!main?.querySelector('astro-island[component-url*="ArchivePanel"]') ||
		main.querySelector(".archive")
	)
		return;
	await new Promise((resolve) => {
		const finish = () => {
			observer.disconnect();
			clearTimeout(timer);
			resolve(undefined);
		};
		const observer = new MutationObserver(() => {
			if (main.querySelector(".archive")) finish();
		});
		const timer = setTimeout(finish, 220);
		observer.observe(main, { childList: true, subtree: true });
	});
}

function install() {
	const { hooks } = window.swup;
	// 每次导航单独保存来源。快速连续跳转时，取消上一次访问不能覆盖下一次的滚动位置。
	/** @type {WeakMap<Visit, Trip>} */
	const trips = new WeakMap();
	hooks.on("visit:start", (visit) => {
		interrupt();
		visit.animation.wait = true;
		visit.animation.animate = false;
		// animate 来自 Swup 的滚动插件，核心 VisitScroll 类型只声明了 reset 和 target。
		const scroll = /** @type {Visit["scroll"] & {animate: boolean}} */ (
			visit.scroll
		);
		scroll.animate = false;
		if (visit.to.hash) return;
		const link = /** @type {HTMLAnchorElement | null | undefined} */ (
			visit.trigger.el?.closest(cardLinks)
		);
		const returning =
			visit.history.popstate && !!document.querySelector("#post-container");
		/** @type {ReadingOrigin | undefined} */
		let item = history.state?.readingOrigin;
		if (link) {
			item = {
				post: link.pathname,
				featured: link.matches(".slide"),
				y: scrollY,
				restore: history.scrollRestoration,
			};
			history.replaceState({ ...history.state, readingOrigin: item }, "");
		} else if (
			!returning ||
			!item ||
			new URL(visit.from.url, location.href).pathname !== item.post
		) {
			return;
		}
		// 浏览器在 popstate 之前就决定是否恢复列表滚动位置，必须提前标记来源页。
		history.scrollRestoration = "manual";
		trips.set(visit, { item, returning });
		scroll.reset = false;
	});

	/** @param {Visit} visit */
	function release(visit) {
		const trip = trips.get(visit);
		if (trip) history.scrollRestoration = trip.item.restore;
	}
	hooks.on("visit:end", release);
	hooks.on("visit:abort", release);

	hooks.replace("visit:transition", async (visit, args, render) => {
		const trip = trips.get(visit);
		// 在挂载前停掉首屏分批入场，避免每张卡片重新跑一遍延迟。
		visit.to.document?.querySelector("main")?.classList.add("route-arrived");
		const article = visit.to.document?.querySelector("#post-container");
		// 替换内置过渡时，Swup 将默认渲染函数放在第三个参数。
		await /** @type {NonNullable<typeof render>} */ (render)(visit, args);
		if (trip?.returning) {
			await waitForArchive();
			restoreCard(trip.item);
			scrollTo({ top: trip.item.y, behavior: "instant" });
		} else if (article || document.querySelector("#post-container")) {
			if (trip) scrollTo({ top: 0, behavior: "instant" });
		} else if (!visit.to.hash && !visit.done) {
			enterPage();
		}
	});

	reduce.addEventListener("change", interrupt);
	for (const event of ["wheel", "pointerdown", "keydown", "touchstart"]) {
		window.addEventListener(event, interrupt, { capture: true, passive: true });
	}
}

if (window.swup?.hooks) install();
else document.addEventListener("swup:enable", install, { once: true });
