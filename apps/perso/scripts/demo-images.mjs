// Écrit les images fixes tirées du modèle 3D (piste B, 23/12/2026) :
// - `public/demo/<exercice>.webp`, une par démonstration (lib : src/demo/stills.js) ;
// - `public/demo/corps.webp` et `src/demo/corpsPoints.json` : le corps du bilan du matin, vu de dos,
//   et la place de chaque zone sur l'image.
// À relancer après un changement de démonstration ou de mannequin :
//   node apps/perso/scripts/demo-images.mjs
// Dessin fait par Google Chrome sans fenêtre, avec le vrai code de l'app servi par Vite.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const APP = fileURLToPath(new URL("..", import.meta.url));
const OUT = join(APP, "public/demo");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 5188, CDP = 9333;

const server = await createServer({ root: APP, configFile: join(APP, "vite.config.js"), server: { port: PORT, strictPort: true }, logLevel: "error" });
await server.listen();
const profile = mkdtempSync(join(tmpdir(), "demo-images-"));
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${CDP}`, `--user-data-dir=${profile}`, "--no-first-run", "--use-angle=metal", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  let page;
  for (let i = 0; i < 50 && !page; i++) {
    await sleep(200);
    page = await fetch(`http://localhost:${CDP}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === "page")).catch(() => null);
  }
  if (!page) throw new Error("Chrome ne répond pas");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m); waiting.delete(m.id); };
  const send = (method, params) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const run = async (expression) => {
    const m = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description ?? "erreur dans la page");
    return m.result.result.value;
  };
  // Une page vide du même serveur : l'app ne démarre pas, aucune donnée n'est lue.
  await send("Page.navigate", { url: `http://localhost:${PORT}/src/demo/muscles.js` });
  await sleep(1500);
  const names = await run(`(async () => {
    const [{ createDemoScene }, { DEMOS }, { stillName }] = await Promise.all([import("/src/demo/scene.js"), import("/src/demo/demos.js"), import("/src/demo/stills.js")]);
    window.shoot = (w, h, demo, n, opts, points) => {
      const c = document.createElement("canvas");
      c.style.cssText = "width:" + w + "px;height:" + h + "px;position:fixed;left:0;top:0";
      document.documentElement.append(c);
      const s = createDemoScene(c, opts);
      s.setDemo(demo); s.resize();
      const r = s.still(n, points);
      s.dispose(); c.remove();
      return r;
    };
    window.DEMOS = DEMOS;
    return Object.keys(DEMOS).map((k) => [k, stillName(k)]);
  })()`);
  mkdirSync(OUT, { recursive: true });
  const bytes = (data) => Buffer.from(data.split(",")[1], "base64");
  let total = 0;
  for (const [nom, file] of names) {
    const { data } = await run(`window.shoot(900, 780, DEMOS[${JSON.stringify(nom)}], 1, {}, [])`);
    if (!data.startsWith("data:image/webp")) throw new Error(`image refusée : ${nom}`);
    const b = bytes(data);
    if (b.length < 4000) throw new Error(`image vide : ${nom}`);
    writeFileSync(join(OUT, `${file}.webp`), b);
    total += b.length;
  }
  // Le corps du bilan : debout, de dos, bras écartés, aucun muscle coloré.
  const pose = { pos: [0, 0.935, 0], root: [0, 0, 0], footL: [0.13, 0.085, 0], footR: [-0.13, 0.085, 0], yawL: 8, yawR: 8, shL: [0, 24, 0], shR: [0, 24, 0], elL: 12, elR: 12 };
  const body = await run(`window.shoot(420, 780, ${JSON.stringify({ view: { az: 180, el: 3 }, muscles: { main: [], second: [] }, frames: [{ d: 1, hold: 1, pose }] })}, 0, { clear: true }, ["spine", "elR", "knL", "anR"])`);
  writeFileSync(join(OUT, "corps.webp"), bytes(body.data));
  const at = { dos: body.at.spine, coude: body.at.elR, genou: body.at.knL, achille: body.at.anR };
  writeFileSync(join(APP, "src/demo/corpsPoints.json"), `${JSON.stringify(at, null, 1)}\n`);
  console.log(`${names.length} images, ${Math.round(total / 1024)} Ko ; corps ${Math.round(bytes(body.data).length / 1024)} Ko`, at);
  ws.close();
} finally {
  const gone = new Promise((r) => { chrome.once("exit", r); });
  chrome.kill();
  await Promise.race([gone, sleep(3000)]);
  await server.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
