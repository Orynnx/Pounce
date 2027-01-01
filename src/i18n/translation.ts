import { siteConfig } from "../config";
import I18nKey from "./i18nKey";
import { en } from "./languages/en";
import { es } from "./languages/es";
import { id } from "./languages/id";
import { ja } from "./languages/ja";
import { ko } from "./languages/ko";
import { th } from "./languages/th";
import { tr } from "./languages/tr";
import { vi } from "./languages/vi";
import { zh_CN } from "./languages/zh_CN";
import { zh_TW } from "./languages/zh_TW";

export type Translation = {
	[K in I18nKey]: string;
};

// Vite 在构建时写入常量。直接比较让打包器移除其他词典，不用等浏览器再请求翻译。
const lang = import.meta.env.POUNCE_LANG;
const messages: Translation =
	lang === "zh_cn" ? zh_CN :
	lang === "zh_tw" ? zh_TW :
	lang === "ja" || lang === "ja_jp" ? ja :
	lang === "ko" || lang === "ko_kr" ? ko :
	lang === "th" || lang === "th_th" ? th :
	lang === "vi" || lang === "vi_vn" ? vi :
	lang === "tr" || lang === "tr_tr" ? tr :
	lang === "es" ? es :
	lang === "id" ? id : en;

export function i18n(key: I18nKey): string {
	return messages[key] ?? en[key];
}

export function readingDuration(minutes: number): string {
	const unit = i18n(minutes === 1 ? I18nKey.minuteCount : I18nKey.minutesCount);
	const prefix = /^zh/i.test(siteConfig.lang) ? "约 " : "≈ ";
	return prefix + minutes + " " + unit;
}
