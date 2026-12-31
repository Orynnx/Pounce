import { BANNER_HEIGHT } from "../constants/constants";

function syncBackToTop() {
    const button = document.getElementById("back-to-top-btn");
    if (button) button.inert = window.scrollY <= innerHeight * BANNER_HEIGHT / 100;
}
window.addEventListener("scroll", syncBackToTop, { passive: true });
window.addEventListener("resize", syncBackToTop);
window.addEventListener("pageshow", syncBackToTop);
document.addEventListener("swup:page:view", syncBackToTop);
document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element && event.target.closest("#back-to-top-btn"))) return;
    window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
});
syncBackToTop();
