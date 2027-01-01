import path from "node:path";
import sharp from "sharp";
import { parseFragment } from "parse5";

// Astro 已经为导入的图片提供尺寸。这里只读 public 下的原文件，不转换图片或请求外链。
/** @param {string} src */
export async function publicImageSize(src) {
    if (!/^\/[^/]/.test(src)) return;
    const root = path.resolve("public");
    try {
        const file = path.resolve(root, "." + decodeURIComponent(src.split(/[?#]/)[0]));
        if (!file.startsWith(root + path.sep) || !/\.(?:avif|gif|jpe?g|png|svg|webp)$/i.test(file)) return;
        const { width, height, orientation, pageHeight } = await sharp(file).metadata();
        // 手机照片可能用 EXIF 描述旋转，动图只占一帧的高度。
        if (orientation && orientation >= 5) return { width: height, height: width };
        return { width, height: pageHeight ?? height };
    } catch {
        // 路径缺失或格式不受支持时，沿用原图标签。
        return;
    }
}

// 手写的 figure 等可能仍是原始 HTML。只在 img 的标签名后插入尺寸，
// 避免重新序列化整段 HTML，改变作者写的属性、实体、脚本或空格。
async function sizeRawImages(html) {
    const fragment = parseFragment(html, { sourceCodeLocationInfo: true });
    const edits = [];
    async function visit(node) {
        if (node.tagName === "img" && !node.attrs.some(a => ["width", "height", "srcset"].includes(a.name))) {
            const src = node.attrs.find(a => a.name === "src")?.value;
            const size = src && await publicImageSize(src);
            if (size) edits.push({ at: node.sourceCodeLocation.startOffset + 4, ...size });
        }
        if (node.childNodes) await Promise.all(node.childNodes.map(visit));
    }
    await visit(fragment);
    for (const { at, width, height } of edits.sort((a,b) => b.at - a.at)) {
        html = html.slice(0, at) + ` width="${width}" height="${height}"` + html.slice(at);
    }
    return html;
}

export function rehypeImageSize() {
    return async tree => {
        async function visit(node) {
            if (node.type === "raw" && /<img\b/i.test(node.value)) node.value = await sizeRawImages(node.value);
            if (node.tagName === "img") {
                const props = node.properties;
                if (props.src && props.width == null && props.height == null && !props.srcSet) {
                    Object.assign(props, await publicImageSize(props.src));
                }
            }
            if (node.children) await Promise.all(node.children.map(visit));
        }
        await visit(tree);
    };
}
