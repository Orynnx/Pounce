// 正文和浮窗的两种布局都要有这些控件。改模板时漏了其中一个，就在这里报出选择器，
// 免得直到读者按播放键才发现某个事件没能绑定。
export function playerElement<K extends keyof HTMLElementTagNameMap>(
	root: ParentNode,
	selector: K,
): HTMLElementTagNameMap[K];
export function playerElement<T extends Element = Element>(
	root: ParentNode,
	selector: string,
): T;
export function playerElement(root: ParentNode, selector: string): Element {
	const element = root.querySelector(selector);
	if (!element) throw new Error(`播放器模板缺少 ${selector}`);
	return element;
}
