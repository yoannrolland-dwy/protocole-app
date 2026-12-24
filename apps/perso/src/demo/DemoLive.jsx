// Démonstration 3D animée dans la séance (24/12/2026) : démarre seule sur l'exercice affiché, par-dessus son
// image fixe, qui reste visible tant que le dessin n'est pas prêt, ou s'il échoue.
// Batterie : une seule scène pour toute la séance (l'exercice change, le mannequin reste), 30 images par
// seconde, et plus aucun calcul en pause (`paused`, écran éteint, appli en arrière-plan). `off` libère tout,
// quand le lecteur plein écran s'ouvre : jamais deux dessins 3D à la fois.
import { useEffect, useRef, useState } from "react";
import { DEMOS } from "./demos.js";
import { stillOf } from "./stills.js";

const FPS = 30, WAIT = 350; // WAIT en ms : rien ne se charge quand on fait défiler les exercices
const calm = () => window.matchMedia?.("(prefers-reduced-motion: reduce)");

function useMedia(get, event) {
  const [on, setOn] = useState(get);
  useEffect(() => event(() => setOn(get())), []); // eslint-disable-line react-hooks/exhaustive-deps
  return on;
}
const useHidden = () => useMedia(() => document.hidden, (f) => { document.addEventListener("visibilitychange", f); return () => document.removeEventListener("visibilitychange", f); });
const useCalm = () => useMedia(() => !!calm()?.matches, (f) => { const m = calm(); m?.addEventListener("change", f); return () => m?.removeEventListener("change", f); });

const layer = { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", pointerEvents: "none" };

export function DemoLive({ nom, paused = false, off = false, opacity = 1 }) {
  const box = useRef(null), live = useRef(null);
  const [shown, setShown] = useState(null); // exercice dessiné en ce moment
  const [broken, setBroken] = useState(false);
  const hidden = useHidden(), still = useCalm();
  const stop = off || still || broken;
  const run = !stop && !paused && !hidden;

  const free = () => {
    const l = live.current;
    live.current = null;
    if (l) { l.ro.disconnect(); l.scene.dispose(); l.canvas.remove(); }
    setShown(null);
  };
  // Une panne (Android reprend la mémoire graphique) ne vaut que jusqu'à l'exercice suivant ou au retour dans l'appli.
  useEffect(() => setBroken(false), [nom, hidden]);
  useEffect(() => { if (stop) free(); }, [stop]);
  // Mesure sur le téléphone (docs/demos-3d/README.md) : images par seconde, à-coups, ou null si rien ne vit.
  useEffect(() => { window.demo3dStats = () => live.current?.scene.stats() ?? null; return () => { delete window.demo3dStats; free(); }; }, []);

  useEffect(() => {
    if (!run) { live.current?.scene.setPlaying(false); return undefined; }
    if (live.current && shown === nom) { live.current.scene.setPlaying(true); return undefined; }
    live.current?.scene.setPlaying(false);
    let dead = false;
    const wait = setTimeout(() => {
      import("./scene.js").then(async ({ createDemoScene, prepareBody }) => {
        await prepareBody(); // hors du fil de l'écran
        if (dead || !box.current) return;
        const first = !live.current;
        if (first) {
          const canvas = document.createElement("canvas");
          Object.assign(canvas.style, { width: "100%", height: "100%", display: "block" });
          canvas.addEventListener("webglcontextlost", () => { if (live.current?.canvas === canvas) setBroken(true); });
          box.current.append(canvas);
          let scene;
          try { scene = createDemoScene(canvas, { maxFps: FPS, top: 40 }); } catch (e) { canvas.remove(); throw e; }
          const ro = new ResizeObserver(() => scene.resize());
          ro.observe(canvas);
          live.current = { canvas, scene, ro };
        }
        const { scene } = live.current;
        scene.setPlaying(true);
        // `from` : la position de l'image fixe, pas de saut.
        if (await scene.start(DEMOS[nom], { from: 1, wait: first ? undefined : 0 }) && !dead) setShown(nom);
      }).catch(() => { if (!dead) setBroken(true); });
    }, WAIT);
    return () => { dead = true; clearTimeout(wait); };
  }, [nom, run]); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = shown === nom && !stop;
  return (
    <span data-demo-live={ready ? (run ? "joue" : "pause") : "image"} style={{ ...layer, opacity }}>
      <img src={stillOf(nom)} alt="" draggable={false} style={{ ...layer, objectFit: "contain", objectPosition: "50% 100%", visibility: ready ? "hidden" : "visible" }} />
      <span ref={box} aria-hidden="true" style={{ ...layer, visibility: ready ? "visible" : "hidden" }} />
    </span>
  );
}
