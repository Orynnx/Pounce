type DisplayKey = "theme" | "hue" | "site-art";

// Swup 切页保留当前文档。写入失败时要优先用本页选择，不能再读到旧值。
// null 表示已恢复默认色，删除失败也要保留这个选择。
const choices = new Map<DisplayKey, { value: string | null; saved: boolean }>();

// 浏览器允许写入但拒绝读取时，undefined 与“尚未设置”的 null 要区分。
export function readPreference(key: DisplayKey): string | null | undefined {
	const choice = choices.get(key);
	if (choice && !choice.saved) return choice.value;
	try {
		return window.localStorage.getItem(key);
	} catch {
		return choice?.value;
	}
}

export function writePreference(key: DisplayKey, value: string | null): void {
	try {
		if (value === null) window.localStorage.removeItem(key);
		else window.localStorage.setItem(key, value);
		choices.set(key, { value, saved: true });
	} catch {
		choices.set(key, { value, saved: false });
	}
}
