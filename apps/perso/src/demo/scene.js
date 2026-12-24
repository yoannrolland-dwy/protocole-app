// Dessin des démonstrations 3D (13/11/2026, refait le 23/12/2026) : le mannequin, son matériel, la
// lumière, la caméra. Chargé à la première démonstration montrée (import dynamique depuis
// DemoLive.jsx et DemoViewer.jsx), pour que three.js ne pèse pas sur le démarrage de l'app.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, HemisphereLight, DirectionalLight, Mesh, SkinnedMesh, Skeleton,
  MeshStandardMaterial, MeshBasicMaterial, ShadowMaterial, PlaneGeometry, CanvasTexture, SRGBColorSpace,
  BufferGeometry, BufferAttribute, Vector3, Matrix4, MathUtils, PCFShadowMap,
} from "three";
import { createRig, applyPose, snapshot, RADIUS } from "./rig.js";
import { buildTimeline, poseAt } from "./timeline.js";
import { buildBody, createBones } from "./body.js";
import { buildEquipment } from "./equipment.js";
export { prepareBody } from "./bodyAsync.js";
import { COLORS } from "../design/tokens.js";

const SKIN = "#c9c9bf", SHORTS = "#5d5d56", HAIR = "#3a3a35", SECOND = "#8c9a4e";
const INK = new Color(COLORS.bg);

export const VIEWS = {
  face: { az: 0, el: 8 }, profilG: { az: 90, el: 8 }, profilD: { az: -90, el: 8 },
  dos: { az: 180, el: 8 }, dessus: { az: 90, el: 80 },
};

