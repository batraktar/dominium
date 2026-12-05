(() => {
  // The splash used to wait for window "load" (every photo, map tile and
  // third-party script) plus 1.7 s, so on a slow phone the page stayed covered
  // for many seconds. It now fades out once the HTML is parsed.
  const FADE_MS = 300;

  function hidePreloader(immediate = false) {
    const preloader = document.getElementById("preloader");
    if (!preloader) return;
    if (immediate || document.body.dataset.noPreloader === "1") {
      preloader.remove();
      return;
    }
    preloader.style.transitionDuration = `${FADE_MS}ms`;
    preloader.classList.add("opacity-0", "pointer-events-none");
    window.setTimeout(() => preloader.remove(), FADE_MS);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => hidePreloader(), { once: true });
  } else {
    hidePreloader();
  }
})();
