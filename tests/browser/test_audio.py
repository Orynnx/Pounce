"""静音测试已构建站点的真实双曲目文章，参数与 test_site.py 一致。"""
from playwright.sync_api import expect

from test_site import BrowserTest, main


class Audio(BrowserTest):
    def test_shadow_styles(self):
        """播放器的按钮可以用网格居中，但不能让正文和关于页的按钮跟着换行。"""
        path = self.post_with(r'<pounce-audio\b')
        page = self.page()
        page.goto(self.base + path)
        button = page.locator("pounce-audio .play").first
        expect(button).to_have_css("display", "grid")
        # 在正文外放一个同名容器。若播放器样式混入全站，普通按钮和容器都会变样。
        outside = page.evaluate("""() => {
            const probe = document.createElement('div');
            probe.className = 'player';
            probe.innerHTML = '<button>测试</button>';
            document.body.append(probe);
            const result = [getComputedStyle(probe).getPropertyValue('--rail'),
                            getComputedStyle(probe.firstChild).display];
            probe.remove();
            return result;
        }""")
        self.assertEqual(outside[0], "")
        self.assertNotEqual(outside[1], "grid")

    def open_album(self):
        track = r'<pounce-audio\b[^>]*data-src="/_tracks/[^"]+\.mp3"'
        post = self.post_with(track + r"[\s\S]*?" + track)
        page = self.page()
        # 矮窗口让两个正文播放器都处于屏外，可直接操作真实浮窗。
        page.set_viewport_size({"width": 1280, "height": 256})
        page.add_init_script("""window.players = [];
            window.Audio = class extends Audio {
                constructor(...args) { super(...args); players.push(this); }
            };""")
        page.goto(self.base + post)
        page.wait_for_function("""() => {
            const hosts = [...document.querySelectorAll('pounce-audio[data-src^="/_tracks/"]')];
            window.album = hosts.slice(0, 2).map(host => ({
                button: host.shadowRoot?.querySelector('button.play'),
                title: host.dataset.title,
                audio: players.find(a => a.src === new URL(host.dataset.src, location.href).href)
            }));
            return album.length === 2 && album.every(t => t.button && t.audio?.readyState >= 3);
        }""")
        page.evaluate("album[0].button.click()")
        page.wait_for_function("album[0].audio.currentTime > 0 && !album[0].audio.paused")
        return page

    def assert_controls(self, page, index):
        page.wait_for_function("""i => album.every((t, j) => t.audio.paused === (i !== j))""", arg=index)
        dock = page.locator(".audio-dock.shown")
        title = page.evaluate("i => album[i].title", index)
        expect(dock).to_have_attribute("aria-label", "正在收听 " + title)
        toggle = dock.locator(".toggle")
        expect(toggle).to_have_attribute("aria-label", "暂停")
        toggle.click()
        page.wait_for_function("album.every(t => t.audio.paused)")
        expect(toggle).to_have_attribute("aria-label", "继续播放")
        toggle.click()
        page.wait_for_function("""i => album.every((t, j) => t.audio.paused === (i !== j))""", arg=index)

    def test_switch_during_fade(self):
        """A 还在淡出时切回 A，浮窗也要切回 A，且暂停和继续都作用于 A。"""
        page = self.open_album()
        # 在 B 的真实 play 回调之后立刻点回 A，避开跨进程点击耗时引起的竞态。
        returned_before_pause = page.evaluate("""() => new Promise(resolve => {
            const [a, b] = album;
            b.audio.addEventListener("play", () => {
                const stillPlaying = !a.audio.paused;
                a.button.click();
                resolve(stillPlaying);
            }, {once:true});
            b.button.click();
        })""")
        self.assertTrue(returned_before_pause, "未覆盖仍在淡出的分支")
        self.assert_controls(page, 0)

    def test_switch_after_pause(self):
        """正常切换时，让上一首完全淡出，浮窗应始终控制当前曲目。"""
        page = self.open_album()
        for index in (1, 0):
            page.evaluate("i => album[i].button.click()", index)
            self.assert_controls(page, index)


if __name__ == "__main__":
    main()
