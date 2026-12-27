"""Optional on-demand WebGL frames for Chrome software rendering in CI."""
import os

def chrome_args():
    # Rendering comparisons in CI default to SwiftShader. Opt into the host
    # adapter for matched native-speed tests and full image collections.
    if os.getenv('ZEN_NATIVE')=='1':
        return []
    return ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']

def configure(page):
    if not os.getenv("ZEN_STEP_RENDER"):
        return
    # Identify the recurring callback scheduled as the loading veil goes away.
    # Leave all other UI, Playwright and camera callbacks on the native clock.
    page.add_init_script("""(() => {
      const raf = window.requestAnimationFrame.bind(window);
      let render;
      window.requestAnimationFrame = cb => {
        if (!render && document.body?.classList.contains('is-ready') && !window.__LANG_ZEN__) render = cb;
        if (render === cb) return -1;
        return raf(cb);
      };
      window.renderOnce = () => {
        if (!render) throw Error('Missing animation callback');
        render(performance.now());
      };
    })()""")

def frame(page):
    if os.getenv("ZEN_STEP_RENDER"):
        page.evaluate("window.renderOnce()")
    else:
        page.evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))")

