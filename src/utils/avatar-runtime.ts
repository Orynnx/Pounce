import {
	type Material,
	Mesh,
	type Object3D,
	OrthographicCamera,
	Scene,
	SkinnedMesh,
	Texture,
	WebGLRenderer,
} from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { animate } from "./avatar-animation";
import { centerY } from "./avatar-input";

// 网格之间可能共用同一材质或贴图。先收集引用，离开页面时每项只释放一次。
function dispose(model: Object3D) {
	const assets = new Set<{ dispose(): void }>();
	model.traverse((node) => {
		if (!(node instanceof Mesh)) return;
		assets.add(node.geometry);
		if (node instanceof SkinnedMesh && node.skeleton) assets.add(node.skeleton);
		const materials: Material[] = Array.isArray(node.material)
			? node.material
			: [node.material];
		for (const material of materials) {
			assets.add(material);
			if ("map" in material && material.map instanceof Texture)
				assets.add(material.map);
		}
	});
	for (const asset of assets) {
		asset.dispose();
		if (asset instanceof Texture) asset.image?.close?.();
	}
}

// 首访让 Swarm 先绘制页面。鼠标移入头像可提前开始，取消挂载也要结束等待。
function waitForSwarm(
	canvas: HTMLCanvasElement,
	stage: Element,
	signal: AbortSignal,
): Promise<void> {
	return new Promise((resolve) => {
		const wait = new AbortController();
		const options = { once: true, signal: wait.signal };
		function resume() {
			clearTimeout(timeout);
			wait.abort();
			resolve();
		}
		const timeout = setTimeout(resume, 5000);
		stage.addEventListener("swarm:rest", resume, options);
		canvas.parentElement?.addEventListener("pointerenter", resume, options);
		signal.addEventListener("abort", resume, options);
	});
}

export async function mountAvatar(
	canvas: HTMLCanvasElement,
	modelUrl: string,
	signal: AbortSignal,
	setReady: (ready: boolean) => void,
): Promise<void> {
	const response = await fetch(modelUrl, { signal });
	if (!response.ok) throw Error(`Avatar HTTP ${response.status}`);
	const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
	const { scene: model } = await loader.parseAsync(
		await response.arrayBuffer(),
		"",
	);

	// 解码不能随 fetch 一并中止。即使切页发生在解码期间，也要释放刚拿到的模型。
	const lifetime = new AbortController();
	let renderer: WebGLRenderer | undefined;
	// 先停掉动画和传感器，再释放模型和渲染器。否则下一帧还可能去画已经释放的模型。
	const stop = () => {
		lifetime.abort();
		dispose(model);
		renderer?.dispose();
	};
	try {
		signal.throwIfAborted();
		const stage = document.querySelector(".swarm-stage[data-busy]");
		if (stage && !canvas.parentElement?.matches(":hover")) {
			await waitForSwarm(canvas, stage, signal);
			signal.throwIfAborted();
		}
		renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
		const scene = new Scene();
		const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
		camera.position.set(0, centerY, 10);
		scene.add(model);
		animate(canvas, renderer, scene, camera, model, lifetime.signal, setReady);
		signal.addEventListener("abort", stop, { once: true });
	} catch (error) {
		stop();
		throw error;
	}
}
