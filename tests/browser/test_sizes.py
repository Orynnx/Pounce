"""在两站各自构建后运行。图表有改动时可从输出更新对应站点 site.json 的 diagramSizes。"""
import hashlib
from playwright.sync_api import expect
from test_site import BrowserTest, main


class Sizes(BrowserTest):
    def test_feature(self):
        """换篇、换行和窄屏缩放都不应把下一行文章推走。"""
        p = self.page()
        p.goto(self.base + "/")
        button = p.locator('featured-controls [data-step="1"]')
        if not button.count():
            self.skipTest("没有多篇精选")
        for width in (1440, 1024, 769):
            p.set_viewport_size({"width": width, "height": 900})
            p.evaluate("document.fonts.ready")
            positions = []
            for _ in range(p.locator(".feature .slide").count()):
                button.click()
                expect(p.locator(".feature .slide:visible")).to_have_count(1)
                positions.append(p.evaluate("""() => [
                    document.querySelector('.feature').offsetHeight,
                    document.querySelector('.cards article')?.offsetHeight,
                    document.querySelector('.side-stack')?.offsetTop
                ]"""))
            self.assertTrue(all(pos == positions[0] for pos in positions), positions)

    def test_diagrams(self):
        """同一个浏览器中对比源码占位和最终 SVG，避免把浏览器字体差异算成布局变化。"""
        url = self.post_with("<blog-diagram")
        for width in (390, 1440):
            p = self.page(width)
            p.goto(self.base + url)
            for diagram in p.locator("blog-diagram").all():
                source = diagram.locator("pre").text_content()
                key = hashlib.sha256(source.encode()).hexdigest()
                height = diagram.evaluate("e => e.offsetHeight")
                diagram.evaluate("e => e.scrollIntoView()")
                svg = diagram.locator(".diagram-chart svg").first
                expect(svg).to_be_attached(timeout=15000)
                size = svg.evaluate("e => [e.viewBox.baseVal.width, e.viewBox.baseVal.height]")
                print(f'{url} "{key}": {size}')
                if diagram.get_attribute("data-measured") is not None:
                    self.assertAlmostEqual(height, diagram.evaluate("e => e.offsetHeight"), delta=1)
                toggle = diagram.locator("button.diagram-toggle")
                toggle.click()
                expect(toggle).to_have_attribute("aria-expanded", "true")
                self.assertEqual(diagram.locator("pre").text_content(), source)
                toggle.click()
                expect(toggle).to_have_attribute("aria-expanded", "false")
            p.close()


if __name__ == "__main__":
    main()
