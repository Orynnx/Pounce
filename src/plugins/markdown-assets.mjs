import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { visit } from "unist-util-visit";

// Expressive Code 为整站生成同一份样式。开发时保留插件，方便随时添加折叠区间。
export function usesCodeFolding(root) {
    if (process.env.NODE_ENV !== "production") return true;
    return readdirSync(root, { recursive: true }).some(path =>
        /\.mdx?$/i.test(path) &&
        /(?:```|~~~)[^\n]*\bcollapse\b/i.test(readFileSync(join(root, path), "utf8"))
    );
}

// 在 KaTeX 和指令转换后检查元素，代码示例中的同名文字不会触发下载。
export function rehypeMarkdownAssets() {
    return (tree, file) => {
        const assets = {};
        visit(tree, "element", ({tagName, properties}) => {
            const classes = properties.className ?? properties.class;
            if (classes?.includes("katex")) assets.math = true;
            if (classes?.includes("admonition")) assets.notice = true;
            if (tagName === "spoiler") assets.spoiler = true;
            if (tagName === "pounce-github") assets.github = true;
        });
        file.data.astro.frontmatter.markdownAssets = assets;
    };
}
