---
title: "进度到了 100%，按钮往左挪了一下"
published: 2025-01-15
category: "技术"
tags: ["CSS"]
description: "录屏看了四遍，才发现是百分号前面多了一位。"
sample: true
---

从 98 到 99 没事。到 100 的时候，左边的全屏按钮会躲一下。鼠标如果刚好停在边缘，提示框也跟着消失。

~~~css
.progress {
  display: inline-block;
  min-inline-size: 5ch;
  text-align: end;
  font-variant-numeric: tabular-nums;
}
~~~

只加最后一行还是会动，等宽数字管不了两位数变三位数。这里的 `5ch` 是我拿自己的字体试出来的，换字体记得再看一眼百分号。

用来试的四个数是 1%、11%、88%、100%。之前一直拿 50% 调样式，真有我的。

<figure style="display:grid;grid-template-columns:1fr 1fr;gap:1em"><img src="/pier/before.svg" alt="未预留宽度，进度变成三位数时按钮左移"/><img src="/pier/after.svg" alt="预留五个字符宽度，按钮保持对齐"/></figure>

*模板示例 · 虚构内容*
