import type {
	Action,
	AnimationGroup,
	Lane,
	Layer,
	Route,
	Step,
} from "./swarm-model";

const ease = "cubic-bezier(.22,.72,.24,1)";
const glide = "cubic-bezier(.42,0,.19,1)";
const move = (x: number, y: number) => `translate3d(${x}px,${y}px,0)`;
interface JobOptions {
	el: Element;
	b: DOMRect;
	lane: Lane;
	plan: Action;
	stage: HTMLElement;
	delay: number;
	duration: number;
	done: () => void;
}
export function animateJob({
	el,
	b,
	lane,
	plan,
	stage,
	delay,
	duration,
	done,
}: JobOptions): AnimationGroup {
	const x = Math.round(b.left + scrollX);
	const y = Math.round(b.top + scrollY);
	const w = Math.round(b.width);
	const h = Math.round(b.height);
	const group = document.createElement("div");
	group.className = "swarm-job";
	group.dataset.tool = plan.tool;
	group.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;color:${lane.color}`;
	const effects = new Set<Animation>();
	const base = plan.layers
		? 1 - Math.min(0.59, (plan.layers.length * 285) / plan.ms)
		: 1;
	// phase 和 span 都是整项动画的时间比例。光标路径和元素关键帧共用这条时间轴。
	let phase = 0;
	let span = base;
	function play(
		target: Element,
		frames: Keyframe[],
		start = 0,
		end = 1,
		easing = "linear",
	) {
		const a = target.animate(frames, {
			delay: delay + duration * (phase + start * span),
			duration: duration * span * (end - start),
			easing,
			fill: "backwards",
		});
		effects.add(a);
		return a;
	}
	function part(className: string) {
		const node = document.createElement("div");
		node.className = className;
		group.append(node);
		return node;
	}
	const fade = (node: Element, a: number, z: number) =>
		play(node, [{ opacity: 0 }, { opacity: 1 }], a, z, ease);
	// 行内文字未必支持 clip-path，落笔之前单独锁住透明度。
	const hold = (node: Element, until: number) =>
		play(node, [{ opacity: 0 }, { opacity: 0 }], 0, until);
	const pulse = (cx: number, cy: number, t: number, length = 0.19) => {
		const ring = part("draft-click");
		ring.style.left = `${cx}px`;
		ring.style.top = `${cy}px`;
		play(
			ring,
			[
				{ opacity: 0, transform: "scale(.15)" },
				{ opacity: 1, offset: 0.12 },
				{ opacity: 0, transform: "scale(1.25)" },
			],
			t,
			t + length,
			"ease-out",
		);
	};
	const guides = (a: number, z: number) => {
		const lines = part("draft-lines");
		play(
			lines,
			[
				{ opacity: 0 },
				{ opacity: 0.62, offset: 0.31 },
				{ opacity: 0.62, offset: 0.78 },
				{ opacity: 0 },
			],
			a,
			z,
		);
	};
	const lead: Step[] = [];
	let path = lead;
	const point = (offset: number, x: number, y: number, easing = glide) =>
		path.push({
			offset: phase + span * offset,
			x,
			y,
			easing: easing === ease ? "ease" : easing,
		});
	switch (plan.tool) {
		case "type": {
			const { target, stops, rect, y: top, height } = plan.line;
			const start = 0.26;
			const end = 0.79;
			// 插入符逐字前进。换行后将余下的行一起显现，长文无需等待读完。
			const caret = part("draft-caret");
			caret.style.height = `${height}px`;
			const clip: Keyframe[] = [];
			const positions: Keyframe[] = [];
			const dx = b.left - rect.left;
			for (const [i, left] of stops.entries()) {
				const offset = i / (stops.length - 1);
				clip.push({
					offset: offset * 0.8,
					clipPath: `inset(-2px ${Math.max(0, rect.width - left - dx)}px ${Math.max(0, rect.bottom - b.top - top - height - 2)}px 0)`,
					easing: "steps(1,end)",
				});
				positions.push({
					offset: offset * 0.78,
					transform: move(left, top),
					easing: "steps(1,end)",
				});
			}
			fade(el, start, 0.34);
			if (el !== target) hold(target, start);
			clip[clip.length - 1].easing = ease;
			clip.push({ offset: 1, clipPath: "inset(-4px)" });
			play(target, clip, start, 0.93);
			positions.push({ ...positions.at(-1), offset: 1 });
			play(caret, positions, start, 0.94);
			play(
				caret,
				[
					{ opacity: 0 },
					{ opacity: 1, offset: 0.04 },
					{ opacity: 1, offset: 0.87 },
					{ opacity: 0 },
				],
				0.21,
				0.94,
			);
			const sy = top + height * 0.6;
			point(0.2, stops[0], sy);
			point(start, stops[0], sy, "linear");
			point(end, stops[stops.length - 1], sy);
			point(0.93, stops[stops.length - 1] + 12, sy + 5);
			pulse(stops[0], sy, 0.18);
			break;
		}
		case "stamp": {
			const { items } = plan;
			fade(el, 0.2, 0.32);
			const stride = 0.6 / Math.max(1, items.length - 1);
			for (const [i, item] of items.entries()) {
				const t = 0.21 + i * stride;
				const prev = items[i - 1];
				const from = move(0, -5);
				if (prev) point(t - stride * 0.78, prev.x, prev.y);
				point(t, item.x, item.y);
				play(
					item.node,
					[
						{ opacity: 0, transform: `${from} scale(.94)` },
						{ opacity: 1, transform: "scale(1.04)", offset: 0.77 },
						{ opacity: 1, transform: "none" },
					],
					t,
					t + Math.min(0.15, stride * 0.45),
					ease,
				);
				if (items.length <= 6) pulse(item.x, item.y, t);
			}
			break;
		}
		case "paint": {
			const cx = Math.min(96, w * 0.26);
			const cy = h * 0.51;
			const palette = part("draft-palette");
			palette.style.left = `${cx}px`;
			palette.style.top = `${cy}px`;
			palette.innerHTML = "<i></i><i></i><i></i>";
			point(0.19, cx - 25, cy);
			point(0.33, cx, cy);
			point(0.69, cx, cy);
			point(0.85, cx + 16, cy - 9);
			play(
				palette,
				[
					{ opacity: 0, transform: "scale(.7)" },
					{ opacity: 1, transform: "scale(1)", offset: 0.18 },
					{ opacity: 1, offset: 0.78 },
					{ opacity: 0, transform: "scale(.93)" },
				],
				0.09,
				0.53,
			);
			pulse(cx, cy, 0.33);
			const circle = (r: number) => `circle(${r}px at ${cx}px ${cy}px)`;
			play(
				el,
				[
					{ opacity: 0, clipPath: circle(0) },
					{ opacity: 1, clipPath: circle(Math.hypot(w, h) + 22) },
				],
				0.34,
				0.85,
				ease,
			);
			break;
		}
		case "pen": {
			fade(el, 0.19, 0.32);
			// 从左侧花瓣起笔，顺着花心依次画完。短瓣也留出可辨认的时间。
			const strokes = plan.strokes;
			const first = strokes.reduce(
				(best, s, i) =>
					s.points[0].px < strokes[best].points[0].px ? i : best,
				0,
			);
			const total = strokes.reduce((sum, s) => sum + Math.max(90, s.travel), 0);
			let t = 0.16;
			for (let i = 0; i < strokes.length; i++) {
				const { petal, length, points, travel } =
					strokes[(first + i) % strokes.length];
				const slot = (0.73 * Math.max(90, travel)) / total;
				const draw = slot * 0.88;
				const outline = points.map(({ px, py, at, travel: distance }) => {
					const offset = distance / travel;
					point(t + draw * offset, px, py, "linear");
					return { offset, strokeDashoffset: String(length - at) };
				});
				play(
					petal,
					[
						...outline.map((k) => ({
							...k,
							offset: (k.offset * draw) / (draw + 0.045),
						})),
						{ offset: 1, strokeDashoffset: "0" },
					],
					t,
					t + draw + 0.045,
				);
				const ink = {
					stroke: "currentColor",
					strokeWidth: "1.8px",
					strokeDasharray: String(length),
				};
				play(
					petal,
					[
						{ ...ink, strokeOpacity: 0, fillOpacity: 0 },
						{ ...ink, strokeOpacity: 1, fillOpacity: 0, offset: 0.04 },
						{
							...ink,
							strokeOpacity: 1,
							fillOpacity: 0,
							offset: draw / (draw + 0.045),
						},
						{ ...ink, strokeOpacity: 0, fillOpacity: 1 },
					],
					t,
					t + draw + 0.045,
				);
				t += slot;
			}
			break;
		}
		case "duplicate":
		case "place": {
			const copy = plan.tool === "duplicate";
			const dx = copy ? 0 : Math.min(80, w * 0.21);
			const dy = copy ? plan.dy : -Math.min(54, h * 0.25);
			const cx = w * 0.55;
			const cy = h * 0.49;
			point(0.2, cx + dx, cy + dy);
			point(0.31, cx + dx, cy + dy);
			point(0.69, cx, cy);
			point(0.87, cx + 15, cy + 8);
			pulse(cx + dx, cy + dy, 0.22);
			play(
				el,
				[
					{ opacity: 0, transform: "none", easing: "steps(1,end)" },
					{ opacity: 0, offset: 0.04, transform: `${move(dx, dy)} scale(.92)` },
					{
						opacity: 0.75,
						offset: 0.24,
						transform: `${move(dx, dy)} scale(.96)`,
						easing: glide,
					},
					{ opacity: 1, transform: "none" },
				],
				0.19,
				0.69,
			);
			if (el.matches(".portrait")) {
				const status = el.querySelector(":scope > span");
				if (status)
					play(
						status,
						[
							{ opacity: 0, transform: "scale(.5)" },
							{ opacity: 1, transform: "scale(1.12)", offset: 0.72 },
							{ opacity: 1, transform: "none" },
						],
						0.62,
						0.9,
					);
			} else guides(0.5, 0.86);
			break;
		}
		default: {
			point(0.21, 0, 0);
			point(0.29, 0, 0);
			point(0.71, w, h);
			point(0.86, w + 7, h - 8);
			pulse(0, 0, 0.22);
			guides(0.12, 0.69);
			const box = part("draft-box");
			box.innerHTML = "<i></i><i></i><i></i><i></i>";
			play(
				box,
				[{ transform: "scale(.01)" }, { transform: "none" }],
				0.29,
				0.71,
				glide,
			);
			play(
				box,
				[
					{ opacity: 0 },
					{ opacity: 1, offset: 0.08 },
					{ opacity: 1, offset: 0.8 },
					{ opacity: 0 },
				],
				0.23,
				0.99,
			);
			if (w > 200 && h > 100) {
				const size = part("draft-size");
				size.textContent = `${w} × ${h}`;
				fade(size, 0.64, 0.76);
			}
			fade(el, 0.43, 0.8);
		}
	}

	// 同一张卡最多占用两支笔。底板就绪后在最后一个落点交接，
	// 第二支笔排文字，第一支笔同时放图和控件。
	if (lead.length === 1) lead.push({ ...lead[0], offset: base * 0.8 });
	const routes: Route[] = [
		{
			path: lead,
			tool: plan.tool,
			role: plan.tool === "pen" ? "Ink" : lane.name,
		},
	];
	if (plan.layers) {
		const tip = lead[lead.length - 1];
		const sign = tip.x > w * 0.5 ? -1 : 1;
		const partner = [
			{
				offset: base * 0.88,
				x: tip.x + sign * 34,
				y: tip.y - 16,
				easing: glide,
			},
			{
				offset: base * 0.97,
				x: tip.x + sign * 12,
				y: tip.y - 6,
				easing: glide,
			},
		];
		lead.push({ ...tip, offset: base * 0.99 });
		const lines = plan.layers.filter((layer) => layer.line);
		const parts = plan.layers.filter((layer) => !layer.line);
		const shared = lines.length && parts.length;
		routes.push({
			path: partner,
			tool: "relay",
			role: lines.length ? "Type" : "Media",
		});
		const joint = part("draft-click draft-joint");
		joint.style.left = `${tip.x + sign * 6}px`;
		joint.style.top = `${tip.y - 3}px`;
		play(
			joint,
			[
				{ opacity: 0, scale: ".2" },
				{ opacity: 1, offset: 0.35 },
				{ opacity: 0, scale: "1.35" },
			],
			0.92,
			1.09,
		);
		phase = base;
		span = 1 - base;
		function draw(layers: Layer[], route: Step[]) {
			path = route;
			const step = 1 / layers.length;
			for (const [
				i,
				{ node, x: cx, y: cy, image, line, end: right },
			] of layers.entries()) {
				const hit = (i + 0.47) * step;
				const end = hit + step * 0.51;
				point(hit, cx, cy, line ? ease : glide);
				if (line) point(end, right, cy);
				else point(hit + step * 0.25, cx, cy);
				if (!line && step > 0.12) pulse(cx, cy, hit, step * 0.51);
				if (image) {
					play(
						node,
						[
							{ opacity: 0, scale: ".91" },
							{ opacity: 1, scale: "1" },
						],
						hit,
						end,
						ease,
					);
				} else if (line) {
					hold(node, hit);
					play(
						node,
						[
							{ clipPath: "inset(-4px 100% -4px 0px)" },
							{ clipPath: "inset(-4px)" },
						],
						hit,
						end,
						ease,
					);
				} else {
					play(
						node,
						[
							{ opacity: 0, translate: "0 5px" },
							{ opacity: 1, translate: "none" },
						],
						hit,
						end,
						ease,
					);
				}
			}
		}
		if (shared) {
			draw(lines, partner);
			draw(parts, lead);
		} else draw(plan.layers, partner);
	}
	phase = 0;
	span = 1;
	stage.append(group);
	const life = play(group, [
		{ opacity: 0 },
		{ opacity: 1, offset: 0.09 },
		{ opacity: 1, offset: 0.985 },
		{ opacity: 0 },
	]);
	life.effect?.updateTiming({ fill: "none" });
	life.addEventListener("finish", done, { once: true });
	return { group, x, y, effects, life, routes, base };
}
