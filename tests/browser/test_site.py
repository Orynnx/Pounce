"""在仓库根目录运行，需 Python 3.10+、Playwright 和 Chrome。

pnpm build           后运行 python -X utf8 tests/browser/test_site.py --dist dist
pnpm build:template  后运行 python -X utf8 tests/browser/test_site.py --dist dist-template

脚本仅访问本机产物，Chrome 静音运行。至少需要一篇已发布文章。
缺少独立公式或本地 MP3 时会跳过对应测试，完整验收时请确认没有跳过。
"""
import argparse
import json
import re
import runpy
import sys
import unittest
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import unquote, urlsplit

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[2]
Preview = runpy.run_path(str(ROOT / "scripts/media-preview.py"))["Preview"]


class LocalPreview(Preview):
    def log_message(self, *args):
        pass

    def copyfile(self, source, output):
        try:
            super().copyfile(source, output)
        except ConnectionError:
            pass  # Page closed during a preload.


class BrowserTest(unittest.TestCase):
    dist = ROOT / "dist"

    @classmethod
    def setUpClass(cls):
        index = json.loads((cls.dist / "search-index.json").read_text("utf-8"))
        cls.posts = [row for row in index if row["url"].startswith("/posts/")]
        if not cls.posts:
            raise ValueError("Build a site with published posts before running these tests.")

        class Server(ThreadingHTTPServer):
            request_queue_size = 128

        server = Server(("127.0.0.1", 0), partial(LocalPreview, directory=str(cls.dist)))
        cls.addClassCleanup(server.server_close)
        Thread(target=server.serve_forever, daemon=True).start()
        cls.addClassCleanup(server.shutdown)
        cls.base = f"http://127.0.0.1:{server.server_port}"
        pw = sync_playwright().start()
        cls.addClassCleanup(pw.stop)
        cls.browser = pw.chromium.launch(channel="chrome", args=["--mute-audio"])
        cls.addClassCleanup(cls.browser.close)

    def post_with(self, pattern):
        for row in self.posts:
            path = self.dist / unquote(row["url"]).strip("/") / "index.html"
            if re.search(pattern, path.read_text("utf-8")):
                return row["url"]
        self.skipTest(f"No sample post matching {pattern}")

    def page(self, width=1440, block_scripts=False):
        p = self.browser.new_page(
            viewport={"width": width, "height": 850},
            reduced_motion="no-preference" if block_scripts else "reduce",
            color_scheme="light", service_workers="block",
        )
        self.addCleanup(p.close)
        p.set_default_timeout(30000)

        def local_only(route):
            req = route.request
            if req.url.startswith(self.base + "/") and not (block_scripts and req.resource_type == "script"):
                route.continue_()
            else:
                route.abort()

        p.route("**/*", local_only)
        return p

    def go(self, p, path):
        p.wait_for_function("!!window.swup?.navigate")
        p.evaluate("""path => {
            window.visitEnded = false;
            document.addEventListener("swup:visit:end", () => visitEnded = true, {once:true});
            window.swup.navigate(path);
        }""", path)
        p.wait_for_function("path => visitEnded && location.pathname === new URL(path,location).pathname", arg=path)


