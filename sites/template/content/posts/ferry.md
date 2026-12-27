---
title: "十二分钟的船，怎么只剩三秒"
published: 2026-06-21
category: "摄影"
tags: ["延时", "码头", "JavaScript"]
description: "把间隔从十秒改成两秒之前，我决定先算一下。"
sample: true
image: "/pier/still.webp"
featured: true
---

苦等四十分钟，拍了十二分钟。回家在剪辑软件里按了一次空格，伸手去拿杯子，船已经靠岸了。

我还怀疑过是不是导入的时候漏选了一堆照片。数了两遍，卡里确实只有 72 张。

## 三秒也够过江

拿小方块画了条船，照着这个速度跑一遍。下面是无声示意动画，按播放就开船。

<figure><video controls muted playsinline preload="metadata" width="960" height="480" poster="/pier/still.webp"><source src="/pier/crossing.mp4" type="video/mp4"></video><figcaption>72 帧，24 fps。留意白色小船。</figcaption></figure>

### 改个间隔试试

我想要十五秒。拖一下第一个滑块，看看要拍多密。底下还算了一下卡够不够用，我这台机器一张原片按 24 MB 估。

<figure><iframe src="/pier/calc.html" title="延时拍摄时长和容量计算器" width="100%" height="310" loading="lazy" style="width:100%;height:310px;border:0;border-radius:16px"></iframe></figure>

| 间隔 | 拍到的张数 | 播放时长 | 占用 |
| ---: | ---: | ---: | ---: |
| 10 秒 | 72 | 3 秒 | 1.73 GB |
| 5 秒 | 144 | 6 秒 | 3.46 GB |
| **2 秒** | **360** | **15 秒** | **8.64 GB** |
| 1 秒 | 720 | 30 秒 | 17.28 GB |

## 到底算不算最后一张

小周说我少算一张。他从第零秒按到第七百二十秒，头尾各按一下，当然会多一张。我这边约好到点就收，最后一次快门在第 718 秒。

按这个约定，$T$ 是总秒数，$d$ 是间隔，$f$ 是每秒播放的帧数。算出来的片长是

$$
t = \frac{\lceil T / d \rceil}{f}
$$

~~~js
function crossing(seconds, interval, fps = 24) {
  const frames = Math.ceil(seconds / interval)
  return { frames, duration: frames / fps }
}
console.log(crossing(720, 2))
~~~

<details><summary>拍摄时间除不尽怎么办？</summary>

拿 5 秒举例，每 2 秒一张。第 0、2、4 秒都能按到，一共三张。向下取整会把第 4 秒那张吃了。

</details>

## 写在相机包里的纸条

~~~mermaid
flowchart LR
 A[先拍十张] --> B{船还在画面里吗}
 B -->|在| C[锁好云台]
 B -->|不在| D[换广角]
 D --> A
 C --> E[开定时]
~~~

- [x] 关掉拍完自动回放
- [x] 给卡腾出 9 GB
- [ ] 带上快装板

最后一条我用红笔描了两遍。[上次那块板](/posts/plate/)现在还在朋友那台相机底下。

*模板示例 · 虚构内容*
