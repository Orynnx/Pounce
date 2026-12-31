import {
	AUTO_MODE,
	DARK_MODE,
	DEFAULT_THEME,
	LIGHT_MODE,
} from "@constants/constants.ts";
import { expressiveCodeConfig } from "@/config";
import type { LIGHT_DARK_MODE } from "@/types/config";
import { readPreference, writePreference } from "./display-preferences";

export function getDefaultHue(): number {
	const fallback = "250";
	const configCarrier = document.getElementById("config-carrier");
	return Number.parseInt(configCarrier?.dataset.hue || fallback, 10);
}

export function getHue(): number {
	const stored = readPreference("hue");
	return stored ? Number.parseInt(stored, 10) : getDefaultHue();
}

export function previewHue(hue: number): void {
	const r = document.querySelector(":root") as HTMLElement;
	if (!r) {
		return;
	}
	r.style.setProperty("--hue", String(hue));
	r.toggleAttribute("data-tinted", hue !== 228);
}

export function setHue(hue: number): void {
	previewHue(hue);
	writePreference("hue", hue === getDefaultHue() ? null : String(hue));
}

export function applyThemeToDocument(theme: LIGHT_DARK_MODE): void {
	switch (theme) {
		case LIGHT_MODE:
			document.documentElement.classList.remove("dark");
			break;
		case DARK_MODE:
			document.documentElement.classList.add("dark");
			break;
		case AUTO_MODE:
			if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
				document.documentElement.classList.add("dark");
			} else {
				document.documentElement.classList.remove("dark");
			}
			break;
	}

	// Set the theme for Expressive Code
	document.documentElement.setAttribute(
		"data-theme",
		expressiveCodeConfig.theme,
	);
}

export function setTheme(theme: LIGHT_DARK_MODE): void {
	writePreference("theme", theme);
	applyThemeToDocument(theme);
	window.dispatchEvent(new Event("pounce:theme"));
}

function resolveTheme(stored: string | null | undefined): LIGHT_DARK_MODE {
	return (stored as LIGHT_DARK_MODE) || DEFAULT_THEME;
}

export function getStoredTheme(): LIGHT_DARK_MODE {
	return resolveTheme(readPreference("theme"));
}

export function initTheme(): void {
	const stored = readPreference("theme");
	// 禁读时只应用默认外观，避免把读不到的历史主题覆盖成默认值。
	if (stored === undefined) applyThemeToDocument(DEFAULT_THEME);
	else setTheme(resolveTheme(stored));
}

// 同一页面的手机按钮和桌面菜单共享偏好，只有自动模式响应系统变色。
export function watchTheme(update: (theme: LIGHT_DARK_MODE) => void): () => void {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    let mode = getStoredTheme();
    update(mode);
    window.addEventListener("pounce:theme", () => {
        mode = getStoredTheme();
        update(mode);
    }, options);
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
        if (mode === AUTO_MODE) applyThemeToDocument(mode);
    }, options);
    return () => controller.abort();
}
