import { dockTrack } from "./audio-dock.js";
import styles from "./post-audio-styles.js";
const clock = (t) =>
	[Math.floor(t / 60), Math.floor(t % 60)]
		.map((v) => String(v).padStart(2, "0"))
		.join(":");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let current, context;
const preloadQueue = [];
let preloading = false;
let pageLoaded = document.readyState === "complete";
const idle =
	window.requestIdleCallback || ((fn) => setTimeout(fn, 400));

function shouldPreload() {
	const conn = navigator.connection;
	return !(conn?.saveData || /2g/.test(conn?.effectiveType || ""));
}

function drainPreload() {
	if (preloading || !pageLoaded || !preloadQueue.length || !shouldPreload())
		return;
	preloading = true;
	idle(() => {
		const task = preloadQueue.shift();
		if (!task) {
			preloading = false;
			return;
		}
		task(() => {
			preloading = false;
			drainPreload();
		});
	});
}

if (!pageLoaded) {
	window.addEventListener(
		"load",
		() => {
			pageLoaded = true;
			drainPreload();
		},
		{ once: true },
	);
}

// 本站音频由音频线程平滑调节增益。外链保留原生播放，避免跨域静音。
function playback(audio) {
	let source,
		gain,
		timer,
		stopping = false;
	function prepare() {
		if (!window.AudioContext || new URL(audio.src).origin !== location.origin)
			return;
		try {
			context ??= new AudioContext();
			if (!source) {
				gain = context.createGain();
				gain.gain.value = 0;
				source = context.createMediaElementSource(audio);
				source.connect(gain).connect(context.destination);
			}
			if (context.state !== "running") context.resume().catch(() => {});
		} catch {
			gain = null;
		}
	}
	function fade(target) {
		clearTimeout(timer);
		timer = undefined;
		stopping = !target;
		const ms = target ? 100 : 80;
		if (gain) {
			const param = gain.gain,
				now = context.currentTime;
			const level = param.value;
			param.cancelScheduledValues(now);
			param.setValueAtTime(level, now);
			param.linearRampToValueAtTime(target, now + ms / 1000);
			if (!target) timer = setTimeout(finish, ms + 8);
		} else {
			const start = performance.now(),
				level = audio.volume;
			function step() {
				const t = Math.min(1, (performance.now() - start) / ms);
				audio.volume = level + (target - level) * t;
				if (t < 1) timer = setTimeout(step, 8);
				else if (!target) finish();
			}
			step();
		}
	}
	function finish() {
		timer = undefined;
		audio.pause();
	}
	const controls = {
		audio,
		pause() {
			if (!audio.paused) fade(0);
		},
		toggle() {
			if (!audio.paused && !stopping) return controls.pause();
			if (current !== controls) current?.pause();
			current = controls;
			prepare();
			if (!audio.paused) return fade(1);
			clearTimeout(timer);
			timer = undefined;
			stopping = false;
			if (!gain) audio.volume = 0;
			return audio.play();
		},
		dispose() {
			clearTimeout(timer);
			audio.onplaying = null;
			source?.disconnect();
			gain?.disconnect();
			if (current === controls) current = null;
		},
	};
	audio.onplaying = () => {
		if (current === controls && !stopping && !audio.paused) fade(1);
	};
	return controls;
}
class PostAudio extends HTMLElement {
	connectedCallback() {
		const host = this;
		const shadow = this.shadowRoot || this.attachShadow({ mode: "open" });
		shadow.innerHTML =
			'<style></style><div class="player"></div><small role="status"></small>';
		shadow.querySelector("style").textContent = styles;
		const root = shadow.querySelector(".player");
		const compact = !this.dataset.cover,
			audio = new Audio(),
			q = (s) => root.querySelector(s);
		root.classList.add(compact ? "compact" : "hero");
		const status = shadow.querySelector("small");
		const btn =
			'<button class="play" aria-label="播放"><svg viewBox="0 0 24 24"><path d="M7 4Q7 2 9 3L22 11Q23.5 12 22 13L9 21Q7 22 7 20Z"/></svg><svg viewBox="0 0 24 24"><rect x="5" y="3" width="5" height="18" rx="1.5"/><rect x="14" y="3" width="5" height="18" rx="1.5"/></svg></button>';
		const seek =
			'<label class="seek"><canvas></canvas><input type=range min=0 step=".01" value="0" aria-label="播放进度"></label>';
		const title = '<div class="title"></div>',
			now = '<span class="now">00:00</span>',
			total = '<span class="total"></span>';
		root.innerHTML = compact
			? btn +
				'<div><div class="times"><div class="info">' +
				title +
				'<div class="desc"></div></div>' +
				now +
				" / " +
				total +
				"</div>" +
				seek +
				"</div>"
			: '<img class="art" alt="" ><div class="line"><div>' +
				title +
				'<div class="desc"></div></div>' +
				btn +
				"</div>" +
				seek +
				'<div class="times">' +
				now +
				total +
				"</div>";
		const button = q("button"),
			slider = q("input"),
			canvas = q("canvas"),
			ctx = canvas.getContext("2d");
		let visible = true,
			amp = 0,
			focus = 0,
			drag = false,
			frame = 0,
			last = 0,
			phase = 0,
			pending = null,
			rail,
			accent,
			width,
			height;
		function paint() {
			const css = getComputedStyle(root);
			rail = css.getPropertyValue("--rail");
			accent = css.getPropertyValue("--accent");
			width = canvas.clientWidth;
			height = canvas.clientHeight;
			const ratio = devicePixelRatio;
			canvas.width = width * ratio;
			canvas.height = height * ratio;
			ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
			wake();
		}
		function wake() {
			if (!frame) frame = requestAnimationFrame(draw);
		}
		function draw(t) {
			frame = 0;
			const dt = Math.min(50, t - last);
			last = t;
			const play = !audio.paused && !audio.ended,
				move = visible && play && !reduced.matches && !drag;
			const ease = reduced.matches ? 1 : 1 - Math.exp(-dt / 88);
			amp += (Number(move) - amp) * ease;
			focus += (Number(drag) - focus) * ease;
			phase += dt * 0.004 * amp;
			const end = +slider.max,
				pos = drag ? +slider.value : (pending ?? audio.currentTime);
			if (!drag) slider.value = pos;
			const time = clock(pos);
			if (q(".now").textContent !== time) q(".now").textContent = time;
			const x = 6 + ((width - 12) * pos) / end,
				y = height / 2;
			ctx.clearRect(0, 0, width, height);
			ctx.lineCap = "round";
			ctx.lineJoin = "round";
			ctx.lineWidth = 4 + focus * 2;
			if (x < width - 15) {
				ctx.strokeStyle = rail;
				ctx.beginPath();
				ctx.moveTo(x + 10, y);
				ctx.lineTo(width - 4, y);
				ctx.stroke();
			}
			ctx.strokeStyle = accent;
			ctx.beginPath();
			for (let i = 3; i < x - 7; i++)
				ctx.lineTo(
					i,
					y +
						amp *
							5 *
							Math.sin(i * 0.165 - phase) *
							Math.min(1, (i - 3) / 12, (x - 7 - i) / 13),
				);
			ctx.stroke();
			ctx.lineWidth = 5 + focus * 2;
			ctx.beginPath();
			ctx.moveTo(x, y - 8 - 3 * focus);
			ctx.lineTo(x, y + 8 + 3 * focus);
			ctx.stroke();
			if (
				move ||
				Math.abs(amp - Number(move)) > 0.002 ||
				Math.abs(focus - Number(drag)) > 0.002
			)
				wake();
		}
		function state() {
			const play = !audio.paused && !audio.ended;
			root.classList.toggle("playing", play);
			button.setAttribute(
				"aria-label",
				(play ? "暂停" : "播放") + host.dataset.title,
			);
			wake();
		}

		q(".title").textContent = this.dataset.title;
		q(".desc").textContent = this.dataset.artist;
		const duration = Number(this.dataset.duration);
		audio.preload = duration ? "none" : "metadata";
		audio.src = this.dataset.src;
		slider.max = duration || 1;
		slider.disabled = !duration;
		q(".total").textContent = duration ? clock(duration) : "--:--";
		slider.setAttribute("aria-label", this.dataset.title + " 播放进度");
		audio.onloadedmetadata = () => {
			if (!isFinite(audio.duration)) return;
			slider.max = audio.duration;
			slider.disabled = false;
			q(".total").textContent = clock(audio.duration);
			if (pending !== null) {
				audio.currentTime = pending;
				pending = null;
			}
			wake();
		};
		const controls = playback(audio);
		let cancelPreload = null;
		const sameOrigin = new URL(audio.src, location.href).origin === location.origin;
		const preloadTask = (done) => {
			if (
				!sameOrigin ||
				!host.isConnected ||
				audio.readyState >= 3 ||
				!audio.paused ||
				drag ||
				pending !== null
			) {
				done();
				return;
			}
			let finished = false;
			const finish = () => {
				if (finished) return;
				finished = true;
				clearTimeout(timer);
				audio.removeEventListener("canplaythrough", finish);
				audio.removeEventListener("error", finish);
				cancelPreload = null;
				done();
			};
			const timer = setTimeout(finish, 12000);
			cancelPreload = finish;
			audio.addEventListener("canplaythrough", finish, { once: true });
			audio.addEventListener("error", finish, { once: true });
			audio.preload = "auto";
			if (audio.readyState === 0) audio.load();
		};
		if (sameOrigin) {
			preloadQueue.push(preloadTask);
			drainPreload();
		}
		audio.onplay = () => {
			if (current !== controls) return;
			dockTrack(host, audio, root, () => button.click());
			state();
		};
		audio.onpause = audio.onended = state;
		audio.ontimeupdate = () => {
			slider.setAttribute("aria-valuetext", clock(audio.currentTime));
			wake();
		};
		button.onclick = () => {
			status.textContent = "";
			controls.toggle()?.catch((e) => {
				if (e.name !== "AbortError")
					status.textContent = "无法播放这段音频，请检查文件。";
			});
		};
		slider.onpointerdown = (event) => {
			drag = true;
			slider.setPointerCapture(event.pointerId);
			wake();
		};
		slider.onlostpointercapture = () => {
			drag = false;
			wake();
		};
		slider.onkeydown = (event) => {
			if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
			event.preventDefault();
			slider.value =
				Number(slider.value) + (event.key === "ArrowRight" ? 5 : -5);
			slider.dispatchEvent(new Event("input"));
		};
		slider.oninput = () => {
			if (audio.readyState) audio.currentTime = +slider.value;
			else {
				pending = +slider.value;
				audio.preload = "metadata";
			}
			wake();
		};

		const art = q(".art");
		if (art) {
			art.onerror = () => {
				art.hidden = true;
				art.style.display = "none";
				root.style.gridTemplateColumns = "1fr";
			};
			art.src = this.dataset.cover;
		}
		const theme = () => {
			root.classList.toggle(
				"dark",
				document.documentElement.classList.contains("dark"),
			);
			paint();
		};
		const colors = new MutationObserver(theme);
		colors.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ["class", "style", "data-tinted"],
		});
		const resize = new ResizeObserver(paint);
		resize.observe(canvas);
		const viewport = new IntersectionObserver(([entry]) => {
			visible = entry.isIntersecting;
			wake();
		});
		viewport.observe(root);
		theme();
		state();
		this.dispose = () => {
			const idx = preloadQueue.indexOf(preloadTask);
			if (idx >= 0) preloadQueue.splice(idx, 1);
			cancelPreload?.();
			controls.dispose();
			colors.disconnect();
			resize.disconnect();
			viewport.disconnect();
			cancelAnimationFrame(frame);
			audio.onpause =
				audio.ontimeupdate =
				audio.onplay =
				audio.onloadedmetadata =
				audio.onended =
					null;
			audio.pause();
			audio.removeAttribute("src");
			audio.load();
		};
	}
	disconnectedCallback() {
		this.dispose?.();
	}
}
if (!customElements.get("pounce-audio")) {
	customElements.define("pounce-audio", PostAudio);
	window.addEventListener("pagehide", () => current?.audio.pause());
}
