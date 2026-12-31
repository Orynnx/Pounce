import { background as cfg } from "../config";
import { createRenderer } from "./art-renderer.js";
import { readPreference } from "./display-preferences";

/** @import { ArtConfig, ArtFrame, ArtViewport, ArtInit, ArtRenderer } from "../types/site-art" */

const canvas = document.querySelector("#site-art");
if (canvas instanceof HTMLCanvasElement) start(canvas);

/** @param {HTMLCanvasElement} initialCanvas */
function start(initialCanvas) {
	let c = initialCanvas;
	/** @type {ArtConfig} */
	const config = { ...cfg, base: document.baseURI };
	/** @type {Worker | null} */
	let worker = null;
	/** @type {ArtRenderer | undefined} */
	let render;
	let busy = false;
	/** @type {ArtFrame | null} */
	let pending = null;

	// 画布交给 Worker 后，主线程就不能在上面画了。Worker 出错时要换一块新画布。
	function fallback() {
		worker?.terminate();
		worker = null;
		busy = false;
		const replacement = /** @type {HTMLCanvasElement} */ (c.cloneNode(false));
		c.replaceWith(replacement);
		c = replacement;
		render = createRenderer(c, config);
		sync();
	}
	function init() {
		if (
			typeof c.transferControlToOffscreen === "function" &&
			typeof Worker === "function"
		) {
			try {
				worker = new Worker(new URL("./art-worker.js", import.meta.url), {
					type: "module",
				});
				worker.onerror = fallback;
				worker.onmessage = () => {
					busy = false;
					if (pending) {
						const next = pending;
						pending = null;
						dispatch(next);
					}
				};
				const surface = c.transferControlToOffscreen();
				/** @type {ArtInit} */
				const initMessage = { canvas: surface, config };
				worker.postMessage(initMessage, [surface]);
				return;
			} catch {
				worker?.terminate();
				worker = null;
			}
		}
		render = createRenderer(c, config);
	}

	// Worker 还没画完时，只保留最新的指针位置。等待的时间要累加，否则动画会变慢。
	/** @param {ArtFrame} state */
	function dispatch(state) {
		if (worker) {
			if (busy) {
				state.elapsed += pending?.elapsed || 0;
				pending = state;
				return;
			}
			busy = true;
			worker.postMessage(state);
		} else render?.(state);
	}
	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	const desktop = matchMedia("(min-width: 769px)");
	const root = document.documentElement;

	/** @type {ArtViewport} */
	let state;
	let raf = 0;
	let last = 0;
	let xm = -999;
	let ym = -999;

	/** @param {number} now */
	function tick(now) {
		raf = requestAnimationFrame(tick);
		// 环境动画维持约 20 帧每秒，不随高刷屏加速。
		if (now - last < 49) return;
		dispatch({ ...state, xm, ym, elapsed: Math.min(100, now - last) });
		last = now;
	}
	function sync() {
		cancelAnimationFrame(raf);
		const enabled =
			desktop.matches &&
			!root.hasAttribute("data-art-off") &&
			!document.body.hasAttribute("data-read-focus");
		c.hidden = !enabled;
		pending = null;
		if (!enabled || document.hidden) return;
		if (!worker && !render) init();
		const W = document.documentElement.clientWidth;
		const run = !reduced.matches && cfg.animate;
		state = {
			W,
			H: innerHeight,
			enabled,
			run,
			scale: Math.min(devicePixelRatio, 2),
			light: !root.classList.contains("dark"),
			tone: getComputedStyle(root).getPropertyValue("--art-tone").trim(),
			read: !!document.querySelector("reader-tools"),
			contentWidth:
				document
					.querySelector(".home-main .home,#page-body>div:first-child")
					?.getBoundingClientRect().width || Math.min(W, 1168),
		};
		dispatch({ ...state, xm, ym, elapsed: 0 });
		last = performance.now();
		if (run && (cfg.scene !== "texture" || cfg.style === "flip" || cfg.glow))
			raf = requestAnimationFrame(tick);
	}
	root.toggleAttribute("data-art-off", readPreference("site-art") === "off");
	// Swup 也会改根节点的 class 和行内样式。只跟踪实际影响灯板的值。
	let dark = root.classList.contains("dark");
	const palette = () =>
		root.style.getPropertyValue("--hue") +
		"/" +
		root.style.getPropertyValue("--art-tone");
	let hue = palette();
	let tintTimer = 0;
	let resizeFrame = 0;
	const schedule = () => {
		cancelAnimationFrame(resizeFrame);
		resizeFrame = requestAnimationFrame(sync);
	};
	const observer = new MutationObserver((records) => {
		const next = root.classList.contains("dark");
		if (
			dark !== next ||
			records.some((r) => r.attributeName?.startsWith("data-"))
		) {
			dark = next;
			schedule();
		}
		if (hue !== palette()) {
			hue = palette();
			clearTimeout(tintTimer);
			tintTimer = window.setTimeout(schedule, 100);
		}
	});
	observer.observe(root, {
		attributes: true,
		attributeFilter: ["class", "data-art-off", "style"],
	});
	observer.observe(document.body, {
		attributes: true,
		attributeFilter: ["data-read-focus"],
	});
	document.addEventListener("swup:page:view", schedule);
	window.addEventListener("resize", schedule);
	document.addEventListener("visibilitychange", sync);
	reduced.addEventListener("change", sync);
	if (cfg.glow) {
		window.addEventListener(
			"pointermove",
			(e) => {
				xm = e.clientX;
				ym = e.clientY;
			},
			{ passive: true },
		);
		document.addEventListener("pointerleave", () => {
			xm = ym = -999;
		});
	}
	sync();
}
