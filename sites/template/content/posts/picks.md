---
title: "选完片，能不能别让我再选一遍"
published: 2025-12-02
category: "技术"
tags: ["Python", "相机"]
description: "朋友传回来一个压缩包，里面是 43 张小图。他说原图就照这个给。"
sample: true
---

相机开了 RAW + JPG，小图传给朋友挑。他挑得挺快。我对着文件夹来回按了几次 Ctrl，按到第十七张的时候松早了。全没了。

## 拿文件名对

把他发回来的 JPG 解压到 `picks`，原片都在 `raw`。两边保留了相机的编号，只有后缀不同。先打印清单看看。

~~~python
from pathlib import Path

picks = {p.stem.casefold() for p in Path("picks").iterdir()
         if p.suffix.lower() in {".jpg", ".jpeg"}}
found = [p for p in Path("raw").iterdir()
         if p.suffix.lower() == ".arw" and p.stem.casefold() in picks]
for photo in sorted(found):
    print(photo.name)
print("没找到", picks - {p.stem.casefold() for p in found})
~~~

找到 42 个。剩下那个叫 `微信图片_20251202`。

问他是哪张，他说是桥上那张。我说你发来的 43 张有 39 张在桥上。

## 最后怎么认出来的

他说右下角有半个他的手指。

这就好找了。

---

补一个限制。我这个文件夹只有一台相机一天的片子。两台机子都从 `DSC00001` 开始编号的话，先分文件夹跑。别问。

*模板示例 · 虚构内容*
