import { animateJob } from "./swarm-actions";
import { createCrew } from "./swarm-crew";
import {
	type Action,
	type Job,
	type Lane,
	planAction,
	type Worker,
} from "./swarm-model";

interface Block {
	el: Element;
	b: DOMRect;
	plan: Action;
}
interface ScheduleOptions {
	stage: HTMLElement;
	shells: Set<Element>;
	begin(el: Element): void;
	done(el: Element): void;
	settle(): void;
}

interface Schedule {
	active: ReadonlyMap<Element, Job>;
	busy(): boolean;
	play(batch: Block[], about: boolean): void;
	finish(el: Element): void;
	compact(now: number): void;
	align(): void;
	dispose(): void;
}

// 同步缩短进场间隔和绘制时间，保持光标与内容的落点一致。
const playbackRate = 1.6;
const workers: Worker[] = [
	[
		".portrait,.lake,.welcome,#post-cover,figure,.scene,.photo-pair,blog-diagram",
		"Media",
		"#de416b",
	],
	[
		".badges:first-child,.signature,.ticker,.side,#sidebar-sticky > *",
		"Style",
		"#8053d8",
	],
	["h1,h2,h3,h4,p,.story,.masthead,blockquote,.footer", "Type", "#008361"],
	[
		".hello,.feature,.entry,.volume",
		document.querySelector(".brand")?.textContent?.trim().slice(0, 15) ||
			"Author",
		"#b85b0d",
	],
	["*", "Layout", "#2373e0"],
];
const move = (x: number, y: number) => `translate3d(${x}px,${y}px,0)`;

export const surfaces =
	".home .cover,.archive,#post-container,.story.continuation";

// 先量出这批元素的位置和大小，再改 DOM。记下上一行的位置，判断能否用复制动画画下一行。
export function planBatch(
	entries: IntersectionObserverEntry[],
	pending: ReadonlySet<Element>,
): Block[] {
	const batch = entries
		.filter(
			(e) =>
				e.isIntersecting &&
				pending.has(e.target) &&
				e.intersectionRect.height >=
					Math.min(105, e.boundingClientRect.height * 0.4),
		)
		.map(({ target: el }) => ({ el, b: el.getBoundingClientRect() }))
		.filter(({ b }) => b.width > 0 && b.height > 0)
		.sort((a, b) => a.b.top - b.b.top || a.b.left - b.b.left);

	const rows = new Map<Element | null, DOMRect>();
	return batch.map(({ el, b }) => {
		const plan = planAction(el, b, rows.get(el.parentElement));
		if (el.matches("article,.entry,.volume,li")) rows.set(el.parentElement, b);
		return { el, b, plan };
	});
}

// 先按工具安排每段动画的开始时间。等快要画时再选光标，因为这期间读者可能滚动页面。
export function createSchedule({
	stage,
	shells,
	begin,
	done,
	settle,
}: ScheduleOptions): Schedule {
	const lanes: Lane[] = workers.map(([match, name, color]) => ({
		match,
		name,
		color,
		until: 0,
	}));
	const active = new Map<Element, Job>();
	const crew = createCrew(stage, active, workers, settle);
	let frame = 0;

	// 取消滚出屏幕的动画后，把后面的动画提前，否则光标会在原地等。
	function compact(now: number) {
		for (const lane of lanes) {
			let until = now;
			for (const job of active.values()) {
				if (job.lane !== lane) continue;
				const advance = job.start - until;
				if (advance > 0) {
					for (const a of job.effects) {
						const effect = a.effect;
						if (effect)
							effect.updateTiming({
								delay: (effect.getTiming().delay ?? 0) - advance,
							});
					}
					job.delay -= advance;
					job.start = until;
				}
				until = Math.max(until, job.start + job.duration);
			}
			lane.until = until;
		}
	}

	function finish(el: Element) {
		const job = active.get(el);
		if (!job) return;
		for (const a of job.effects) a.cancel();
		job.group.remove();
		active.delete(el);
		if (job.lane.el === el) job.lane.until = performance.now();
	}

	function play(batch: Block[], about: boolean) {
		const now = performance.now();
		const intro = about && !scrollY && batch[0].el.closest(".portrait-row");
		const arrival = crew.wake(now);
		const beats = [0, 490, 730, 1190, 1620, 2100, 2620, 2950, 3360];
		const dense = active.size + batch.length > 14;
		for (const [i, { el, b, plan }] of batch.entries()) {
			begin(el);
			const preferred =
				lanes.find((lane) => el.matches(lane.match)) ?? lanes[lanes.length - 1]; // 最后一条规则匹配所有元素
			const free = lanes.reduce((a, b) => (a.until <= b.until ? a : b));
			// 从顶部打开关于页时，从头像这一排开始，按 beats 里的时间依次出现。
			// 滚动后只安排新露出的内容，不必等上一屏画完。
			const beat = intro
				? beats[Math.min(i, beats.length - 1)]
				: Math.min(i, 6) * 210;
			const slot = now + Math.max(arrival, beat / playbackRate);
			const lane =
				preferred.until <= Math.max(slot, free.until) + 180 / playbackRate
					? preferred
					: free;
			const delay = Math.max(slot - now, lane.until - now);
			const duration = (plan.ms * (dense ? 0.82 : 1)) / playbackRate;
			lane.el = el;
			lane.until = now + delay + duration;
			const job = animateJob({
				el,
				b,
				lane,
				plan,
				stage,
				delay,
				duration,
				done: () => done(el),
			});
			const shell = el.closest(surfaces);
			if (shell && shells.delete(shell)) {
				shell.removeAttribute("data-draft-shell");
				job.effects.add(
					shell.animate([{ opacity: 0 }, { opacity: 1 }], {
						delay: delay + duration * 0.17,
						duration: 210 / playbackRate,
						fill: "backwards",
					}),
				);
			}
			// 滚走时，普通元素画到 54% 就算完成。分层卡片还要等里面的文字和配图出现。
			const commit = plan.layers ? 0.91 : 0.54;
			active.set(el, {
				...job,
				lane,
				delay,
				start: now + delay,
				duration,
				commit,
				height: b.height,
			});
		}
	}

	function align() {
		if (frame || !active.size) return;
		frame = requestAnimationFrame(() => {
			frame = 0;
			// 先批量读取坐标，再统一写入位移，避免滚动时反复触发布局。
			const boxes = [...active]
				.filter(
					([, job]) =>
						!["place", "duplicate"].includes(job.group.dataset.tool ?? ""),
				)
				.map(([el, job]) => [job, el.getBoundingClientRect()] as const);
			for (const [job, b] of boxes) {
				job.dx = Math.round(b.left + scrollX) - job.x;
				job.dy = Math.round(b.top + scrollY) - job.y;
				job.group.style.transform = move(job.dx, job.dy);
			}
		});
	}

	function dispose() {
		cancelAnimationFrame(frame);
		for (const job of active.values()) for (const a of job.effects) a.cancel();
		crew.dispose();
	}
	return { active, busy: crew.busy, play, finish, compact, align, dispose };
}
