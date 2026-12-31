import styles from "../styles/post-audio";
import { dockTrack } from "./audio-dock";
import { playerElement } from "./audio-elements";
import { playback, queuePreload } from "./audio-playback";

const clock = (t: number) =>
	[Math.floor(t / 60), Math.floor(t % 60)]
		.map((v) => String(v).padStart(2, "0"))
		.join(":");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

class PostAudio extends HTMLElement {
	// remark-audio.mjs 总会写入这两个属性。没有封面时 data-cover 为空字符串。
	declare readonly dataset: DOMStringMap & { src: string; cover: string };

	private dispose: (() => void) | null = null;

	connectedCallback() {
		const host = this;
		const shadow = this.shadowRoot || this.attachShadow({ mode: "open" });
		shadow.innerHTML =
			'<style></style><div class="player"></div><small role="status"></small>';
		playerElement(shadow, "style").textContent = styles;
		const root = playerElement<HTMLDivElement>(shadow, ".player");
		const compact = !this.dataset.cover;
		const audio = new Audio();
		root.classList.add(compact ? "compact" : "hero");
		const status = playerElement(shadow, "small");
		const btn =
			'<button class="play" aria-label="播放"><svg viewBox="0 0 24 24"><path d="M7 4Q7 2 9 3L22 11Q23.5 12 22 13L9 21Q7 22 7 20Z"/></svg><svg viewBox="0 0 24 24"><rect x="5" y="3" width="5" height="18" rx="1.5"/><rect x="14" y="3" width="5" height="18" rx="1.5"/></svg></button>';
		const seek =
			'<label class="seek"><canvas></canvas><input type=range min=0 step=".01" value="0" aria-label="播放进度"></label>';
		const title = '<div class="title"></div>';
		const now = '<span class="now">00:00</span>';
		const total = '<span class="total"></span>';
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
		const button = playerElement(root, "button");
		const slider = playerElement(root, "input");
		const canvas = playerElement(root, "canvas");
		const ctx = canvas.getContext("2d");
		const elapsed = playerElement(root, ".now");
		const totalTime = playerElement(root, ".total");
		let visible = true;
		let amp = 0;
		let focus = 0;
		let drag = false;
		let frame = 0;
		let last = 0;
		let phase = 0;
		let pending: number | null = null;
		let rail: string;
		let accent: string;
		let width: number;
		let height: number;
		function paint() {
			const css = getComputedStyle(root);
			rail = css.getPropertyValue("--rail");
			accent = css.getPropertyValue("--accent");
			width = canvas.clientWidth;
			height = canvas.clientHeight;
			const ratio = devicePixelRatio;
			canvas.width = width * ratio;
			canvas.height = height * ratio;
			// 只有进度条依赖画布。别把这项检查提前到绑定播放按钮之前。
			if (!ctx) throw new Error("无法绘制音频进度条");
			ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
			wake();
		}
		function wake() {
			if (!frame) frame = requestAnimationFrame(draw);
		}
		function draw(t: number) {
			frame = 0;
			const dt = Math.min(50, t - last);
			last = t;
			const play = !audio.paused && !audio.ended;
			const move = visible && play && !reduced.matches && !drag;
			const ease = reduced.matches ? 1 : 1 - Math.exp(-dt / 88);
			amp += (Number(move) - amp) * ease;
			focus += (Number(drag) - focus) * ease;
			phase += dt * 0.004 * amp;
			const end = +slider.max;
			const pos = drag ? +slider.value : (pending ?? audio.currentTime);
			if (!drag) slider.value = String(pos);
			const time = clock(pos);
			if (elapsed.textContent !== time) elapsed.textContent = time;
			const x = 6 + ((width - 12) * pos) / end;
			const y = height / 2;
			if (!ctx) throw new Error("无法绘制音频进度条");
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

		playerElement(root, ".title").textContent = this.dataset.title ?? "";
		playerElement(root, ".desc").textContent = this.dataset.artist ?? "";
		const duration = Number(this.dataset.duration);
		audio.preload = duration ? "none" : "metadata";
		audio.src = this.dataset.src;
		slider.max = String(duration || 1);
		slider.disabled = !duration;
		totalTime.textContent = duration ? clock(duration) : "--:--";
		slider.setAttribute("aria-label", this.dataset.title + " 播放进度");
		audio.onloadedmetadata = () => {
			if (!Number.isFinite(audio.duration)) return;
			slider.max = String(audio.duration);
			slider.disabled = false;
			totalTime.textContent = clock(audio.duration);
			if (pending !== null) {
				audio.currentTime = pending;
				pending = null;
			}
			wake();
		};
		const controls = playback(audio, () => {
			dockTrack(host, audio, () => button.click());
			state();
		});
		const cancelPreload = queuePreload(
			audio,
			() => host.isConnected && !drag && pending === null,
		);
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
			slider.value = String(
				Number(slider.value) + (event.key === "ArrowRight" ? 5 : -5),
			);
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

		const art = root.querySelector<HTMLImageElement>(".art");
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
			cancelPreload();
			controls.dispose();
			colors.disconnect();
			resize.disconnect();
			viewport.disconnect();
			cancelAnimationFrame(frame);
			audio.onpause =
				audio.ontimeupdate =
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
		this.dispose = null;
	}
}
if (!customElements.get("pounce-audio")) {
	customElements.define("pounce-audio", PostAudio);
}
