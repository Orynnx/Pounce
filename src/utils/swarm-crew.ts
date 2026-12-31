import type { Job, Point, Route, Worker } from "./swarm-model";

interface ActiveRoute extends Route, Point {
	t: number;
	until: number;
	job: Job;
	target: Point;
}

interface Cursor extends Point {
	node: HTMLDivElement;
	iconNode: SVGSVGElement;
	i: number;
	name: string;
	color: string;
	icon: string;
	tool?: Route["tool"] | "";
	route: ActiveRoute | null;
	count: number;
	angle: number;
	vx: number;
	vy: number;
	from: Point;
	left: boolean;
	lead: number;
	fan: boolean;
}

export interface Crew {
	wake(now: number): number;
	busy(): boolean;
	dispose(): void;
}
// 所有元素共用这组光标。等动画即将开始时再选光标，避免它一直等着屏外的元素。
const arrow = '<path d="M2 2L22 16L11.5 17.5L6 25Z"/>';
const pen =
	'<path d="M2 2 18 6 22 14 14 22 6 18Z"/><path d="M2 2 11 11M14 22 22 14"/><circle cx="11" cy="11" r="2" fill="white"/>';
const caret = '<path d="M0 -9H4V-7H1V8H4V10H-4V8H-1V-7H-4V-9Z"/>';
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => x * x * (3 - 2 * x);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// 对应绘制层的两条 CSS 缓动曲线。只求解一次，笔尖沿 SVG 折线匀速前进。
function curve(a: number, b: number, c: number, d: number) {
	const at = (t: number, p: number, q: number) =>
		3 * t * (1 - t) * ((1 - t) * p + t * q) + t * t * t;
	const lut = Array.from({ length: 257 }, (_, i) => {
		let lo = 0;
		let hi = 1;
		for (let k = 0; k < 15; k++) {
			const m = (lo + hi) / 2;
			if (at(m, a, c) < i / 256) lo = m;
			else hi = m;
		}
		return at((lo + hi) / 2, b, d);
	});
	return (t: number) =>
		mix(lut[Math.floor(t * 256)], lut[Math.ceil(t * 256)], (t * 256) % 1);
}
const ease = curve(0.22, 0.72, 0.24, 1);
const glide = curve(0.42, 0, 0.19, 1);
function trace(route: Route, t: number): Point {
	const path = route.path;
	let i = route.index || 0;
	while (i && path[i].offset > t) i--;
	while (i < path.length - 2 && path[i + 1].offset <= t) i++;
	route.index = i;
	const a = path[i];
	const b = path[i + 1] || a;
	const u = clamp((t - a.offset) / (b.offset - a.offset || 1));
	const k =
		a.easing === "linear" ? u : a.easing === "ease" ? ease(u) : glide(u);
	return { x: mix(a.x, b.x, k), y: mix(a.y, b.y, k) };
}

