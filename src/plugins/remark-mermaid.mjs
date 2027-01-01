import { createHash } from "node:crypto";

// 键来自源码，值是本地浏览器测得的 SVG viewBox 宽高。改图后旧尺寸自动失效。
// 没有测量记录时直接显示源码，保留原来的按需渲染流程。
export function remarkMermaid(sizes = {}) {
    return (tree) => {
        function walk(node) {
            if (node.type === "code" && node.lang === "mermaid") {
                const text = node.value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
                const key = createHash("sha256").update(node.value.replaceAll("\r\n", "\n")).digest("hex");
                const [width, height] = sizes[key] ?? [];
                const box = [width, height].every(n => Number.isFinite(n) && n > 0)
                    ? ` style="--diagram-width:${width}px;--diagram-ratio:${width}/${height}" data-measured`
                    : "";
                node.type = "html";
                node.value = `<blog-diagram${box}><pre>${text}</pre></blog-diagram>`;
            }
            node.children?.forEach(walk);
        }
        walk(tree);
    };
}

export function rehypeTables() {
    return tree => {
        function wrap(node, level = 1) {
            if (!node.children) return;
            // 页面标题已占一级。按 remark-sectionize 生成的章节嵌套朗读，
            // 保留原标签供排版、目录和锚点使用，避免旧文因跳级而改变外观。
            if (node.tagName === "section") {
                level = Math.min(6, level + 1);
                const heading = node.children.find(child => child.type === "element");
                if (/^h[1-6]$/.test(heading?.tagName) && heading.tagName !== "h" + level) {
                    heading.properties.ariaLevel = level;
                }
            }
            node.children = node.children.map(child => {
                if (child.tagName === "table") {
                    return {type:"element", tagName:"div", properties:{className:["table-scroll"]}, children:[child]};
                }
                wrap(child, level);
                return child;
            });
        }
        wrap(tree);
    };
}
