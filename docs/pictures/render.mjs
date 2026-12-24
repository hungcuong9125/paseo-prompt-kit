/** Writes the README's pictures from the plugin's own screens. usage: node docs/pictures/render.mjs <chromium> [out-dir] */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { withBrowser } from "./browser.mjs";

const [browserPath, outDir = join(import.meta.dirname, "../images")] = process.argv.slice(2);

await withBrowser(browserPath, async (open) => {
  /** A fresh page for every picture, so none inherits the state of another. */
  const fresh = () => open({ ready: "names", width: 900, height: 1200, scale: 2 });
  for (const name of await (await fresh()).run("window.names")) {
    const page = await fresh();
    const clip = await page.run(`window.show(${JSON.stringify(name)})`);
    const file = join(outDir, `${name}.png`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, await page.screenshot({ captureBeyondViewport: true, clip: { ...clip, scale: 1 } }));
    console.log(`${name}.png ${Math.round(clip.width)} x ${Math.round(clip.height)}`);
  }
});
