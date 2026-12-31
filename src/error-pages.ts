import settings from "../site.json";
import illustrations from "./error-art.json";
import { icons } from "@iconify-json/material-symbols";
import sharp from "sharp";

// art 可填相对项目根目录的插画路径。留空时显示配套图标。
type Page = { message: string; icon: string; retry?: boolean };
export const pages: Record<string, Page> = {
    400: { message: "请求格式有误，请检查链接或提交的内容。", icon: "description-rounded" },
    401: { message: "请先登录，再访问这一页。", icon: "key-rounded" },
    403: { message: "这里暂时不能进去。", icon: "lock-outline" },
    410: { message: "这一页已经永久移除。", icon: "delete-outline-rounded" },
    418: { message: "我是茶壶，泡不了咖啡。", icon: "coffee-rounded" },
    429: { message: "请求有点多，歇一会儿再试吧。", icon: "hourglass-top-rounded", retry: true },
    500: { message: "服务器出了点问题。", icon: "error-rounded", retry: true },
    502: { message: "网关收到了异常响应，请稍后再试。", icon: "cloud-off-rounded", retry: true },
    503: { message: "暂时打烊，过会儿再来吧。", icon: "construction-rounded", retry: true },
    504: { message: "等了太久，服务器还没回应。", icon: "schedule-rounded", retry: true },

    offline: { message: "网络连接已断开，请检查网络。", icon: "wifi-off-rounded", retry: true },
};

const extra = (settings as { extraError?: { code: string; message: string } }).extraError;
if (extra && /^\d+$/.test(extra.code)) pages[extra.code] = { message: extra.message, icon: "error-rounded" };

export async function renderError(code: string): Promise<string> {
    const art = (illustrations as Record<string,string>)[code];
    const { message, icon, retry } = pages[code];
    const title = code === "offline" ? "离线" : code;
    const home = import.meta.env.BASE_URL.replace(/\/?$/, "/");
    const text = message.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
    const illustration = art
        ? `<img alt="" src="data:image/webp;base64,${(await sharp(art).resize({width:720,withoutEnlargement:true}).webp({quality:92}).toBuffer()).toString("base64")}">`
        : `<svg viewBox="0 0 24 24" aria-hidden="true">${icons.icons[icon].body}</svg>`;
    return `<!doctype html>
<html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><link rel="icon" href="data:,">
<title>${title} · ${text}</title>
<style>
:root{color-scheme:light dark;--h:228;--paper:light-dark(#f5f8fc,#15191f);--ink:light-dark(#1c304f,#edf4ff);--blue:light-dark(oklch(46% .11 var(--h)),oklch(81% .1 var(--h)))}
body{margin:0;display:grid;place-items:center;min-height:100svh;color:var(--ink);font-family:system-ui,sans-serif;background:radial-gradient(color-mix(in srgb,var(--blue) 10%,transparent) 1px,transparent 1px) center/15px 15px,var(--paper)}
main{text-align:center;padding:2rem 1rem}
strong{display:block;font:900 clamp(5rem, min(24vw,23svh),13rem)/.9 system-ui;letter-spacing:-.055em;padding-right:.055em;color:var(--blue)}
strong.long{font-size:min(21vw,21svh,12rem)}
strong a:first-of-type{margin:0;padding:0;color:inherit;background:none;text-decoration:none}
img,svg{display:block;margin:auto;position:relative}
img{width:auto;max-width:min(78vw,55svh,30rem);max-height:min(38svh,21rem);margin-top:max(-2rem,-3svh)}
strong.long + img{margin-top:1rem;border-radius:5% / 7%}
svg{width:3rem;padding:1rem;background:var(--blue);color:var(--paper);border:6px solid var(--paper);border-radius:32%;margin-top:1rem}
h1{font-size:clamp(1.2rem,2vw,1.75rem);margin:1.5rem auto;text-wrap:balance}
a{display:inline-block;margin:.3rem;padding:.8rem 1.35rem;border-radius:1rem;background:color-mix(in srgb,var(--blue) 12%,var(--paper));color:var(--blue);font-weight:700;text-decoration:none}
a:first-of-type{background:var(--blue);color:var(--paper)}
a:hover{filter:brightness(1.12)}
</style>
<script>try{const t=localStorage.theme;if(t==='dark'||t==='light')document.documentElement.style.colorScheme=t;if(localStorage.hue)document.documentElement.style.setProperty('--h',Number(localStorage.hue))}catch{}</script>
<main><strong class="${title.length > 3 ? "long" : ""}">${code === "418" && extra && pages[extra.code] ? `<a href="${home}errors/${extra.code}.html">${title}</a>` : title}</strong>${illustration}<h1>${text}</h1>
${retry ? '<a href="">重新尝试</a>' : ''}<a href="${home}">返回首页</a></main></html>`;
}
