import type { Mood } from "./avatar-rig";

type Expression = Exclude<Mood, "">;
const moods: readonly [Expression, number][] = [
	["wink", 340],
	["happy", 510],
	["curious", 880],
	["pout", 470],
];

export interface Expressions {
	react(kind: Expression, duration: number): void;
	cancelMood(): void;
	cancelBlink(): void;
	resetIdle(): void;
	schedule(): void;
	stop(): void;
	sample(now: number): { mood: Mood; direction: number; blink: number };
}

// 表情时间以毫秒计，与 requestAnimationFrame 使用同一个时钟。
// 鼠标移入或页面切到后台时，只取消随机表情，轻点触发的表情仍保留到期。
export function createExpressions(
	canvas: HTMLCanvasElement,
	wake: (duration: number) => void,
	canIdle: () => boolean,
	isDragging: () => boolean,
): Expressions {
	let timer: number | undefined;
	let blinkStart = Number.NEGATIVE_INFINITY;
	let mood: Mood = "";
	let previousMood: Mood = "";
	let spontaneous = false;
	let resetAt = 0;
	let nextMood = 0;
	let direction = 1;

	function react(kind: Expression, duration: number, idle = false) {
		spontaneous = idle;
		blinkStart = Number.NEGATIVE_INFINITY;
		mood = kind;
		resetAt = performance.now() + duration;
		wake(duration + 1050);
	}

	function cancelMood() {
		mood = "";
		spontaneous = false;
	}

	function stop() {
		window.clearTimeout(timer);
	}

	// 眨眼与随机表情共用一个计时器。恢复可见后重新计时，避免积压动作连续触发。
	function schedule() {
		stop();
		if (!canIdle()) return;
		timer = window.setTimeout(
			() => {
				const now = performance.now();
				if (!isDragging() && now > resetAt + 900) {
					if (now >= nextMood && !canvas.matches(":hover")) {
						const choices = moods.filter(([kind]) => kind !== previousMood);
						const [kind, duration] =
							choices[Math.floor(Math.random() * choices.length)];
						previousMood = kind;
						direction = Math.random() < 0.5 ? -1 : 1;
						react(kind, duration, true);
						nextMood = now + 8500 + Math.random() * 5200;
					} else {
						blinkStart = now;
						wake(260);
					}
				}
				schedule();
			},
			3150 + Math.random() * 2700,
		);
	}

	return {
		react,
		cancelMood,
		schedule,
		stop,
		cancelBlink() {
			blinkStart = Number.NEGATIVE_INFINITY;
		},
		resetIdle() {
			if (spontaneous) cancelMood();
			blinkStart = Number.NEGATIVE_INFINITY;
			nextMood = performance.now() + 5300;
		},
		sample(now) {
			const t = (now - blinkStart) / 215;
			const blink = t > 0 && t < 1 ? Math.sin(Math.PI * t) ** 2 : 0;
			if (now >= resetAt || (spontaneous && canvas.matches(":hover")))
				cancelMood();
			return { mood, direction, blink };
		},
	};
}
