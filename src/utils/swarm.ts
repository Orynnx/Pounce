import { SWARM_MIN_WIDTH, SWARM_SEEN_KEY } from "../constants/swarm";
import { createSchedule, planBatch, surfaces } from "./swarm-schedule";

/* 先拆布局容器，再由各组件的动作计划安排标题、插图和控件。 */
const groups = [
	"#content-wrapper",
	"astro-island",
	"[data-swarm-group]",
	".about-me",
	".portrait-row",
	".about-prose",
	".spread",
	"about-row",
	".home",
	".home .cover",
	".columns",
	".columns > aside",
	".side-stack",
	".reading",
	".cards",
	".archive",
	".volumes",
	".lost",
	":has(> article.entry)",
	":has(> #post-container)",
	"#post-container",
	".markdown-content",
	".markdown-content section",
	"#sidebar",
	"#sidebar > div",
].join(",");
const skip =
	"script,style,link,template,noscript,[hidden],.sr-only,[data-no-swarm]";
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let cancel: (() => void) | undefined;
let seen = false;
let enabled = false;
try {
	seen = localStorage.getItem(SWARM_SEEN_KEY) === "1";
} catch {}

function collect(main: Element): Element[] {
	const blocks: Element[] = [];
	function visit(el: Element | null) {
		if (!el || el.matches(skip)) return;
		// 遇到排版用的外层容器就继续往里找，其余可见元素各播一次动画。
		if (
			el.matches(groups) ||
			el.matches(".story.continuation") ||
			getComputedStyle(el).display === "contents"
		) {
			for (const child of el.children) visit(child);
		} else if (el.getClientRects().length) {
			blocks.push(el);
		}
	}
	visit(main.querySelector("#content-wrapper"));
	for (const id of ["#sidebar", "#toc-wrapper", "#main-grid > .footer"]) {
		const el = document.querySelector(id);
		if (el?.getClientRects().length) visit(el);
	}
	return blocks;
}

function start(auto: boolean) {
	const main = document.querySelector("#swup-container");
	if (!main || reduced.matches) return;
	const about = main.querySelector(".about-me");
	if (auto && (innerWidth < SWARM_MIN_WIDTH || !about || seen)) return;
	cancel?.();
	if (about) {
		seen = true;
		try {
			localStorage.setItem(SWARM_SEEN_KEY, "1");
		} catch {}
	}

	mount(main, Boolean(about));
}