// ------------------------------------------------------------------ Peau
/** Matière du corps : peau, short découpé net, muscles secondaires puis principaux. */
function bodyMaterial(marks) {
  const m = new MeshStandardMaterial({ color: SKIN, roughness: 0.62, metalness: 0 });
  const u = {
    uShorts: { value: new Color(SHORTS) }, uHair: { value: new Color(HAIR) }, uSecond: { value: new Color(SECOND) }, uMain: { value: new Color(COLORS.accent) },
    uWaist: { value: marks.waist }, uHip: { value: marks.hip }, uLeg: { value: marks.leg },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 aPaint; attribute float aRelief; varying float vRelief; varying vec2 vPaint; varying vec3 vCast;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPaint = aPaint; vRelief = aRelief; vCast = position;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      varying vec2 vPaint; varying float vRelief; varying vec3 vCast;
      uniform vec3 uShorts, uHair, uSecond, uMain, uHip, uLeg; uniform float uWaist;`)
      .replace("#include <color_fragment>", `#include <color_fragment>
      vec3 q = vec3(abs(vCast.x), vCast.yz);
      float along = dot(q - uHip, uLeg);
      float cloth = step(q.y, uWaist) * step(along, 0.215) * step(q.x, 0.32);
      float hem = cloth * max(step(uWaist - 0.022, q.y), step(0.203, along));
      diffuseColor.rgb = mix(diffuseColor.rgb, uShorts * (1.0 - 0.3 * hem), cloth);
      diffuseColor.rgb = mix(diffuseColor.rgb, uHair, smoothstep(0.45, 0.55, vPaint.y));
      float second = smoothstep(0.2, 0.34, vPaint.x), main = smoothstep(0.62, 0.78, vPaint.x);
      diffuseColor.rgb = mix(mix(diffuseColor.rgb, uSecond, second), uMain, main);
      diffuseColor.rgb *= 1.0 + 0.5 * min(vRelief, 0.0) + 0.12 * max(vRelief, 0.0);`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += uMain * main * 0.1;");
  };
  return m;
}

function geometry(part, flip = false) {
  const g = new BufferGeometry(), pos = part.position.slice(), nor = part.normal.slice(), idx = part.index.slice();
  if (flip) {
    for (let i = 0; i < pos.length; i += 3) { pos[i] *= -1; nor[i] *= -1; }
    for (let i = 0; i < idx.length; i += 3) { const a = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = a; }
  }
  g.setAttribute("position", new BufferAttribute(pos, 3));
  g.setAttribute("normal", new BufferAttribute(nor, 3));
  g.setIndex(new BufferAttribute(idx, 1));
  return g;
}

/** Le mannequin prêt à dessiner. `paint(principaux, secondaires)` colore les muscles. */
function createMannequin(rig, scene) {
  const parts = buildBody(), mat = bodyMaterial(parts.marks), owned = [mat];
  const { bones, update } = createBones(rig);
  const skeleton = new Skeleton(bones, parts.inverses);
  const add = (m, parent = scene) => { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; parent.add(m); owned.push(m.geometry); return m; };
  const skins = [parts.body, parts.head].map((p) => {
    const g = geometry(p);
    g.setAttribute("skinIndex", new BufferAttribute(p.skinIndex, 4));
    g.setAttribute("skinWeight", new BufferAttribute(p.skinWeight, 4));
    g.setAttribute("aPaint", new BufferAttribute(new Float32Array(p.count * 2), 2));
    g.setAttribute("aRelief", new BufferAttribute(p.relief, 1));
    const m = add(new SkinnedMesh(g, mat));
    m.bind(skeleton, new Matrix4());
    return { m, p };
  });

  const skin = new MeshStandardMaterial({ color: SKIN, roughness: 0.62 });
  const shoeMat = new MeshStandardMaterial({ color: "#77776f", roughness: 0.7 });
  shoeMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vSole;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSole = position.y;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vSole;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = mix(vec3(0.42, 0.42, 0.38), diffuseColor.rgb, smoothstep(-0.0665, -0.0645, vSole));");
  };
  owned.push(skin, shoeMat);
  const hands = {}, feet = [];
  for (const S of ["L", "R"]) {
    hands[S] = Object.fromEntries(Object.entries(parts.hands).map(([k, h]) => { const m = add(new Mesh(geometry(h, S === "R"), skin), rig.j["wr" + S]); return [k, m]; }));
    // Chaussure : deux os, la cheville et l'avant du pied.
    const g = geometry(parts.shoe, S === "R"), n = parts.shoe.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const t = MathUtils.smoothstep(parts.shoe.position[i * 3 + 2], 0.07, 0.135);
      si[i * 4 + 1] = 1; sw[i * 4] = 1 - t; sw[i * 4 + 1] = t;
    }
    g.setAttribute("skinIndex", new BufferAttribute(si, 4));
    g.setAttribute("skinWeight", new BufferAttribute(sw, 4));
    const m = add(new SkinnedMesh(g, shoeMat));
    m.bind(new Skeleton([rig.j["an" + S], rig.j["ball" + S]], [new Matrix4(), new Matrix4().makeTranslation(0, 0.05, -0.105)]), new Matrix4());
    feet.push(m);
  }

  return {
    update() {
      update();
      for (const S of ["L", "R"]) for (const k in hands[S]) hands[S][k].visible = rig.hand[S] === k;
    },
    paint(main = [], second = []) {
      const both = (list) => list.flatMap((x) => (/[LR]$/.test(x) ? [x] : [x + "L", x + "R"]));
      const M = new Set(both(main)), N = new Set(both(second));
      for (const { m, p } of skins) {
        const level = p.names.map((x) => (M.has(x) ? 1 : N.has(x) ? 0.5 : 0)), hair = p.names.indexOf("cheveux");
        const a = m.geometry.attributes.aPaint;
        for (let i = 0; i < p.count; i++) {
          let heat = 0, tone = 0;
          for (let n = 0; n < 2; n++) { const id = p.mi[i * 2 + n]; if (id < 0) continue; heat += level[id] * p.mw[i * 2 + n]; if (id === hair) tone += p.mw[i * 2 + n]; }
          a.setXY(i, heat, tone);
        }
        a.needsUpdate = true;
      }
    },
    dispose() { for (const o of owned) o.dispose(); skeleton.dispose(); feet.forEach((f) => f.skeleton.dispose()); },
  };
}

// ------------------------------------------------------------------ Sol
/** Sol : une tache de lumière douce et un quadrillage de 50 cm qui s'efface, plus l'ombre portée. */
function createFloor(scene) {
  const c = document.createElement("canvas"), S = 1024, w = 7;
  c.width = c.height = S;
  const g = c.getContext("2d");
  g.fillStyle = COLORS.bg; g.fillRect(0, 0, S, S);
  g.strokeStyle = "#4a4a42"; g.lineWidth = 1.5;
  for (let m = 0; m <= w; m += 0.5) { const x = (m / w) * S; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, S); g.moveTo(0, x); g.lineTo(S, x); g.stroke(); }
  const light = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  light.addColorStop(0, "rgba(74,74,66,0.62)"); light.addColorStop(0.45, "rgba(40,40,36,0.45)"); light.addColorStop(1, "rgba(5,5,5,0)");
  g.fillStyle = light; g.fillRect(0, 0, S, S);
  const fade = g.createRadialGradient(S / 2, S / 2, S * 0.12, S / 2, S / 2, S * 0.5);
  fade.addColorStop(0, "rgba(5,5,5,0)"); fade.addColorStop(1, COLORS.bg);
  g.fillStyle = fade; g.fillRect(0, 0, S, S);
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace; map.anisotropy = 8;
  const geo = new PlaneGeometry(w, w).rotateX(-Math.PI / 2);
  const base = new Mesh(geo, new MeshBasicMaterial({ map })), shade = new Mesh(geo, new ShadowMaterial({ opacity: 0.55 }));
  base.position.y = -0.003; shade.position.y = -0.0015; shade.receiveShadow = true;
  scene.add(base, shade);
  return {
    move(x, z) { base.position.x = shade.position.x = x; base.position.z = shade.position.z = z; },
    dispose() { map.dispose(); geo.dispose(); base.material.dispose(); shade.material.dispose(); },
  };
}

// ------------------------------------------------------------------ Cadre
/** Points à garder à l'image : le corps à chaque position clé et à mi-trajet. */
function framePoints(rig, demo, tl) {
  const pts = [], lo = new Vector3(Infinity, 0, Infinity), hi = new Vector3(-Infinity, -Infinity, -Infinity);
  for (const s of tl.segs) for (const t of [s.t0, (s.t0 + s.t1) / 2]) {
    applyPose(rig, poseAt(tl, t).pose, { pin: demo.pin, rest: demo.rest });
    for (const [n, p] of Object.entries(snapshot(rig))) {
      const r = n === "head" ? 0.12 : Math.max(RADIUS[n], /^ha/.test(n) ? 0.09 : 0.05);
      pts.push([p[0], p[1], p[2], r]);
      lo.min(new Vector3(p[0] - r, 0, p[2] - r)); hi.max(new Vector3(p[0] + r, p[1] + r, p[2] + r));
    }
  }
  return { pts, center: lo.clone().add(hi).multiplyScalar(0.5), size: hi.clone().sub(lo) };
}

/** `clear` : fond transparent, sans sol (images fixes du corps, scripts/demo-images.mjs). `maxFps` : images
 *  par seconde au plus (animation dans la séance). `top` : bande gardée libre en haut, en pixels. */
export function createDemoScene(canvas, { onTick, clear = false, maxFps = 0, top = 0 } = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: clear });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  scene.background = clear ? null : INK;
  const camera = new PerspectiveCamera(28, 1, 0.1, 40);
  // Une lumière principale qui porte l'ombre, un appoint et un contre-jour qui suivent la caméra :
  // le relief reste lisible quand on tourne autour du mannequin.
  scene.add(new HemisphereLight("#ffffff", "#4a4a44", 1.05));
  const sun = new DirectionalLight("#ffffff", 2.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -1.6, right: 1.6, top: 1.7, bottom: -1.5, near: 0.5, far: 9 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.012; sun.shadow.radius = 3;
  const fill = new DirectionalLight("#ffffff", 0.75), rim = new DirectionalLight("#ffffff", 1.5);
  scene.add(sun, sun.target, fill, fill.target, rim, rim.target);
  const floor = createFloor(clear ? new Scene() : scene);

  const rig = createRig();
  scene.add(rig.root);
  const man = createMannequin(rig, scene);

  let demo = null, tl = null, t = 0, playing = true, speed = 1, raf = 0, last = 0, dirty = true, disposed = false, held = false;
  let gear = null, lastTick = 0, box = null, pose = {};
  const stats = { images: 0, dessinMs: 0, pireMs: 0, lentes: 0, dureeS: 0 }; // mesure (`stats()`), docs/demos-3d
  const cam = { az: 90, el: 8, zoom: 1, base: 4, target: new Vector3(0, 0.8, 0) };
  const dirOf = (az, el, out = new Vector3()) => { const a = MathUtils.degToRad(az), e = MathUtils.degToRad(el); return out.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)); };

  function placeCamera() {
    camera.position.copy(cam.target).addScaledVector(dirOf(cam.az, cam.el), cam.base * cam.zoom);
    camera.lookAt(cam.target);
    fill.position.copy(cam.target).addScaledVector(dirOf(cam.az - 40, 20), 5); fill.target.position.copy(cam.target);
    rim.position.copy(cam.target).addScaledVector(dirOf(cam.az + 150, 35), 5); rim.target.position.copy(cam.target);
    fadeGear();
    wake();
  }

  /** Efface un montant ou un disque qui masque le corps. */
  function fadeGear() {
    if (!gear || !box) return;
    const d = dirOf(cam.az, cam.el), rel = new Vector3();
    for (const f of gear.fades) {
      rel.copy(f.center).sub(box.center);
      const front = rel.dot(d);
      const side = rel.addScaledVector(d, -front).setY(0).length();
      const hide = MathUtils.smoothstep(front, 0.12, 0.3) * (1 - MathUtils.smoothstep(side - f.r, 0.16, 0.34));
      for (const m of f.mats) { m.transparent = hide > 0.01; m.opacity = 1 - 0.86 * hide; m.depthWrite = hide < 0.5; }
    }
  }

  /** Cadre serré : recule juste assez pour que tous les points tiennent, et centre l'image. */
  function fit() {
    if (!box) return;
    const f = dirOf(cam.az, cam.el).negate();
    const r = new Vector3().crossVectors(f, new Vector3(0, 1, 0)).normalize(), u = new Vector3().crossVectors(r, f);
    const tv = Math.tan(MathUtils.degToRad(camera.fov / 2)) * 0.94, th = tv * camera.aspect;
    const target = box.center.clone(), q = new Vector3();
    let dist = 3;
    for (let it = 0; it < 6; it++) {
      let need = 0, l = Infinity, h = -Infinity, b = Infinity, e = -Infinity;
      for (const p of box.pts) {
        q.set(p[0], p[1], p[2]).sub(target);
        const x = q.dot(r), y = q.dot(u), z = q.dot(f);
        need = Math.max(need, (Math.abs(x) + p[3]) / th - z, (Math.abs(y) + p[3]) / tv - z);
        const w = 1 / (dist + z);
        l = Math.min(l, (x - p[3]) * w); h = Math.max(h, (x + p[3]) * w); b = Math.min(b, (y - p[3]) * w); e = Math.max(e, (y + p[3]) * w);
      }
      dist = need;
      target.addScaledVector(r, ((l + h) / 2) * dist * 0.9).addScaledVector(u, ((b + e) / 2) * dist * 0.9);
    }
    cam.base = dist; cam.target.copy(target);
    placeCamera();
  }

  const MID = { mains: ["haL", "haR"], pieds: ["anL", "anR"], orteils: ["toeL", "toeR"] };
  function pointOf(name) {
    if (MID[name]) return rig.j[MID[name][0]].getWorldPosition(new Vector3()).add(rig.j[MID[name][1]].getWorldPosition(new Vector3())).multiplyScalar(0.5);
    return rig.j[name].getWorldPosition(new Vector3());
  }

  function applyAt(time) {
    const cur = poseAt(tl, time);
    pose = cur.pose;
    applyPose(rig, cur.pose, { pin: demo.pin, rest: demo.rest });
    man.update();
    gear?.update();
    fadeGear();
    return cur;
  }

  /** Demande une image. La boucle ne tourne que pendant la lecture : en pause, plus aucun calcul. */
  function wake() {
    dirty = true;
    if (!raf && !disposed && !held) { last = 0; raf = requestAnimationFrame(frame); }
  }

  function frame(now) {
    raf = 0;
    if (disposed || held || !demo) return;
    if (playing) raf = requestAnimationFrame(frame);
    if (maxFps && last && now - last < 1000 / maxFps - 4) { if (!raf) raf = requestAnimationFrame(frame); return; }
    const gap = last ? (now - last) / 1000 : 0;
    last = now;
    if (playing) { t = (t + Math.min(0.1, gap) * speed) % tl.total; dirty = true; }
    if (!dirty) return;
    dirty = false;
    const t0 = performance.now(), cur = applyAt(t);
    renderer.render(scene, camera);
    const ms = performance.now() - t0;
    stats.images++; stats.dessinMs += ms; stats.pireMs = Math.max(stats.pireMs, ms); stats.dureeS += gap;
    if (gap > 0.05) stats.lentes++; // plus de 50 ms depuis l'image d'avant : un à-coup visible
    if (onTick && (now - lastTick > 90 || !playing)) { lastTick = now; onTick({ t, total: tl.total, cue: cur.cue }); }
  }

  // Tourner au doigt, pincer pour zoomer, molette sur ordinateur.
  const pointers = new Map();
  let pinch = 0;
  const zoomBy = (k) => { cam.zoom = MathUtils.clamp(cam.zoom * k, 0.4, 1.9); placeCamera(); };
  const onDown = (e) => { pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture?.(e.pointerId); };
  const onMove = (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    if (pointers.size === 1) {
      cam.az -= (e.clientX - p.x) * 0.5;
      cam.el = MathUtils.clamp(cam.el + (e.clientY - p.y) * 0.4, -4, 88);
      placeCamera();
    }
    p.x = e.clientX; p.y = e.clientY;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) zoomBy(pinch / d);
      pinch = d;
    }
  };
  const onUp = (e) => { pointers.delete(e.pointerId); pinch = 0; };
  const onWheel = (e) => { e.preventDefault(); zoomBy(1 + e.deltaY * 0.001); };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });

  function resize() {
    const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300;
    renderer.setSize(w, h, false);
    const pad = Math.min(top, h * 0.2);
    camera.aspect = w / (h - pad);
    if (pad) camera.setViewOffset(w, h - pad, 0, -pad, w, h); else camera.updateProjectionMatrix();
    fit();
    wake();
  }
  const clearGear = () => { if (!gear) return; scene.remove(gear.group); gear.dispose(); gear = null; };

  const api = {
    /** `from` : position clé de départ. */
    setDemo(d, { keepView = false, from = 0 } = {}) {
      demo = d;
      tl = buildTimeline(d.frames, { cut: d.cut });
      t = tl.segs.find((x) => x.a === d.frames[from]?.pose)?.t0 ?? 0;
      man.paint(d.muscles?.main, d.muscles?.second);
      box = framePoints(rig, d, tl);
      applyPose(rig, d.frames[0].pose, { pin: d.pin, rest: d.rest });
      rig.root.updateMatrixWorld(true);
      clearGear();
      gear = buildEquipment(d.props || {}, { rig, pointOf, bounds: box, pose: () => pose });
      scene.add(gear.group);
      for (const p of gear.points) box.pts.push([p.x, p.y, p.z, 0.02]);
      floor.move(box.center.x, box.center.z);
      sun.position.set(box.center.x + 1.9, 4.6, box.center.z + 1.9); sun.target.position.set(box.center.x, 0.6, box.center.z);
      if (!keepView) { const v = typeof d.view === "object" ? d.view : VIEWS[d.view] || VIEWS.profilG; cam.az = v.az; cam.el = v.el; cam.zoom = 1; }
      fit();
      return tl.total;
    },
    /** Première démonstration, en petits morceaux pour ne pas bloquer l'écran : la scène, puis les programmes de
     *  la carte graphique (compilés à côté, `wait` ms au plus), puis le dessin. Rend faux si fermé entre-temps. */
    async start(d, { wait = 1500, ...opts } = {}) {
      const pause = (ms) => new Promise((r) => setTimeout(r, ms));
      held = true;
      await pause(0);
      if (disposed) return false;
      api.setDemo(d, opts);
      if (wait) {
        await pause(0);
        if (disposed) return false;
        renderer.compile(scene, camera);
        // Sans cette extension (WebView du S25), `isReady` répond toujours oui : on laisse alors un temps fixe.
        const blind = !renderer.extensions.has("KHR_parallel_shader_compile");
        const end = performance.now() + wait;
        do {
          await pause(blind ? 250 : 10);
          if (disposed) return false;
        } while (performance.now() < end && !renderer.info.programs.every((p) => p.isReady()));
      }
      held = false;
      api.draw();
      wake();
      return true;
    },
    setPlaying(on) { if (on === playing) return; playing = on; wake(); },
    /** Dessine tout de suite, sans attendre la prochaine image. */
    draw() { applyAt(t); renderer.render(scene, camera); },
    /** Images dessinées, temps de calcul moyen et pire (ms), à-coups, images par seconde. */
    stats: () => ({ images: stats.images, dessinMs: +(stats.dessinMs / Math.max(1, stats.images)).toFixed(2), pireMs: +stats.pireMs.toFixed(1), lentes: stats.lentes, parSeconde: +(stats.images / Math.max(0.001, stats.dureeS)).toFixed(1) }),
    setSpeed(x) { speed = x; },
    setView(name) { const v = VIEWS[name]; if (!v) return; cam.az = v.az; cam.el = v.el; cam.zoom = 1; fit(); },
    seek(time) { t = Math.max(0, Math.min(time, tl ? tl.total - 0.001 : 0)); wake(); },
    resize,
    /** Image fixe de la position clé `n` (WebP en base64), et place à l'image des points demandés, de
     *  0 à 1. Sert à scripts/demo-images.mjs. */
    still(n = 1, points = []) {
      playing = false;
      applyAt((tl.segs.find((x) => x.a === demo.frames[n]?.pose) ?? tl.segs[0]).t0 + 0.001);
      renderer.render(scene, camera);
      const at = Object.fromEntries(points.map((name) => {
        const v = pointOf(name).project(camera);
        return [name, [Math.round((v.x + 1) * 500) / 1000, Math.round((1 - v.y) * 500) / 1000]];
      }));
      return { data: canvas.toDataURL("image/webp", 0.8), at };
    },
    info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("wheel", onWheel);
      clearGear(); man.dispose(); floor.dispose(); sun.shadow.map?.dispose();
      renderer.dispose();
      renderer.forceContextLoss(); // rend la mémoire graphique tout de suite
    },
  };
  resize();
  return api;
}
