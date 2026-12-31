import { type Object3D, type OrthographicCamera, Vector3 } from "three";
import type { Expressions } from "./avatar-expressions";
import type { Rig, RigDrag } from "./avatar-rig";

type Point = { x: number; y: number };
type Drag = Point & RigDrag & { id: number; scale: number; start: Point };
export interface AvatarInput {
	readonly dragging: boolean;
	release(): void;
	updateCursor(pos: Point | undefined, cheek: number): void;
	sample(): {
		pos?: Point;
		lookX: number;
		lookY: number;
		cheek: number;
		drag?: RigDrag;
	};
}

const eyeY = -0.54;
export const centerY = 0.59;
export const faceHeight = 5.56;

export function bindAvatarInput(
	canvas: HTMLCanvasElement,
	camera: OrthographicCamera,
	model: Object3D,
	rig: Rig,
	expressions: Expressions,
	wake: () => void,
	signal: AbortSignal,
): AvatarInput {
	let pointer: Point | undefined;
	let drag: Drag | undefined;
	const point = new Vector3();

	// 脸转过去后，能捏的位置也要跟着动。两边的脸颊和毛尖都能抓住。
	function cheekAt({ x, y }: Point) {
		for (const side of [-1, 1]) {
			for (const [cx, cy, cz] of [
				[1.05, -1.15, 1.4],
				[1.72, -0.97, 0.56],
			]) {
				point.set(side * cx, cy, cz).applyMatrix4(model.matrix);
				if (((point.x - x) / 0.71) ** 2 + ((point.y - y) / 0.58) ** 2 < 1)
					return side;
			}
		}
		return 0;
	}

	// 滚动时头像会移动，鼠标可能没动。每帧都按画布现在的位置重新算视线方向。
	function project(pointer: Point) {
		const rect = canvas.getBoundingClientRect();
		const scale = (2 * camera.top) / rect.height;
		const x = (pointer.x - rect.left - rect.width / 2) * scale;
		const y = centerY - (pointer.y - rect.top - rect.height / 2) * scale;
		return { x, y, scale };
	}

	function move(e: PointerEvent) {
		if (!e.isPrimary || (drag && drag.id !== e.pointerId)) return;
		pointer = { x: e.clientX, y: e.clientY };
		if (drag) {
			drag.dx = (pointer.x - drag.start.x) * drag.scale;
			drag.dy = (drag.start.y - pointer.y) * drag.scale;
		}
		wake();
		return pointer;
	}

	function tapAt({ x, y }: Point) {
		point.set(0, -0.95, 1.85).applyMatrix4(model.matrix);
		if (Math.hypot(point.x - x, point.y - y) < 0.38) return "pout";
		point.set(0, 0.98, 1.23).applyMatrix4(model.matrix);
		if (Math.hypot((point.x - x) / 1.32, point.y - y) < 1) return "happy";
		return "";
	}
	function down(e: PointerEvent) {
		if (e.button !== 0 || drag) return;
		const start = move(e);
		if (!start) return;
		const pos = project(start);
		const side = cheekAt(pos);
		if (!side) {
			const kind = tapAt(pos);
			if (kind) expressions.react(kind, kind === "happy" ? 490 : 430);
			return;
		}
		expressions.cancelMood();
		canvas.setPointerCapture(e.pointerId);
		// 捏住后只算手指移动了多远。沿用按下时的比例，转头就不会把脸越拉越长。
		drag = { ...pos, id: e.pointerId, start, dx: 0, dy: 0 };
		rig.grab(side);
		e.preventDefault();
	}
	function release(e?: PointerEvent) {
		if (drag && e && drag.id !== e.pointerId) return;
		if (drag && e?.type === "pointerup") expressions.react("happy", 270);
		if (drag && canvas.hasPointerCapture(drag.id))
			canvas.releasePointerCapture(drag.id);
		drag = undefined;
		// 鼠标松开后还在屏幕上，手指离开后不应继续盯着最后的触点。
		if (e?.pointerType !== "mouse") pointer = undefined;
		wake();
	}

	const { cursor, touchAction } = canvas.style;
	canvas.style.touchAction = "pan-y pinch-zoom";
	signal.addEventListener(
		"abort",
		() => {
			release();
			canvas.style.cursor = cursor;
			canvas.style.touchAction = touchAction;
		},
		{ once: true },
	);
	canvas.addEventListener("pointerdown", down, { signal });
	canvas.addEventListener("lostpointercapture", release, { signal });
	window.addEventListener("pointermove", move, { signal, passive: true });
	window.addEventListener("pointerup", release, { signal });
	window.addEventListener("pointercancel", release, { signal });
	window.addEventListener("blur", () => release(), { signal });
	document.documentElement.addEventListener(
		"pointerleave",
		() => {
			if (!drag) release();
		},
		{ signal },
	);

	return {
		release,
		get dragging() {
			return !!drag;
		},
		sample() {
			const pos = pointer && project(pointer);
			const aim = drag ?? pos;
			const cheek = pos && !drag ? cheekAt(pos) : 0;
			return {
				pos,
				lookX: (aim?.x ?? 0) / faceHeight,
				lookY: (eyeY - (aim?.y ?? eyeY)) / faceHeight,
				cheek,
				drag,
			};
		},
		// 先根据脸颊位置决定这帧的表情。转头后再判断鼻尖和额头在哪儿，手形光标才能对准。
		updateCursor(pos, cheek) {
			canvas.style.cursor = drag
				? "grabbing"
				: cheek
					? "grab"
					: pos && tapAt(pos)
						? "pointer"
						: "";
		},
	};
}
