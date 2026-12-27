export const notes: { text: string; href?: string }[] = [
    { text: "把鼠标挪到窗外试试。船上开灯了。" },
    { text: "我给猫排了个夜班。去看看它在干嘛。", href: "/night-shift/" },
    { text: "一张 32G 的卡，够拍一趟船吗？", href: "/posts/ferry/" },
    { text: "更正一下，右耳那个沙沙声后来又响了。", href: "/posts/phones/" },
];
export const mood = { emoji: "🎧", text: "正在听 B 面" };
export const introduction = "阿泊，住在宁波。\n窗户朝东，桌子靠窗。";
export const categoryIcons: Record<string,string> = {
    摄影: "photo-camera-rounded", 技术: "terminal-rounded", 生活: "local-cafe-rounded",
    随笔: "edit-note-rounded", 音乐: "headphones-rounded",
};
export const showFooterQuotes = true;
export const siteBirthday: string = "2024-04-06T13:28:00+08:00";
export const portrait3d = { model: "", poster: "" };
export const shipitIntro = { enabled: false, chance: 0, delay: 300 };
