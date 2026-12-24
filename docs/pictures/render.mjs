/** Writes the README's pictures from the plugin's own screens. usage: node docs/pictures/render.mjs <chromium> [out-dir] */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createServer } from "vite";

const [browserPath, outDir = join(import.meta.dirname, "../images")] = process.argv.slice(2);
if (browserPath === undefined) throw new Error("give the path of a Chromium or Chrome program");

const server = await createServer({
  root: join(import.meta.dirname, "../.."),
  configFile: false,
  logLevel: "warn",
  server: { host: "127.0.0.1", port: 0, hmr: false },
  resolve: {
    alias: [{ find: /^(?:react-native|@getpaseo\/plugin\/client(?:\/.*)?)$/, replacement: join(import.meta.dirname, "host.tsx") }],
  },
  // Named up front: finding a package late reloads the page under the picture.
  optimizeDeps: { include: ["react", "react-dom/client", "react/jsx-dev-runtime", "zod", "@getpaseo/plugin"] },
});
await server.listen();
const page = `http://127.0.0.1:${server.httpServer.address().port}/docs/pictures/index.html`;

const profile = mkdtempSync(join(tmpdir(), "promptkit-pictures-"));
const browser = spawn(
  browserPath,
  ["--headless", "--no-first-run", "--hide-scrollbars", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"],
  { stdio: ["ignore", "ignore", "pipe"] },
);

try {
  const endpoint = await new Promise((resolve, reject) => {
    let log = "";
    browser.on("exit", () => reject(new Error(`the browser stopped: ${log}`)));
    browser.stderr.on("data", (chunk) => {
      log += chunk;
      const found = /ws:\/\/\S+/.exec(log);
      if (found !== null) resolve(found[0]);
    });
  });
  const socket = new WebSocket(endpoint);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  const waiting = new Map();
  let last = 0;
  socket.onmessage = ({ data }) => {
    const { id, result, error } = JSON.parse(data);
    if (id === undefined) return;
    if (error === undefined) waiting.get(id).resolve(result);
    else waiting.get(id).reject(new Error(error.message));
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      last += 1;
      waiting.set(last, { resolve, reject });
      socket.send(JSON.stringify({ id: last, method, params, sessionId }));
    });
  const run = async (sessionId, expression) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (exceptionDetails !== undefined) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  /** A fresh page for every picture, so none inherits the state of another. */
  const open = async () => {
    const { targetId } = await send("Target.createTarget", { url: page });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    await send("Emulation.setDeviceMetricsOverride", { width: 900, height: 1200, deviceScaleFactor: 2, mobile: false }, sessionId);
    for (let tries = 0; tries < 100; tries += 1) {
      const names = await run(sessionId, "window.names");
      if (names !== undefined) return { sessionId, names };
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error("the page did not load");
  };

  const { names } = await open();
  for (const name of names) {
    const { sessionId } = await open();
    const clip = await run(sessionId, `window.show(${JSON.stringify(name)})`);
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { ...clip, scale: 1 } }, sessionId);
    const file = join(outDir, `${name}.png`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, Buffer.from(data, "base64"));
    console.log(`${name}.png ${Math.round(clip.width)} x ${Math.round(clip.height)}`);
  }
} finally {
  browser.removeAllListeners("exit");
  const gone = new Promise((resolve) => browser.once("exit", resolve));
  browser.kill();
  await gone;
  await server.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