export function createCrew(
	stage: HTMLElement,
	active: ReadonlyMap<Element, Job>,
	workers: readonly Worker[],
	onRest: () => void,
): Crew {
	const sky = document.createElement("div");
	sky.className = "swarm-crew";
	stage.append(sky);
	const roles = workers
		.map(([, name, color]) => [name, color])
		.concat([
			["Copy", "#bb3862"],
			["Ink", "#5c56d6"],
			["Photo", "#107eae"],
			["Edit", "#b34621"],
			["Grid", "#127a66"],
		]);
	const team: Cursor[] = roles.map(([name, color], i) => {
		const node = document.createElement("div");
		node.dataset.worker = name;
		node.className = "draft-mouse";
		node.style.color = color;
		const iconNode = document.createElementNS(
			"http://www.w3.org/2000/svg",
			"svg",
		);
		iconNode.setAttribute("viewBox", "0 0 24 27");
		iconNode.setAttribute("width", "21");
		iconNode.setAttribute("height", "24");
		iconNode.setAttribute("fill", "currentColor");
		iconNode.setAttribute("stroke", "white");
		iconNode.setAttribute("stroke-width", "1.6");
		iconNode.setAttribute("stroke-linejoin", "round");
		iconNode.innerHTML = arrow;
		const label = document.createElement("b");
		label.textContent = name;
		node.append(iconNode, label);
		sky.append(node);
		return {
			node,
			iconNode,
			name,
			color,
			i,
			x: 0,
			y: 0,
			angle: i * 2.4,
			icon: arrow,
			route: null,
			count: 0,
			vx: 0,
			vy: 0,
			from: { x: 0, y: 0 },
			left: false,
			lead: 0,
			fan: false,
		};
	});
	let frame = 0;
	let started = 0;
	let ending = 0;
	let last = 0;
	let origin: Point;
	let first = true;
	let previousScroll = scrollY;
	const bounded = (p: Point) => ({
		x: Math.max(68, Math.min(innerWidth - 68, p.x)),
		y: Math.max(88, Math.min(innerHeight - 60, p.y)),
	});
	function rest() {
		stage.removeAttribute("data-busy");
		stage.dispatchEvent(new Event("swarm:rest"));
	}
	function wake(now: number) {
		// 退场时又滚出了新内容，光标就从当前位置飞过去，避免跳回起点。
		ending = 0;
		if (frame) return 0;
		stage.setAttribute("data-busy", "");
		started = last = now;
		const upwards = scrollY < previousScroll;
		previousScroll = scrollY;
		origin = {
			x: innerWidth * 0.5,
			y: innerHeight * (first ? 0.34 : upwards ? 0.22 : 0.78),
		};
		for (const a of team) {
			a.x = first
				? a.i % 2
					? innerWidth + 32
					: -32
				: origin.x + Math.sin(a.angle) * 195;
			a.y = first
				? innerHeight * (0.14 + 0.13 * Math.floor(a.i / 2))
				: upwards
					? -25
					: innerHeight + 25;
			a.route = null;
			a.vx = a.vy = 0;
		}
		const lead = first ? 350 : 140;
		first = false;
		frame = requestAnimationFrame(tick);
		return lead;
	}
	function assign(age: number): Point {
		const work: ActiveRoute[] = [];
		const sx = scrollX;
		const sy = scrollY;
		let fx = 0;
		let fy = 0;
		let n = 0;
		// 使用内容自身的动画时钟，快速滚动改变延迟时交接点也随之移动。
		for (const job of active.values()) {
			const t = (Number(job.life.currentTime ?? 0) - job.delay) / job.duration;
			const x = job.x + (job.dx || 0) - sx;
			const y = job.y + (job.dy || 0) - sy;
			for (const r of job.routes) {
				const p = r.path[0];
				const until = (p.offset - t) * job.duration;
				if (t > r.path[r.path.length - 1].offset || until > 470) continue;
				// 保留路径对象的引用。滚动只改变坐标和时间，原来的光标可以接着画。
				const target = { x: x + p.x, y: y + p.y };
				work.push(Object.assign(r, { x, y, t, until, job, target }));
				fx += target.x;
				fy += target.y;
				n++;
			}
		}
		// 先画最早要用到的路径。距离相近时，优先选工具匹配、已经画得较少的光标。
		work.sort((a, b) => a.until - b.until);
		// 滚动后几段动画可能挤到一起。光标不够时，稍后才开始的路径留到下一帧再选。
		if (work.length > team.length) work.length = team.length;
		for (const a of team)
			if (a.route && !work.includes(a.route)) a.route = null;
		for (const r of work) {
			if (team.some((a) => a.route === r)) continue;
			let best: Cursor | undefined;
			let score = Number.POSITIVE_INFINITY;
			for (const a of team) {
				if (a.route) continue;
				const affinity =
					a.name === r.role || (r.tool === "pen" && a.name === "Ink");
				const cost = dist(a, r.target) - (affinity ? 330 : 0) + a.count * 32;
				if (cost < score) {
					best = a;
					score = cost;
				}
			}
			if (!best) continue;
			best.route = r;
			best.count++;
			best.from = { x: best.x, y: best.y };
			best.lead = Math.max(1, r.until);
			best.fan = age < 140 && best.lead > 270;
			r.job.group.dataset[r.tool === "relay" ? "partner" : "owner"] = best.name;
			if (r.tool !== "relay") r.job.group.style.color = best.color;
			else r.job.group.style.setProperty("--partner", best.color);
		}
		return bounded(n ? { x: fx / n, y: fy / n } : origin);
	}
	function tick(now: number) {
		const dt = Math.max(1, Math.min(42, now - last));
		last = now;
		const age = now - started;
		// 最后一项完成时锁定各自的退场方向。收工后直接飞出屏幕，不跟随用户的鼠标。
		if (!active.size && !ending) {
			ending = now;
			for (const a of team) {
				a.from = { x: a.x, y: a.y };
				a.left = a.x < innerWidth / 2;
				a.vx = a.vy = 0;
			}
		}
		const exit = ending ? clamp((now - ending) / 610) : 0;
		if (exit >= 1) {
			sky.style.opacity = "0";
			frame = 0;
			rest();
			onRest();
			return;
		}
		sky.style.opacity = "1";
		const focus = assign(age);
		const ring = (a: Cursor, center: Point, radius: number) => {
			const angle = a.angle + age * 0.0027;
			return {
				x: center.x + Math.cos(angle) * radius,
				y: center.y + Math.sin(angle) * radius * 0.74,
			};
		};
		for (const a of team) {
			const r = a.route;
			const working = r && r.until <= 0;
			if (ending) {
				// 从收工位置向两侧散开，给光标后的姓名标签留足屏外距离。
				const u = smooth(clamp(exit / 0.94));
				a.x = mix(a.from.x, a.left ? -160 : innerWidth + 160, u);
				a.y = a.from.y + Math.sin(a.angle) * 96 * u;
			} else if (working) {
				const p = trace(r, r.t);
				a.x = r.x + p.x;
				a.y = r.y + p.y;
				a.vx = a.vy = 0;
			} else if (r) {
				// 光标从屏幕两边飞到一起，再沿切线飞向各自的起笔处。
				const progress = clamp(1 - r.until / a.lead);
				const fan = a.fan;
				const mid = ring(a, origin, 68 + a.i * 4);
				const u =
					fan && progress < 0.57
						? smooth(progress / 0.57)
						: smooth(fan ? clamp((progress - 0.57) / 0.43) : progress);
				const start = fan && progress >= 0.57 ? mid : a.from;
				const dest = fan && progress < 0.57 ? mid : r.target;
				const bow =
					Math.sin(Math.PI * u) *
					(a.i % 2 ? 1 : -1) *
					Math.min(54, dist(start, dest) * 0.18);
				a.x = mix(start.x, dest.x, u) + bow * 0.35;
				a.y = mix(start.y, dest.y, u) + bow;
			} else {
				// 还没轮到的光标在下一处要画的位置附近散开。
				const center = age < 260 ? origin : focus;
				const goal = ring(a, center, 75 + a.i * 8);
				let x = goal.x;
				let y = goal.y;
				for (const b of team) {
					if (a === b) continue;
					const d = dist(a, b) || 1;
					const push = Math.max(0, (b.route ? 84 : 43) - d) / d;
					x += (a.x - b.x) * push;
					y += (a.y - b.y) * push;
				}
				const gain = 1 - Math.exp(-dt / 57);
				a.vx = mix(a.vx, (x - a.x) / 94, gain);
				a.vy = mix(a.vy, (y - a.y) / 94, gain);
				a.x += a.vx * dt;
				a.y += a.vy * dt;
			}
			const node = a.node;
			const tool = working && r.t < r.job.base ? r.tool : "";
			const icon = tool === "pen" ? pen : tool === "type" ? caret : arrow;
			if (a.icon !== icon) {
				a.iconNode.innerHTML = icon;
				a.icon = icon;
			}
			if (a.tool !== tool) {
				node.dataset.tool = tool;
				a.tool = tool;
			}
			const flip =
				a.x > innerWidth - 130 || (working && r.tool === "relay" && a.x > 120);
			const classes =
				"draft-mouse" +
				(working ? " working" : "") +
				(flip ? " flip" : "") +
				(tool === "duplicate" || tool === "stamp" ? " copy-tool" : "");
			if (node.className !== classes) node.className = classes;
			node.style.transform = `translate3d(${a.x}px,${a.y}px,0)`;
		}
		frame = requestAnimationFrame(tick);
	}
	return {
		wake,
		busy: () => !!frame,
		dispose() {
			rest();
			cancelAnimationFrame(frame);
		},
	};
}
