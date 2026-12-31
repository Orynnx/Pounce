import type { background } from "../config";

// 主线程和 Worker 使用同一份站点配置，图片的相对地址以当前文档为准。
export type ArtConfig = typeof background & { base: string };

export interface ArtViewport {
	W: number;
	H: number;
	contentWidth: number;
	scale: number;
	enabled: boolean;
	run: boolean;
	light: boolean;
	tone: string;
	read: boolean;
}

export interface ArtFrame extends ArtViewport {
	xm: number;
	ym: number;
	elapsed: number;
}

export interface ArtInit {
	canvas: OffscreenCanvas;
	config: ArtConfig;
}

export type ArtRenderer = (frame: ArtFrame) => void;
