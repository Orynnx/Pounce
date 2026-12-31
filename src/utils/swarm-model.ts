// 先量出每个元素的位置和大小，定好开始时间再生成关键帧。
// 路径坐标相对于元素本身，offset 表示整段动画的进度。
export interface Point {
	x: number;
	y: number;
}
interface TextLine {
	target: Element;
	rect: DOMRect;
	stops: number[];
	y: number;
	height: number;
}
interface PenPoint {
	px: number;
	py: number;
	at: number;
	travel: number;
}
interface Stroke {
	petal: SVGPathElement;
	length: number;
	points: PenPoint[];
	travel: number;
}
export interface Layer extends Point {
	node: Element;
	image: boolean;
	line: boolean;
	end: number;
}

// 打字时需要知道每个字的位置，复制时需要知道两行相隔多远。
export type Action = { ms: number; layers?: Layer[] } & (
	| { tool: "type"; line: TextLine }
	| { tool: "pen"; strokes: Stroke[] }
	| { tool: "stamp"; items: (Point & { node: HTMLElement })[] }
	| { tool: "duplicate"; dy: number }
	| { tool: "paint" | "place" | "frame" }
);

export interface Step extends Point {
	offset: number;
	easing: string;
}
export interface Route {
	path: Step[];
	tool: Action["tool"] | "relay";
	role: string;
	index?: number;
}
export type Worker = readonly [match: string, name: string, color: string];
export interface Lane {
	match: string;
	name: string;
	color: string;
	until: number;
	el?: Element;
}

export interface AnimationGroup extends Point {
	group: HTMLDivElement;
	effects: Set<Animation>;
	life: Animation;
	routes: Route[];
	base: number;
}

// start 为 performance.now() 时钟上的开始时刻，delay 是元素动画内部的等待时间。
export interface Job extends AnimationGroup {
	lane: Lane;
	delay: number;
	start: number;
	duration: number;
	commit: number;
	height: number;
	dx?: number;
	dy?: number;
}

// 从渲染后的结构找落点。段内的强调和图标留给所属的文字或按钮。
// 新模板可用 data-swarm-atom / data-swarm-group 指定合并或拆分的边界。
const skip =
	"script,style,link,template,noscript,br,[hidden],.sr-only,[data-no-swarm],.turn-tile";
const media =
	"img,picture,video,canvas,iframe,.photo,.thumb,.preview,.pattern,.profile-portrait";
const text =
	"p,h1,h2,h3,h4,h5,h6,figcaption,blockquote,pre,code,summary,small,time,dt,dd";
const control = 'button,input,select,textarea,[role="button"],[role="tab"]';
const inline =
	"a,span,strong,b,i,em,abbr,sub,sup,kbd,mark,s,small,time,code,br,svg,img";
const unit =
	"[data-swarm-atom],.entry-meta,.dateline,.meta,.topics,.contacts,.labels,.controls,.reading-meter,school-name,footer-quote,site-age";
