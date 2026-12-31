import type { Object3D, OrthographicCamera, Scene, WebGLRenderer } from "three";
import { createExpressions } from "./avatar-expressions";
import { bindAvatarInput, faceHeight } from "./avatar-input";
import { rigAvatar } from "./avatar-rig";
import { observeTilt } from "./avatar-tilt";

// 同一头像只保留一条绘制循环。交互延长绘制时间，空闲表情由独立定时器唤醒。
export function animate(
	canvas: HTMLCanvasElement,
	renderer: WebGLRenderer,
	scene: Scene,
	camera: OrthographicCamera,
	model: Object3D,
	signal: AbortSignal,
	setReady: (ready: boolean) => void,
): void {
	const rig = rigAvatar(model);
	const sensor = observeTilt(wake, signal);
	const motion = matchMedia("(prefers-reduced-motion: reduce)");
	let lost = false;
	let firstFrame = true;
	let visible = true;
	let frame = 0;
	let last = 0;
	let until = 0;
	const expressions = createExpressions(
		canvas,
		wake,
		() =>
			visible &&
			!document.hidden &&
			!signal.aborted &&
			!lost &&
			!motion.matches,
		() => input.dragging,
	);
	const input = bindAvatarInput(
		canvas,
		camera,
		model,
		rig,
		expressions,
		wake,
		signal,
	);

	function resize() {
		if (lost || signal.aborted) return;
		const w = canvas.clientWidth || 360;
		const h = canvas.clientHeight || 280;
		const vertical = Math.max(faceHeight, (5.95 * h) / w);
		camera.top = vertical / 2;
		camera.bottom = -camera.top;
		camera.right = (camera.top * w) / h;
		camera.left = -camera.right;
		camera.updateProjectionMatrix();
		renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
		renderer.setSize(w, h, false);
		wake();
	}

	function draw(now: number) {
		frame = 0;
		const dt = last ? Math.min(0.067, Math.max(0, now - last) / 1000) : 1 / 60;
		last = now;
		const { lookX, lookY, drag, cheek, pos } = input.sample();
		const { mood, direction, blink } = expressions.sample(now);
		const hover = mood ? 0 : cheek;

		// 把倾斜的偏移加到当前视线上。即使手指捏住了脸，手机转动时头像也要跟着动。
		const tilt = sensor.sample(now, !!drag);
		if (!drag && (tilt.x || tilt.y)) until = Math.max(until, now + 700);
		rig.update(
			dt,
			lookX + tilt.x,
			lookY + tilt.y,
			drag,
			blink,
			hover,
			mood,
			direction,
		);
		input.updateCursor(pos, cheek);
		renderer.render(scene, camera);
		if (firstFrame && !renderer.getContext().isContextLost()) {
			firstFrame = false;
			setReady(true);
		}
		if (now < until) frame = requestAnimationFrame(draw);
		else last = 0;
	}

	// 松手后脸颊和发梢还要晃一会儿。新动作只延长绘制时间，避免同时跑两次动画。
	function wake(ms = 1350) {
		if (lost) return;
		if (!visible || document.hidden || signal.aborted) return;
		until = Math.max(until, performance.now() + ms);
		if (!frame) frame = requestAnimationFrame(draw);
	}
	function syncSensor() {
		sensor.setActive(visible && !lost && !document.hidden && !motion.matches);
	}

	function visibility() {
		syncSensor();
		expressions.resetIdle();
		if (visible && !document.hidden) wake();
		else {
			cancelAnimationFrame(frame);
			frame = last = 0;
		}
		expressions.schedule();
	}

	// Three.js 先恢复渲染器，再重绘一帧。静止时也能恢复，不必等鼠标移动。
	canvas.addEventListener(
		"webglcontextlost",
		() => {
			lost = true;
			syncSensor();
			firstFrame = true;
			setReady(false);
			input.release();
			cancelAnimationFrame(frame);
			frame = last = 0;
			expressions.stop();
		},
		{ signal },
	);
	canvas.addEventListener(
		"webglcontextrestored",
		() => {
			lost = false;
			resize();
			visibility();
		},
		{ signal },
	);
	const bounds = new ResizeObserver(resize);
	const viewport = new IntersectionObserver(([entry]) => {
		visible = entry.isIntersecting;
		visibility();
	});
	signal.addEventListener(
		"abort",
		() => {
			cancelAnimationFrame(frame);
			expressions.stop();
			bounds.disconnect();
			viewport.disconnect();
		},
		{ once: true },
	);

	document.addEventListener("visibilitychange", visibility, { signal });
	window.addEventListener("scroll", () => wake(), {
		signal,
		capture: true,
		passive: true,
	});
	motion.addEventListener("change", visibility, { signal });
	bounds.observe(canvas);
	viewport.observe(canvas);
	resize();
	cancelAnimationFrame(frame);
	draw(performance.now());
	expressions.schedule();
}