class Site(BrowserTest):
    def test_keyboard(self):
        """Tab 跳过不可见控件，Enter 循环切换主题，Esc 把焦点还给按钮。"""
        p = self.page()
        p.goto(self.base)
        switch = p.locator("#scheme-switch")
        switch.focus()
        p.keyboard.press("Tab")
        self.assertFalse(p.evaluate("!!document.activeElement.closest('.float-panel-closed')"))
        for mode in ("light", "dark", "auto"):
            switch.press("Enter")
            self.assertEqual(p.evaluate("localStorage.theme"), mode)
        switch.hover()
        option = p.locator("#light-dark-panel .current-theme-btn")
        option.focus()
        expect(option).to_be_focused()
        p.keyboard.press("Escape")
        expect(switch).to_be_focused()
        expect(switch).to_have_attribute("aria-expanded", "false")

    def test_search_escape(self):
        """防抖结束时不能重新打开刚关掉的面板。"""
        p = self.page()
        p.goto(self.base)
        field = p.locator("#search-bar input")
        field.focus()
        # 输入和 Esc 放在同一轮事件里，保证关闭发生在防抖回调之前。
        field.evaluate("""(input,q) => {
            input.value = q;
            input.dispatchEvent(new Event("input", {bubbles:true}));
            input.dispatchEvent(new KeyboardEvent("keydown", {key:"Escape", bubbles:true, cancelable:true}));
        }""", self.posts[0]["title"])
        p.wait_for_timeout(250)
        self.assertEqual(p.locator("#search-switch").get_attribute("aria-expanded"), "false")

    def test_search_and_icons(self):
        """屏蔽外网时图标仍可见，桌面缩至平板后搜索词和可跳转的结果仍然一致。"""
        p = self.page()
        p.goto(self.base)
        title = self.posts[0]["title"]
        p.locator("#search-bar input").fill(title)
        hit = p.locator(".search-item").first
        expect(hit).to_be_visible()
        for region in ["#search-bar", "#scheme-switch", ".search-item", "#search-bar .clear-btn"]:
            expect(p.locator(region + " svg path").first).to_be_attached()
        p.set_viewport_size({"width": 960, "height": 850})
        field = p.locator("#search-panel input")
        expect(field).to_be_visible()
        self.assertEqual(field.input_value(), title)
        expect(hit).to_be_visible()
        target = hit.get_attribute("href")
        hit.click()
        p.wait_for_url(self.base + target)

    def test_search_after_result_escape(self):
        """从结果按 Esc 退回输入框，↑ 应先重新展示列表，Enter 才能访问选中项。"""
        p = self.page()
        p.goto(self.base)
        field = p.locator("#search-bar input")
        field.fill(self.posts[0]["title"])
        results = p.locator("#search-panel .search-item")
        results.first.press("Escape")
        expect(field).to_be_focused()
        trigger = p.locator("#search-switch")
        expect(trigger).to_have_attribute("aria-expanded", "false")
        p.keyboard.press("ArrowUp")
        expect(results.last).to_have_class(re.compile(r"\bis-active\b"))
        # 记录跳转前的状态，避免仅凭 Enter 能打开文章就误判成功。
        shown = trigger.get_attribute("aria-expanded") == "true" and not results.last.evaluate("el => !!el.closest('[inert]')")
        target = results.last.get_attribute("href")
        p.keyboard.press("Enter")
        p.wait_for_url(self.base + target)
        self.assertTrue(shown, "Enter 跳转前选中项仍在关闭的面板内")

    def test_search_changed_during_debounce(self):
        """改词后立刻从结果按 Esc，↑ 和 Enter 不能再访问上一轮的链接。"""
        p = self.page()
        p.goto(self.base)
        field = p.locator("#search-bar input")
        field.fill(self.posts[0]["title"])
        result = p.locator("#search-panel .search-item").first
        result.focus()
        # 在防抖回调前关闭面板，监听实际触发的链接，防止跳转掩盖错误。
        result.evaluate("""link => {
            window.staleClick = false;
            document.getElementById('search-panel').addEventListener('click', event => {
                event.preventDefault();
                window.staleClick = true;
            }, true);
            const input = document.querySelector('#search-bar input');
            input.value += ' altered';
            input.dispatchEvent(new Event('input', {bubbles:true}));
            link.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true, cancelable:true}));
        }""")
        expect(field).to_be_focused()
        p.keyboard.press("ArrowUp")
        p.keyboard.press("Enter")
        self.assertFalse(p.evaluate("staleClick"))
        expect(p.locator("#search-panel .is-active")).to_have_count(0)

    def test_storage_modes(self):
        """空存储、拒读和旧值只读时，主题和色相都能在当前页面生效。"""
        deny = "() => { throw new DOMException('test-storage-denied', 'SecurityError'); }"
        cases = {
            "empty": "",
            "blocked": f"Object.defineProperty(window, 'localStorage', {{get: {deny}}});",
            "read-denied": f"""
                localStorage.setItem('theme', 'light');
                localStorage.setItem('hue', '151');
                Storage.prototype.getItem = {deny};
            """,
            "read-only": f"""
                localStorage.setItem('theme', 'light');
                localStorage.setItem('hue', '151');
                Storage.prototype.setItem = Storage.prototype.removeItem = {deny};
            """,
        }
        for mode, setup in cases.items():
            with self.subTest(mode=mode):
                p = self.page()
                errors = []
                p.on("pageerror", lambda error: errors.append(str(error)))
                if setup:
                    p.add_init_script(setup)
                p.goto(self.base)
                default = p.locator("#config-carrier").get_attribute("data-hue")
                expect(p.locator("#colorSlider")).to_have_value("151" if mode == "read-only" else default)
                if mode == "read-denied":
                    # 读不出历史设置时，初始化不能用默认值覆盖它。
                    self.assertEqual(p.evaluate("[localStorage.theme, localStorage.hue]"), ["light", "151"])
                p.locator("#scheme-switch").hover()
                dark = p.locator("#light-dark-panel button").nth(1)
                dark.click()
                expect(p.locator("html")).to_have_class(re.compile(r"\bdark\b"))
                expect(dark).to_have_class(re.compile("current-theme-btn"))
                p.locator("#display-settings-switch").click()
                slider = p.locator("#colorSlider")
                before = int(slider.input_value())
                slider.press("ArrowRight" if before < 360 else "ArrowLeft")
                selected = slider.input_value()
                self.assertNotEqual(str(before), selected)
                expect(p.locator("html")).to_have_css("--hue", selected)
                self.go(p, "/archive/")
                expect(p.locator("html")).to_have_class(re.compile(r"\bdark\b"))
                expect(dark).to_have_class(re.compile("current-theme-btn"))
                expect(slider).to_have_value(selected)
                expect(p.locator("html")).to_have_css("--hue", selected)
                if p.locator("#display-setting").evaluate("el => el.inert"):
                    p.locator("#display-settings-switch").click()
                p.locator("#display-setting .reset").click()
                expect(slider).to_have_value(default)
                expect(p.locator("html")).to_have_css("--hue", default)
                if mode == "read-only":
                    self.assertEqual(p.evaluate("[localStorage.theme, localStorage.hue]"), ["light", "151"])
                if mode in ("empty", "read-denied"):
                    self.assertEqual(p.evaluate("[localStorage.theme, localStorage.hue]"), ["dark", None])
                self.assertFalse([e for e in errors if "test-storage-denied" in e])
                p.close()

    def test_theme(self):
        """手机手动选择深色后，系统变色、切换到桌面布局和刷新都应保留选择。"""
        p = self.page(390)
        p.goto(self.base)
        p.locator(".p-top [data-theme-switch]").click()
        p.wait_for_function("document.documentElement.classList.contains('dark')")
        p.set_viewport_size({"width": 1440, "height": 850})
        for mode in ("dark", "light"):
            with p.expect_console_message(predicate=lambda m: m.text == "theme-updated"):
                p.evaluate("""matchMedia('(prefers-color-scheme: dark)').addEventListener(
                    'change', () => requestAnimationFrame(() => console.log('theme-updated')), {once:true})""")
                p.emulate_media(color_scheme=mode)
        self.assertEqual(p.evaluate("[localStorage.theme, document.documentElement.classList.contains('dark')]"),
                         ["dark", True])
        expect(p.locator("#light-dark-panel button").nth(1)).to_have_class(re.compile("current-theme-btn"))
        p.reload()
        expect(p.locator("html")).to_have_class(re.compile(r"\bdark\b"))

    def test_phone_about_without_modules(self):
        """小屏不自动播放入场动画，正文也不能等待动画模块加载后才显示。"""
        p = self.page(390, block_scripts=True)
        p.goto(self.base + "/about/", wait_until="domcontentloaded")
        self.assertTrue(p.locator("#main-grid").is_visible())
        self.assertFalse(p.evaluate("document.documentElement.hasAttribute('data-swarm-boot')"))

    def test_idle_preload_and_retry(self):
        """普通网络下空闲时主动预载，失败后第一次点击就能重新加载并播放。"""
        post = self.post_with(r'<pounce-audio\b[^>]*data-src="/_tracks/[^"]+\.mp3"')
        p = self.page()
        # 仅模拟本站第一轮预载失败。未点击时应已请求媒体，但不能自动播放。
        p.add_init_script("""window.players = [];
            window.Audio = class extends Audio {
                constructor(...args) { super(...args); players.push(this); }
            };""")
        pattern = self.base + "/_tracks/*.mp3"
        p.route(pattern, lambda route: route.fulfill(status=404, body=""))
        p.goto(self.base + post)
        p.wait_for_function("players.some(a => a.preload === 'auto' && a.error)")
        src = p.evaluate("players.find(a => a.preload === 'auto' && a.error).src")
        self.assertTrue(p.evaluate("players.every(a => a.paused)"))
        p.unroute(pattern)
        path = urlsplit(src).path
        button = p.locator(f'pounce-audio[data-src="{path}"] button.play').first
        with p.expect_request(src, timeout=10000):
            button.click()
        p.wait_for_function("src => players.some(a => a.src === src && !a.paused && a.readyState >= 2)", arg=src)

    def test_formula_cleanup(self):
        """离开已初始化公式滚动条的文章后，旧页面应该可以被回收。"""
        post = self.post_with(r'class="katex-display"')
        p = self.page()
        p.goto(self.base)
        p.evaluate("window.oldPages = []")
        for _ in range(2):
            self.go(p, post)
            # 结束换页后再定位公式，避免滚动恢复或迟到的图片把公式挤出视口。
            p.wait_for_function("""() => {
                const formula = document.querySelector('.katex-display');
                if (formula.closest('.katex-display-container')) return true;
                formula.scrollIntoView({block:'center', behavior:'instant'});
                return false;
            }""", polling=150)
            p.evaluate("oldPages.push(new WeakRef(document.querySelector('main')))")
            self.go(p, "/")
        # 只用弱引用观察脱离的旧 main。换页动画和临时回调可能稍晚才释放引用。
        p.wait_for_timeout(1200)
        session = p.context.new_cdp_session(p)
        for _ in range(12):
            session.send("HeapProfiler.collectGarbage")
            remaining = p.evaluate("oldPages.map(ref => !!ref.deref())")
            if remaining == [False, False]:
                return
            p.wait_for_timeout(800)
        self.fail(f"换页后仍有旧 main 未回收，存活状态 {remaining}")


def main():
    cli = argparse.ArgumentParser(description=sys.modules["__main__"].__doc__,
                                  formatter_class=argparse.RawDescriptionHelpFormatter)
    cli.add_argument("--dist", type=Path, default=BrowserTest.dist)
    args, remaining = cli.parse_known_args()
    BrowserTest.dist = args.dist.resolve()
    expect.set_options(timeout=10000)
    unittest.main(argv=[sys.argv[0], *remaining], verbosity=2)


if __name__ == "__main__":
    main()