const hasText = (el: Element) =>
	Array.from(el.childNodes).some(
		(n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim(),
	);

function layersFor(el: Element, b: DOMRect, action: Action): Layer[] {
	const layers: Layer[] = [];
	const lineTarget = action.tool === "type" ? action.line.target : null;
	// 图标和按钮各自做一次动画。如果继续拆 SVG，里面的每条 path 都会再播一遍。
	if (
		lineTarget === el ||
		action.tool === "stamp" ||
		el.matches(
			text +
				"," +
				media +
				"," +
				control +
				",.portrait,[data-swarm-atom],svg,table,details,blog-diagram",
		)
	)
		return layers;
	function visit(node: Element) {
		if (node.matches(skip) || node === lineTarget) return;
		if (node.matches("svg,signature-disc")) return;
		const style = getComputedStyle(node);
		if (style.display === "none" || style.visibility === "hidden") return;
		const r = node.getBoundingClientRect();
		const hasBox = r.width > 1 && r.height > 1;
		if (!hasBox && style.display !== "contents") return;
		const image = node.matches(media);
		const leaf =
			node.matches(text) ||
			node.matches(control) ||
			node.matches(unit) ||
			image ||
			(node.matches("a") &&
				!node.querySelector("h1,h2,h3,h4,p,picture,figure,.copy,.caption")) ||
			(hasText(node) &&
				Array.from(node.children).every((child) => child.matches(inline)));
		if (
			!hasBox ||
			node.contains(lineTarget) ||
			node.matches("[data-swarm-group]") ||
			(!leaf && node.children.length)
		) {
			for (const child of node.children) visit(child);
			return;
		}
		if (
			!leaf &&
			!hasText(node) &&
			style.backgroundImage === "none" &&
			style.backgroundColor === "rgba(0, 0, 0, 0)" &&
			!node.matches("hr")
		)
			return;
		// 在容器内部取点，避免把光标带到被 overflow 裁掉的区域。
		const left = Math.max(r.left, b.left);
		const right = Math.min(r.right, b.right);
		const top = Math.max(r.top, b.top);
		const bottom = Math.min(r.bottom, b.bottom);
		if (right <= left || bottom <= top) return;
		const line = !image && node.matches(`${text},.quote,.description,b,strong`);
		layers.push({
			node,
			image,
			line,
			x:
				left -
				b.left +
				(line ? 2 : Math.min((right - left) * 0.5, image ? 145 : 48)),
			y: top - b.top + Math.min((bottom - top) * 0.5, image ? 98 : 22),
			end: right - b.left,
		});
	}
	// 昼夜图共享一个视差遮罩，切换按钮单独安装。
	const children = el.matches(".welcome")
		? el.querySelectorAll(".sky-switch")
		: el.children;
	for (const child of children) visit(child);
	return layers;
}

// 在原始 DOM 上量取字形和 SVG 路径，避免改动正文或内联排版。
const glyphs =
	typeof Intl.Segmenter === "function" &&
	new Intl.Segmenter(undefined, { granularity: "grapheme" });

function lineOf(target: Element | null, b: DOMRect): TextLine | undefined {
	if (!target) return;
	const rect = target.getBoundingClientRect();
	const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
	const range = new Range();
	const stops: number[] = [];
	let first: DOMRect | undefined;
	outer: for (let n = walker.nextNode(); n; n = walker.nextNode()) {
		if (
			!(n instanceof Text) ||
			!n.data.trim() ||
			n.parentElement?.closest("svg,script,style,[hidden]")
		)
			continue;
		let offset = 0;
		for (const part of glyphs ? glyphs.segment(n.data) : n.data) {
			const length =
				typeof part === "string" ? part.length : part.segment.length;
			range.setStart(n, offset);
			offset += length;
			range.setEnd(n, offset);
			const r = range.getBoundingClientRect();
			if (!r.width || !r.height) continue;
			if (
				first &&
				(r.left < first.left - 2 ||
					r.top > first.bottom - 3 ||
					stops.length >= 36)
			)
				break outer;
			first ??= r;
			if (stops.length && r.right < stops[stops.length - 1] - 1) return; // 右向左的文字保留整体入场
			stops.push(r.right);
		}
	}
	if (!first) return;
	return {
		target,
		rect,
		stops: [first.left, ...stops].map((x) => x - b.left),
		y: first.top - b.top,
		height: first.height,
	};
}

// 先读取整批几何信息，再统一写入动画。每个动作的用时包括靠近、操作、松手。
function primary(el: Element, b: DOMRect, previous?: DOMRect): Action {
	if (el.matches(".badges,.projects")) {
		const items = [
			...el.querySelectorAll<HTMLElement>(
				":scope > small,:scope > span,:scope > a",
			),
		].filter((n) => n.offsetWidth);
		if (items.length)
			return {
				tool: "stamp",
				ms: 850 + Math.min(6, items.length) * 235,
				items: items.map((node) => {
					const r = node.getBoundingClientRect();
					return {
						node,
						x: r.left - b.left + r.width * 0.69,
						y: r.top - b.top + r.height * 0.56,
					};
				}),
			};
	}
	if (el.matches(".signature")) {
		const disc = el.querySelector<HTMLElement>("signature-disc");
		const petals = [
			...el.querySelectorAll<SVGPathElement>("signature-disc path"),
		];
		if (disc?.offsetWidth && petals.length) {
			// 保留露在卡片内的每一截曲线。笔尖和描边共用采样点、时间轴。
			const strokes: Stroke[] = [];
			for (const petal of petals) {
				const length = petal.getTotalLength();
				const matrix = petal.getScreenCTM();
				if (!matrix || !length) continue;
				const steps = Math.ceil(length / 3);
				const points: PenPoint[] = [];
				let travel = 0;
				for (let i = 0; i <= steps; i++) {
					const at = (length * i) / steps;
					const pt = petal.getPointAtLength(at).matrixTransform(matrix);
					const px = pt.x - b.left;
					const py = pt.y - b.top;
					if (px < 0 || px > b.width || py < 0 || py > b.height) continue;
					const prev = points.at(-1);
					// 笔尖沿裁切边缘移到下一截，不在画外空转。
					if (prev) travel += Math.hypot(px - prev.px, py - prev.py);
					points.push({ px, py, at, travel });
				}
				if (travel) strokes.push({ petal, length, points, travel });
			}
			if (strokes.length) return { tool: "pen", ms: 2650, strokes };
		}
	}
	if (el.matches(".hello,.campus,.ticker")) return { tool: "paint", ms: 1430 };
	if (
		el.matches(
			".portrait,.lake,.welcome,.feature,#post-cover,figure,.scene,.photo-pair,blog-diagram,.avatar,video,img,iframe",
		)
	)
		return { tool: "place", ms: 1310 };
	if (el.matches("article,.entry,.volume,li") && previous) {
		const dy = previous.top - b.top;
		if (
			dy < 0 &&
			dy >= -b.height - 100 &&
			Math.abs(previous.left - b.left) < 12 &&
			Math.abs(previous.width - b.width) < 24
		)
			return { tool: "duplicate", ms: 1080, dy };
	}
	const title = el.matches("h1,h2,h3,h4,p,li,.dateline,.collection-title")
		? el
		: el.querySelector(
				".about-prose h2,.about-prose p,.slogan,.caption b,h2,h3,blockquote p,.title b",
			);
	const line = lineOf(title, b);
	if (line)
		return {
			tool: "type",
			ms: Math.min(1740, 1010 + line.stops.length * 37),
			line,
		};
	return { tool: "frame", ms: b.height < 66 ? 920 : 1270 };
}

export function planAction(
	el: Element,
	b: DOMRect,
	previous?: DOMRect,
): Action {
	const action = primary(el, b, previous);
	const layers = layersFor(el, b, action);
	if (layers.length) {
		action.layers = layers;
		action.ms += Math.min(layers.length * 285, 1460);
	}
	return action;
}
