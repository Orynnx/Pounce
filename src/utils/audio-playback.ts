type PreloadTask = (done: () => void) => void;
interface Playback {
	audio: HTMLAudioElement;
	pause(): void;
	toggle(): Promise<void> | void;
	dispose(): void;
}

// 一页可以有多个播放器，但浮窗只控制最后选中的曲目。上一首在淡出期间仍可能处于播放状态。
let current: Playback | null = null;
// 换页时只断开各首曲目的节点。AudioContext 留给下一篇文章继续用。
let context: AudioContext | undefined;
const preloadQueue: PreloadTask[] = [];
let preloading = false;
let pageLoaded = document.readyState === "complete";
function idle(run: () => void) {
	if (window.requestIdleCallback) window.requestIdleCallback(run);
	else window.setTimeout(run, 400);
}

function shouldPreload() {
	const network: Navigator & {
		connection?: { saveData?: boolean; effectiveType?: string };
	} = navigator;
	const conn = network.connection;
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

// 页面就绪后在空闲时依次预载本站曲目，即使尚未点击播放或播放器仍在屏外。
// 这样读者第一次点播放、切到下一首时都能少等一会儿。省流量与慢速网络仍跳过预载。
export function queuePreload(
	audio: HTMLAudioElement,
	canLoad: () => boolean,
): () => void {
	let cancelPreload: (() => void) | null = null;
	const sameOrigin =
		new URL(audio.src, location.href).origin === location.origin;
	const preloadTask: PreloadTask = (done) => {
		if (!sameOrigin || !canLoad() || audio.readyState >= 3 || !audio.paused) {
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
		const timer = window.setTimeout(finish, 12000);
		cancelPreload = finish;
		audio.addEventListener("canplaythrough", finish, { once: true });
		audio.addEventListener("error", finish, { once: true });
		audio.preload = "auto";
		// 更改 preload 会唤醒已选定资源的加载。仅在资源尚未初始化时主动 load，避免取消刚发出的请求。
		if (audio.networkState === HTMLMediaElement.NETWORK_EMPTY) audio.load();
	};
	if (sameOrigin) {
		preloadQueue.push(preloadTask);
		drainPreload();
	}
	return () => {
		const idx = preloadQueue.indexOf(preloadTask);
		if (idx >= 0) preloadQueue.splice(idx, 1);
		cancelPreload?.();
	};
}

// 本站音频由音频线程平滑调节增益。外链保留原生播放，避免跨域静音。
export function playback(
	audio: HTMLAudioElement,
	onActive: () => void,
): Playback {
	let source: MediaElementAudioSourceNode | undefined;
	let gain: GainNode | undefined;
	let timer: number | undefined;
	let stopping = false;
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
			gain = undefined;
		}
	}
	function fade(target: 0 | 1) {
		clearTimeout(timer);
		timer = undefined;
		stopping = !target;
		const ms = target ? 100 : 80;
		if (gain) {
			const param = gain.gain;
			const now = gain.context.currentTime;
			const level = param.value;
			param.cancelScheduledValues(now);
			param.setValueAtTime(level, now);
			param.linearRampToValueAtTime(target, now + ms / 1000);
			if (!target) timer = window.setTimeout(finish, ms + 8);
		} else {
			const start = performance.now();
			const level = audio.volume;
			function step() {
				const t = Math.min(1, (performance.now() - start) / ms);
				audio.volume = level + (target - level) * t;
				if (t < 1) timer = window.setTimeout(step, 8);
				else if (!target) finish();
			}
			step();
		}
	}
	function finish() {
		timer = undefined;
		audio.pause();
	}
	const controls: Playback = {
		audio,
		pause() {
			if (!audio.paused) fade(0);
		},
		toggle() {
			// 失败的资源不会因再次 play 自动重试。仅在错误时重置，保留正常暂停位置。
			if (audio.error) audio.load();
			if (!audio.paused && !stopping) return controls.pause();
			if (current !== controls) current?.pause();
			current = controls;
			prepare();
			if (!audio.paused) {
				// 切回仍在淡出的曲目时，原生播放没有中断，不会再触发 play。
				// 撤销延迟暂停的同时，把浮窗控制权交还给这首曲目。
				fade(1);
				onActive();
				return;
			}
			clearTimeout(timer);
			timer = undefined;
			stopping = false;
			if (!gain) audio.volume = 0;
			return audio.play();
		},
		dispose() {
			clearTimeout(timer);
			audio.onplay = null;
			audio.onplaying = null;
			source?.disconnect();
			gain?.disconnect();
			if (current === controls) current = null;
		},
	};
	audio.onplay = () => {
		if (current === controls && !audio.paused) onActive();
	};
	audio.onplaying = () => {
		if (current === controls && !stopping && !audio.paused) fade(1);
	};
	return controls;
}

window.addEventListener("pagehide", () => current?.audio.pause());
