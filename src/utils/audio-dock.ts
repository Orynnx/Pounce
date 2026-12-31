import "../styles/audio-dock.css";
import { playerElement } from "./audio-elements";

let active: { audio: HTMLAudioElement; stop(): void } | null = null;
const media = matchMedia("(min-width:768px)");
const reduced = matchMedia("(prefers-reduced-motion:reduce)");

// 悬浮控件和正文播放器共用同一个音频元素。滚动只改变控件位置，不应重新请求或切断播放。
export function dockTrack(
	host: HTMLElement,
	audio: HTMLAudioElement,
	toggle: () => void,
): void {
	if (active?.audio === audio) return;
	active?.stop();
	const dock = document.createElement("div");
	dock.className = "audio-dock";
	dock.inert = true;
	dock.setAttribute("role", "group");
	dock.setAttribute("aria-label", "正在收听");
	dock.innerHTML = `
    <button class="disc" aria-label="回到正文播放器">
      <span>♪</span><img alt="">
      <svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="20"/><circle class="progress" cx="22" cy="22" r="20" pathLength="1"/></svg>
    </button>
    <button class="track" aria-label="回到正文播放器">
      <span class="bars"><i></i><i></i><i></i><i></i><i></i></span>
    </button>
    <button class="toggle"><svg viewBox="0 0 24 24"><path/></svg></button>
    <button class="menu"><svg viewBox="0 0 24 24"><path d="M3 6h18M3 12h18M3 18h12" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2.4"/></svg></button>
`;
	const img = playerElement(dock, "img");
	const menu = playerElement<HTMLButtonElement>(dock, ".menu");
	const toggleButton = playerElement<HTMLButtonElement>(dock, ".toggle");
	const toggleIcon = playerElement(toggleButton, "path");
	const progress = playerElement<SVGCircleElement>(dock, ".progress");
	dock.setAttribute("aria-label", "正在收听 " + host.dataset.title);
	if (host.dataset.cover) img.src = host.dataset.cover;
	img.onerror = () => {
		img.hidden = true;
	};
	const events = new AbortController();
	const on = (target: EventTarget, type: string, fn: () => void) =>
		target.addEventListener(type, fn, { signal: events.signal });
	let outside = false;
	function display() {
		const root = document.documentElement;
		const folded =
			media.matches &&
			root.hasAttribute("data-folded") &&
			!document.body.hasAttribute("data-read-focus");
		const floating =
			!media.matches ||
			document.body.hasAttribute("data-read-focus") ||
			(!folded && scrollY <= 24);
		const show = outside && (folded || floating);
		const parent = floating
			? document.body
			: document.getElementById("navbar-wrapper");
		if (parent && parent !== dock.parentNode) parent.append(dock);
		dock.classList.toggle("floating", floating);
		dock.classList.toggle(
			"below",
			floating &&
				media.matches &&
				!document.body.hasAttribute("data-read-focus"),
		);
		menu.hidden = floating;
		menu.setAttribute("aria-label", "展开导航菜单");
		dock.inert = !show;
		dock.classList.toggle("shown", show);
		update();
	}
	function update() {
		const duration = audio.duration || Number(host.dataset.duration) || 1;
		const value = audio.currentTime;
		const ratio = Math.min(1, value / duration);
		progress.style.strokeDashoffset = String(1 - ratio);
	}
	function state() {
		dock.classList.toggle("playing", !audio.paused);
		toggleButton.setAttribute("aria-label", audio.paused ? "继续播放" : "暂停");
		toggleIcon.setAttribute(
			"d",
			audio.paused ? "M6 3L21 12L6 21Z" : "M5 4h5v16H5zM14 4h5v16h-5z",
		);
		update();
	}
	const io = new IntersectionObserver(([entry]) => {
		outside = !entry.isIntersecting;
		display();
	});
	io.observe(host);
	const changes = new MutationObserver(display);
	changes.observe(document.documentElement, {
		attributes: true,
		attributeFilter: ["data-folded", "data-scrolled"],
	});
	changes.observe(document.body, {
		attributes: true,
		attributeFilter: ["data-read-focus"],
	});
	on(media, "change", display);
	on(audio, "timeupdate", () => {
		if (!dock.inert) update();
	});
	on(audio, "play", state);
	on(audio, "pause", state);
	on(audio, "ended", stop);
	on(audio, "emptied", stop);
	on(audio, "error", stop);
	on(document, "visibilitychange", update);
	for (const target of dock.querySelectorAll(".disc, .track"))
		on(target, "click", () =>
			host.scrollIntoView({
				block: "center",
				behavior: reduced.matches ? "instant" : "smooth",
			}),
		);
	on(toggleButton, "click", toggle);
	on(menu, "click", () => document.getElementById("nav-dock")?.click());
	function stop() {
		events.abort();
		io.disconnect();
		changes.disconnect();

		dock.inert = true;
		dock.classList.remove("shown");
		setTimeout(() => dock.remove(), 250);
		if (active?.audio === audio) active = null;
	}
	active = { audio, stop };
	display();
	state();
}
