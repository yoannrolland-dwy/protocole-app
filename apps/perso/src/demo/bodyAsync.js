// Prépare le mannequin sans bloquer l'écran (24/12/2026). Si le fil séparé échoue, rien n'est perdu :
// createDemoScene sculpte alors le corps lui-même, comme avant.
import { adoptBody, bodyReady } from "./body.js";

const MAX = 6000; // ms : au-delà, on n'attend plus
let pending = null;

/** Se résout quand le corps est prêt, ou quand il faudra le sculpter sur place. Ne rejette jamais. */
export function prepareBody() {
  if (bodyReady()) return Promise.resolve();
  pending ??= new Promise((done) => {
    let worker = null, timer = 0;
    const end = (parts) => {
      clearTimeout(timer); worker?.terminate();
      if (parts) adoptBody(parts);
      pending = null;
      done();
    };
    try {
      worker = new Worker(new URL("./body.worker.js", import.meta.url), { type: "module" });
      worker.onmessage = (e) => end(e.data);
      worker.onerror = worker.onmessageerror = () => end(null);
      timer = setTimeout(() => end(null), MAX);
    } catch { end(null); }
  });
  return pending;
}