// 每次演出持有自己的观察器和队列，上一页迟到的回调不得干扰新页面。
function mount(main: Element, about: boolean) {
	main.classList.add("turn-arrived");
	const stage = document.createElement("div");
	stage.className = "swarm-stage";
	stage.setAttribute("aria-hidden", "true");
	stage.inert = true;
	document.body.append(stage);

	// measuring 等待尺寸，pending 等待进入视口，active 持有正在播放的动画。
	// played 记住已经安排过的内容，避免异步组件挂载时整页重播。
	const shells = new Set<Element>();
	const pending = new Set<Element>();
	const measuring = new Set<Element>();
	const played = new WeakSet<Element>();
	const schedule = createSchedule({
		stage,
		shells,
		begin,
		done: finish,
		settle,
	});
	const { active, align, compact } = schedule;
	let idleTimer: number | undefined;
	function settle() {
		if (cancel !== stop || pending.size || active.size || schedule.busy())
			return;
		if (!measuring.size) return stop();
		// 给异步组件留出加载时间。若占位元素一直没有尺寸，也要让光标按时退场。
		clearTimeout(idleTimer);
		idleTimer = window.setTimeout(() => {
			if (!pending.size && !active.size) stop();
		}, 1200);
	}

	function begin(el: Element) {
		pending.delete(el);
		played.add(el);
		el.removeAttribute("data-drafting");
	}

	function finish(el: Element) {
		observer.unobserve(el);
		if (!active.has(el)) return;
		schedule.finish(el);
		settle();
	}

	function reveal(entries: IntersectionObserverEntry[]) {
		if (cancel !== stop) return;
		// 滚走的任务释放光标。新进入的内容不必排在屏幕外的任务后面。
		let interrupted = false;
		for (const entry of entries) {
			if (entry.isIntersecting) continue;
			const el = entry.target;
			const job = active.get(el);
			if (!job) continue;
			// 放置和复制会暂时移出屏幕，以落位后的矩形判断是否真的滚走。
			if (
				["place", "duplicate"].includes(job.group.dataset.tool ?? "") &&
				job.y < scrollY + innerHeight &&
				job.y + job.height > scrollY &&
				el.isConnected
			)
				continue;
			// 滚出屏幕时，进度还没到 job.commit 的元素会在滚回来时重播。过了这个位置就直接显示成品。
			if (
				performance.now() < job.start + job.duration * job.commit &&
				el.isConnected
			) {
				played.delete(el);
				pending.add(el);
				el.setAttribute("data-drafting", "");
				finish(el);
				observer.observe(el);
			} else finish(el);
			interrupted = true;
		}
		if (interrupted) compact(performance.now());
		const batch = planBatch(entries, pending);
		if (batch.length) schedule.play(batch, about);
	}

	const observer = new IntersectionObserver(reveal, {
		threshold: Array.from({ length: 41 }, (_, i) => i / 40),
	});
	// 暂时跳过空的占位元素，等组件有了宽高再播放动画。
	function hasSize(el: Element) {
		return el instanceof HTMLElement && el.offsetWidth && el.offsetHeight;
	}
	const sizes = new ResizeObserver((entries) => {
		for (const { target: el } of entries) {
			if (!measuring.has(el) || !hasSize(el)) continue;
			sizes.unobserve(el);
			measuring.delete(el);
			queue(el);
		}
	});
	function queue(el: Element) {
		el.setAttribute("data-drafting", "");
		if (!hasSize(el)) {
			measuring.add(el);
			sizes.observe(el);
			return;
		}
		pending.add(el);
		observer.observe(el);
	}
	function refresh() {
		const blocks = new Set(collect(main));
		for (const el of main.querySelectorAll(surfaces)) {
			if (played.has(el)) continue;
			if (![...blocks].some((block) => el.contains(block))) continue;
			played.add(el);
			shells.add(el);
			el.setAttribute("data-draft-shell", "");
		}
		for (const el of measuring) {
			if (blocks.has(el)) continue;
			sizes.unobserve(el);
			measuring.delete(el);
			el.removeAttribute("data-drafting");
		}
		for (const el of pending) {
			if (blocks.has(el)) continue;
			observer.unobserve(el);
			pending.delete(el);
			el.removeAttribute("data-drafting");
		}
		for (const el of blocks) {
			if (pending.has(el) || played.has(el) || measuring.has(el)) continue;
			queue(el);
		}
	}
	// Svelte 归档和长文分栏可能在首帧之后才挂载。只跟踪布局层，忽略组件内部的计时和绘图。
	const changes = new MutationObserver((records) => {
		if (
			records.some(
				(r) =>
					r.target instanceof Element &&
					(r.target.matches(groups) || r.target.matches(".story")),
			)
		)
			refresh();
		for (const record of records) {
			if (
				record.type !== "childList" ||
				!(record.target instanceof Element) ||
				record.target.matches(groups) ||
				record.target.closest("[data-drafting]")
			)
				continue;
			for (const node of record.addedNodes) {
				if (
					!(node instanceof HTMLElement) ||
					!node.isConnected ||
					node.matches(skip) ||
					played.has(node) ||
					pending.has(node) ||
					measuring.has(node)
				)
					continue;
				if (
					node.matches(
						"article,section,h1,h2,h3,h4,p,figure,button,[data-swarm-atom]",
					) &&
					node.offsetWidth &&
					node.offsetHeight
				)
					queue(node);
			}
		}
	});
	changes.observe(main, {
		childList: true,
		subtree: true,
		attributes: true,
		attributeFilter: ["hidden"],
	});
	// Esc、缩放、切页都走这个出口。恢复真实 DOM 上的标记，不能只移除光标层。
	function stop() {
		if (cancel !== stop) return;
		window.removeEventListener("scroll", align);
		document.removeEventListener("focusin", onInteract);
		document.removeEventListener("pointerdown", onInteract, true);
		clearTimeout(idleTimer);
		observer.disconnect();
		sizes.disconnect();
		changes.disconnect();
		for (const shell of shells) shell.removeAttribute("data-draft-shell");
		for (const el of [...pending, ...measuring])
			el.removeAttribute("data-drafting");
		schedule.dispose();
		stage.remove();
		cancel = undefined;
	}
	function onInteract(event: Event) {
		// 只让操作中的区块立即完成。点击空白或已画好的内容不影响后面的滚动。
		const target = event.target;
		if (!(target instanceof Element)) return;
		if (
			event.type === "pointerdown" &&
			!target.closest(
				"button,a,input,select,textarea,summary,video,live-portrait canvas,[tabindex],[role=button]",
			)
		)
			return;
		if (target.closest(".archive .modes")) return stop();
		const shell = target.closest(surfaces);
		if (shell && shells.delete(shell))
			shell.removeAttribute("data-draft-shell");
		const waiting = target.closest("[data-drafting]");
		if (waiting && pending.delete(waiting)) {
			observer.unobserve(waiting);
			waiting.removeAttribute("data-drafting");
			played.add(waiting);
		}
		for (const el of active.keys()) {
			if (!el.contains(target)) continue;
			finish(el);
			compact(performance.now());
		}
		settle();
	}
	cancel = stop;
	document.addEventListener("focusin", onInteract);
	document.addEventListener("pointerdown", onInteract, true);
	window.addEventListener("scroll", align, { passive: true });
	refresh();
}

// 保留 Tab 的默认焦点移动。键盘继续操作、页面切换或缩放都可以立刻结束演示。
document.addEventListener("keydown", (e) => {
	if (
		e.key === "Escape" ||
		((enabled || cancel) && e.key === "Tab" && !e.repeat)
	) {
		enabled = false;
		cancel?.();
		return;
	}
	if (
		e.key !== "Tab" ||
		e.repeat ||
		e.altKey ||
		e.ctrlKey ||
		e.metaKey ||
		e.shiftKey ||
		e.defaultPrevented
	)
		return;
	if (
		e.target instanceof HTMLElement &&
		(e.target.isContentEditable ||
			e.target.closest("input,textarea,select,button,a,[role=textbox],dialog"))
	)
		return;
	if (reduced.matches) return;
	enabled = true;
	start(false);
});
document.addEventListener("swup:visit:start", () => cancel?.(), true);
for (const ev of ["pagehide", "resize"])
	window.addEventListener(ev, () => cancel?.());
reduced.addEventListener("change", () => cancel?.());
document.addEventListener("swup:visit:start", (e) => {
	const { visit } = (
		e as CustomEvent<{
			visit?: { to: { url: string }; scroll: { animate: boolean } };
		}>
	).detail;
	if (visit && (enabled || (!seen && /\/about\/?$/.test(visit.to.url))))
		visit.scroll.animate = false;
});
document.addEventListener("swup:page:view", () => {
	delete document.documentElement.dataset.swarmBoot;
	start(!enabled);
});
try {
	start(true);
} finally {
	delete document.documentElement.dataset.swarmBoot;
}
