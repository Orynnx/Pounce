import { createRenderer } from "./art-renderer.js";

/** @import { ArtRenderer, ArtInit, ArtFrame } from "../types/site-art" */
/** @type {ArtRenderer | undefined} */
let render;

/** @param {MessageEvent<ArtInit | ArtFrame>} event */
function receiveFrame({ data }) {
	if ("canvas" in data) {
		render = createRenderer(data.canvas, data.config);
		return;
	}
	if (!render) throw Error("Background renderer unavailable");
	render(data);
	self.postMessage(null);
}

self.onmessage = receiveFrame;
