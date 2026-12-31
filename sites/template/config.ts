import sleep from "./assets/images/sleep.webp";
import type { ImageMetadata } from "astro";
import type {
	ExpressiveCodeConfig,
	LicenseConfig,
	NavBarConfig,
	ProfileConfig,
	SiteConfig,
} from "./types/config";
import { LinkPreset } from "./types/config";

// 404 插画可替换为自己的透明图片，设为 null 时只显示数字。
export const notFound: { art: ImageMetadata | null; message: string } = {
    art: sleep,
    message: "嘘，值班的睡着了。",
};

import day from "./assets/images/day.webp";
import night from "./assets/images/night.webp";

// 首页缺图时按版面补图，可切换为 all（全部）或 off（关闭）。
export const homeAutoCover: "balanced" | "all" | "off" = "balanced";

// 首页明暗主题封面。手机可单独构图。
export const homeCover: Record<"day" | "night" | "mobileDay" | "mobileNight", ImageMetadata> = { day, night, mobileDay: day, mobileNight: night };

// 首页优先展示的分类名。留空时按文章数选取。
export const homeCategories: string[] = ["摄影","技术","生活","随笔","音乐"];

export const siteConfig: SiteConfig = {
	title: "靠窗那桌",
	subtitle: "阿泊的个人博客 · 模板示例",
	lang: "zh_CN", // Language code, e.g. 'en', 'zh_CN', 'ja', etc.
	themeColor: {
		hue: 228, // Default hue for the theme color, from 0 to 360. e.g. red: 0, teal: 200, cyan: 250, pink: 345
		fixed: false, // Hide the theme color picker for visitors
	},
	banner: {
		enable: true,
		src: "assets/images/day.webp", // Relative to the /src directory. Relative to the /public directory if it starts with '/'
		position: "center", // Equivalent to object-position, only supports 'top', 'center', 'bottom'. 'center' by default
		credit: {
			enable: false, // Display the credit text of the banner image
			text: "", // Credit text to be displayed
			url: "", // (Optional) URL link to the original artwork or artist's page
		},
	},
	toc: {
		enable: true, // Display the table of contents on the right side of the post
		depth: 2, // Maximum heading depth to show in the table, from 1 to 3
	},
	favicon: [{src: "/cat.webp", sizes: "621x621"}],
};

export const navBarConfig: NavBarConfig = {
	links: [
		LinkPreset.Home,
		{ name: "文章", url: "/articles/" },
		LinkPreset.Archive,
		LinkPreset.About,
	],
};

export const profileConfig: ProfileConfig = {
	avatar: "/cat.webp", // Relative to the /src directory. Relative to the /public directory if it starts with '/'
	name: "阿泊",
	bio: "Flip the tape.",
	intro: "修点东西，偶尔也修坏。",
	links: [
		{ name: "来信", url: "mailto:abo@example.com", icon: "fa6-solid:envelope" },
		{ name: "订阅", url: "/rss.xml", icon: "fa6-solid:rss" },
		// 取消注释并换成自己的链接。按数组顺序显示，留空数组可隐藏整组。
		// { name: "X", url: "https://x.com/your_handle" },
		// { name: "哔哩哔哩", url: "https://space.bilibili.com/123456" },
		// { name: "邮箱", url: "mailto:hello@example.com" },
		// { name: "个人网站", url: "https://example.com", icon: "fa6-solid:globe" },
	],
};

export const licenseConfig: LicenseConfig = {
	enable: true,
	name: "CC BY-NC-SA 4.0",
	url: "https://creativecommons.org/licenses/by-nc-sa/4.0/",
};

export const expressiveCodeConfig: ExpressiveCodeConfig = {
	// Note: Some styles (such as background color) are being overridden, see the astro.config.mjs file.
	// Please select a dark theme, as this blog theme currently only supports dark background color
	theme: "github-dark",
};


// 桌面背景。scene 选 image 时，图片或 GIF 放入 public，image 填站内路径。
export const background = {
 enabled: true,
 style: "led" as "dots" | "led" | "ascii" | "halftone" | "flip",
 scene: "lake" as "lake" | "waves" | "texture" | "image",
 image: "",
 originalColors: true,
 intensity: 0.4, // 0–1，阅读页自动减弱
 fade: "soft" as "off" | "soft" | "strong",
 animate: true,
 glow: true,
};
