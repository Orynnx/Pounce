import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { rehypeImageSize, publicImageSize } from "../src/plugins/image-size.mjs";

test("正文只给缺少尺寸的本地图补宽高，保留 HTML 里的代码示例和原属性", async t => {
    const dir = mkdtempSync("public/size-test-");
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    writeFileSync(dir + "/a b.svg", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 290"/>');
    const src = dir.slice("public".length) + "/a%20b.svg?v=1";
    const markup = `<figure><img src="${src}" alt="a &amp; b"><IMG src='${src}'/><img width=10 src='${src}'></figure>`;
    const code = `<script>const s = '<img src="${src}">'</script>`;
    const raw = { type: "raw", value: markup + code };
    const image = { tagName: "img", properties: { src } };
    const manual = { tagName: "img", properties: { src, height: 20 } };
    const tree = { children: [raw, image, manual] };
    await rehypeImageSize()(tree);
    await rehypeImageSize()(tree);
    assert.deepEqual(image.properties, { src, width: 320, height: 290 });
    assert.deepEqual(manual.properties, { src, height: 20 });
    assert.equal(raw.value, markup.replace(/<(img|IMG) src/g, '<$1 width="320" height="290" src') + code);
    for (const url of ["//example.org/a.svg", "https://example.org/x.png", "/no-file.png", "/%zz.png"]) {
        assert.equal(await publicImageSize(url), undefined);
    }
});
