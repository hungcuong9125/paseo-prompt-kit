/** Films the README's promo video, as MP4 and GIF. Needs ffmpeg. usage: node docs/pictures/film.mjs <chromium> [out-dir] */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withBrowser } from "./browser.mjs";

const [browserPath, outDir = join(import.meta.dirname, "../images")] = process.argv.slice(2);
const NAME = "promptkit-rewrite-highlighted";

const frames = mkdtempSync(join(tmpdir(), "promptkit-film-"));
try {
  const fps = await withBrowser(browserPath, async (open) => {
    const page = await open({ hash: "#promo", ready: "film", width: 1920, height: 1080, scale: 1 });
    const film = await page.run("({ frames: film.frames, fps: film.fps })");
    for (let frame = 0; frame < film.frames; frame += 1) {
      await page.run(`film.draw(${frame})`);
      writeFileSync(join(frames, `${String(frame).padStart(4, "0")}.png`), await page.screenshot());
    }
    return film.fps;
  });
  mkdirSync(outDir, { recursive: true });
  const ffmpeg = (...args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: "inherit" });
  const input = ["-framerate", String(fps), "-i", join(frames, "%04d.png")];
  const palette = join(frames, "palette.png");
  // The palette is chosen by what moves (`diff`): counted over whole frames, the light gets too few greens and shows bands.
  const small = "scale=1280:720:flags=lanczos";
  ffmpeg(
    ...input,
    ...["-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p"],
    ...["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"],
    ...["-c:v", "libx264", "-preset", "slow", "-crf", "16", "-movflags", "+faststart", join(outDir, `${NAME}.mp4`)],
  );
  ffmpeg(...input, "-vf", `${small},palettegen=stats_mode=diff`, "-update", "1", palette);
  ffmpeg(...input, "-i", palette, "-lavfi", `${small}[x];[x][1:v]paletteuse=dither=none:diff_mode=rectangle`, "-loop", "0", join(outDir, `${NAME}.gif`));
} finally {
  rmSync(frames, { recursive: true, force: true });
}
