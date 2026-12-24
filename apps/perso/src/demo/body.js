// Corps du mannequin 3D (23/12/2026) : muscles, tête, mains et chaussures, sculptés par sculpt.js et
// attachés au squelette de rig.js. Écrit pour PROTOCOLE : aucun modèle ni fichier venu d'ailleurs.
// Repère de chaque volume : celui de son articulation, corps debout, côté gauche en +X (le côté
// droit est son miroir). Mètres.
import { Vector3, Quaternion, Matrix4, Object3D } from "three";
import { capsule, spindle, sculpt } from "./sculpt.js";
import { createRig, applyPose, UPPER_ARM, WRIST, THIGH, SHIN } from "./rig.js";

// Position de moulage : bras et jambes écartés, pour que rien ne se colle à ce qu'il ne touche pas.
const BIND = { shL: [0, 66, 0], shR: [0, 66, 0], hipL: [0, 9, 0], hipR: [0, 9, 0] };
const F = [0, 0, 1], BACK = [0, 0, -1], OUT = [1, 0, 0];

// Volumes. c(apsule) : [articulation, a, b, rayon a, rayon b]. m(uscle) : [articulation, a, b, largeur,
// épaisseur, vers où il regarde, nom]. `g` : part de chaque membre qui l'entraîne (T tronc, A bras,
// L jambe). `k` : douceur du raccord. `to` : l'arrivée est dans le repère d'une autre articulation.
const CENTER = [
  { c: ["pelvis", [0, 0.0, 0.002], [0, -0.055, 0.004], 0.094, 0.078], sx: 1.5, k: 0.03 },
  { c: ["spine", [0, -0.06, 0.004], [0, 0.03, 0.002], 0.084, 0.082], sx: 1.3, k: 0.04 },
  { c: ["spine", [0, 0.03, 0.002], [0, 0.17, 0], 0.082, 0.098], sx: 1.42, k: 0.04 },
  { c: ["chest", [0, 0.0, 0], [0, 0.12, 0.002], 0.098, 0.106], sx: 1.56, k: 0.03 },
  { c: ["chest", [0, 0.12, -0.008], [0, 0.185, -0.014], 0.094, 0.07], sx: 1.75, k: 0.045 },
  { c: ["chest", [0, 0.18, -0.016], [0, 0.32, 0.004], 0.068, 0.061], k: 0.05 },
];
const SIDE = [
  // Tronc
  { m: ["chest", [0.026, 0.082, 0.088], [0.172, 0.134, 0.064], 0.072, 0.046, F, "pecs"], k: 0.014 },
  { m: ["chest", [0.028, 0.052, 0.088], [0.158, 0.094, 0.066], 0.043, 0.042, F, "pecs"], k: 0.022 },
  { m: ["chest", [0.024, 0.16, 0.07], [0.17, 0.192, 0.046], 0.044, 0.036, [0, 0.4, 1], "pecsHaut"], k: 0.02 },
  { m: ["chest", [0.125, 0.118, 0.066], [0.006, -0.07, 0.03], 0.04, 0.028, F, "pecs"], to: "sh", k: 0.024, g: { T: 0.6, A: 0.4 } },
  { c: ["chest", [0.022, 0.214, 0.046], [0.17, 0.234, 0.01], 0.011, 0.013], k: 0.03 },
  { m: ["spine", [0.031, 0.125, 0.078], [0.031, 0.188, 0.083], 0.032, 0.021, F, "abdos"], k: 0.013 },
  { m: ["spine", [0.031, 0.06, 0.075], [0.031, 0.121, 0.08], 0.032, 0.022, F, "abdos"], k: 0.013 },
  { m: ["spine", [0.03, -0.005, 0.073], [0.031, 0.056, 0.077], 0.032, 0.022, F, "abdos"], k: 0.013 },
  { m: ["spine", [0.024, -0.145, 0.066], [0.03, 0.0, 0.075], 0.033, 0.02, F, "abdos"], k: 0.016 },
  { m: ["spine", [0.099, -0.1, 0.022], [0.108, 0.14, 0.03], 0.052, 0.02, [1, 0, 0.45], "obliques"], k: 0.026 },
  { m: ["pelvis", [0.034, -0.02, -0.07], [0.032, 0.27, -0.074], 0.03, 0.024, BACK, "lombaires"], k: 0.016 },
  { m: ["spine", [0.076, 0.02, -0.045], [0.166, 0.3, -0.034], 0.072, 0.046, [0.65, 0, -1], "dorsaux"], k: 0.02 },
  { m: ["chest", [0.148, 0.07, -0.042], [-0.004, -0.085, -0.016], 0.046, 0.036, [0.5, 0, -1], "dorsaux"], to: "sh", k: 0.024, g: { T: 0.6, A: 0.4 } },
  { m: ["chest", [0.032, -0.01, -0.083], [0.056, 0.21, -0.08], 0.042, 0.029, BACK, "milieuDos"], k: 0.016 },
  { m: ["chest", [0.066, 0.08, -0.084], [0.166, 0.17, -0.056], 0.05, 0.026, [0.3, 0, -1], "coiffe"], k: 0.018 },
  { c: ["chest", [0.03, 0.302, -0.022], [0.165, 0.224, -0.014], 0.05, 0.042], k: 0.035, name: "trapezes" },
  { m: ["chest", [0.02, 0.12, -0.084], [0.125, 0.222, -0.05], 0.046, 0.026, [0.2, 0.3, -1], "trapezes"], k: 0.02 },
  { m: ["chest", [0.014, 0.205, 0.036], [0.054, 0.345, -0.012], 0.014, 0.015, F, null], k: 0.02 },
  // Bassin
  { m: ["pelvis", [0.062, 0.035, -0.055], [0.085, -0.125, -0.042], 0.078, 0.062, [0.25, 0, -1], "fessiers"], k: 0.016, g: { T: 0.55, L: 0.45 } },
  { m: ["pelvis", [0.11, 0.065, -0.012], [0.135, -0.055, -0.005], 0.055, 0.036, [1, 0, -0.35], "moyenFessier"], k: 0.018, g: { T: 0.7, L: 0.3 } },
  { m: ["pelvis", [0.085, 0.02, 0.06], [0, -0.09, 0.052], 0.034, 0.024, F, "flechisseurs"], to: "hip", k: 0.02, g: { T: 0.4, L: 0.6 } },
  // Bras
  { c: ["sh", [-0.008, 0.006, 0], [0.008, -0.075, 0], 0.056, 0.05], g: { A: 1 }, k: 0.025 },
  { m: ["sh", [-0.006, 0.044, 0.034], [0.028, -0.13, 0.026], 0.044, 0.04, [0.3, 0, 1], "deltAnt"], g: { A: 1 }, k: 0.009 },
  { m: ["sh", [0.022, 0.056, 0], [0.052, -0.148, 0], 0.046, 0.042, OUT, "deltLat"], g: { A: 1 }, k: 0.009 },
  { m: ["sh", [-0.006, 0.042, -0.034], [0.028, -0.13, -0.026], 0.044, 0.038, [0.3, 0, -1], "deltPost"], g: { A: 1 }, k: 0.009 },
  { c: ["sh", [0.004, -0.07, 0], [0, -0.28, 0], 0.042, 0.036], g: { A: 1 }, k: 0.02 },
  { m: ["sh", [0.008, -0.08, 0.028], [0.004, -0.266, 0.024], 0.043, 0.044, F, "biceps"], g: { A: 1 }, k: 0.01 },
  { m: ["sh", [0.034, -0.07, -0.026], [0.02, -0.24, -0.022], 0.038, 0.042, [0.35, 0, -1], "triceps"], g: { A: 1 }, k: 0.008 },
  { m: ["sh", [-0.004, -0.08, -0.03], [-0.004, -0.255, -0.02], 0.035, 0.041, [-0.35, 0, -1], "triceps"], g: { A: 1 }, k: 0.008 },
  { c: ["el", [0, 0.01, -0.016], [0, -0.024, -0.01], 0.036, 0.034], g: { A: 1 }, k: 0.02, bare: true },
  { c: ["el", [0, -0.03, 0], [0, -WRIST - 0.005, 0], 0.037, 0.0235], g: { A: 1 }, k: 0.02 },
  { m: ["el", [0.024, 0.036, 0.012], [0.008, -0.17, 0.012], 0.033, 0.036, [1, 0, 0.6], "avantBras"], g: { A: 1 }, k: 0.012 },
  { m: ["el", [-0.023, 0.005, 0.008], [-0.005, -0.175, 0.005], 0.033, 0.034, [-1, 0, 0.3], "avantBras"], g: { A: 1 }, k: 0.012 },
  { m: ["el", [0.008, -0.01, -0.022], [0.002, -0.19, -0.01], 0.031, 0.027, BACK, "avantBras"], g: { A: 1 }, k: 0.012 },
  // Jambe
  { c: ["hip", [0, 0, 0], [-0.002, -0.38, 0.004], 0.076, 0.05], g: { L: 1 }, k: 0.025 },
  { m: ["hip", [0.006, -0.03, 0.054], [0.002, -0.385, 0.044], 0.05, 0.054, F, "quadriceps"], g: { L: 1 }, k: 0.01 },
  { m: ["hip", [0.066, -0.045, 0.016], [0.044, -0.388, 0.028], 0.06, 0.054, [1, 0, 0.55], "quadriceps"], g: { L: 1 }, k: 0.01 },
  { m: ["hip", [-0.029, -0.19, 0.034], [-0.029, -0.415, 0.029], 0.041, 0.045, [-0.8, 0, 1], "quadriceps"], g: { L: 1 }, k: 0.01 },
  { m: ["hip", [0.03, -0.085, -0.045], [0.031, -0.405, -0.026], 0.038, 0.042, [0.35, 0, -1], "ischios"], g: { L: 1 }, k: 0.017 },
  { m: ["hip", [-0.018, -0.085, -0.049], [-0.025, -0.405, -0.026], 0.035, 0.042, [-0.35, 0, -1], "ischios"], g: { L: 1 }, k: 0.017 },
  { m: ["hip", [-0.045, -0.02, 0], [-0.03, -0.27, 0.002], 0.05, 0.028, [-1, 0, 0], "adducteurs"], g: { L: 1 }, k: 0.02 },
  { c: ["kn", [0, 0.02, 0.004], [0, -0.03, 0.002], 0.049, 0.045], g: { L: 1 }, k: 0.02, bare: true },
  { m: ["kn", [0, 0.03, 0.038], [0, -0.028, 0.04], 0.024, 0.017, F, null], g: { L: 1 }, k: 0.012, bare: true },
  { c: ["kn", [0, -0.03, 0.004], [0, -SHIN, 0], 0.041, 0.028], g: { L: 1 }, k: 0.02 },
  { m: ["kn", [-0.028, 0.002, -0.04], [-0.022, -0.225, -0.03], 0.044, 0.051, [-0.3, 0, -1], "mollets"], g: { L: 1 }, k: 0.017 },
  { m: ["kn", [0.034, 0.002, -0.038], [0.026, -0.205, -0.03], 0.043, 0.049, [0.3, 0, -1], "mollets"], g: { L: 1 }, k: 0.017 },
  { m: ["kn", [0, -0.12, -0.016], [0, -0.335, -0.02], 0.042, 0.028, BACK, "mollets"], g: { L: 1 }, k: 0.017 },
  { m: ["kn", [0.017, -0.04, 0.02], [0.007, -0.3, 0.015], 0.024, 0.024, [0.5, 0, 1], "tibial"], g: { L: 1 }, k: 0.012 },
  { c: ["kn", [0, -0.3, -0.024], [0, -SHIN - 0.01, -0.03], 0.012, 0.014], g: { L: 1 }, k: 0.02 },
];
const HEAD = [
  { c: ["neck", [0, -0.03, 0], [0, 0.07, 0.006], 0.065, 0.058], k: 0.03 },
  { m: ["head", [0, 0.092, -0.01], [0, -0.066, -0.002], 0.068, 0.082, F, null], k: 0.03 },
  { m: ["head", [0, 0.046, 0.02], [0, -0.098, 0.03], 0.054, 0.056, F, null], k: 0.04 },
  { c: ["head", [-0.016, -0.077, 0.055], [0.016, -0.077, 0.055], 0.019, 0.019], k: 0.04 },
  { m: ["head", [0.068, 0.006, -0.014], [0.064, -0.034, -0.006], 0.015, 0.007, [1, 0, -0.4], null], k: 0.01, both: true },
  { m: ["head", [0, 0.103, -0.02], [0, -0.04, -0.034], 0.0725, 0.0765, F, "cheveux"], k: 0.006 },
];
// Main gauche, repère du poignet : doigts vers −Y, pouce vers +Z, paume vers −X.
const finger = (z, pts, r = 0.0092) => pts.slice(1).map((p, i) => ({ c: ["", [pts[i][0], pts[i][1], z[i]], [p[0], p[1], z[i + 1]], r - i * 0.0005, r - (i + 1) * 0.0005], k: 0.004 }));
const PALM_VOL = (x) => [
  { c: ["", [0, 0.035, 0], [x * 0.4, -0.012, 0], 0.0215, 0.0225], k: 0.02 },
  { m: ["", [x, 0.0, 0], [x, -0.092, 0], 0.041, 0.0155, [-1, 0, 0], null], k: 0.014 },
  { m: ["", [x - 0.008, -0.012, 0.018], [x - 0.008, -0.058, 0.036], 0.016, 0.015, [-1, 0, 0], null], k: 0.012 },
];
const HANDS = {
  grip: [...PALM_VOL(0.024), ...[-0.031, -0.0105, 0.0105, 0.0315].flatMap((z) => finger([z, z, z, z], [[0.022, -0.084], [0.0, -0.0965], [-0.0245, -0.082], [-0.0245, -0.058]])),
    ...finger([0.033, 0.041, 0.031], [[0.014, -0.03], [-0.017, -0.04], [-0.036, -0.066]], 0.0115)],
  flat: [...PALM_VOL(0.002), ...[[-0.031, -0.045, 0.073], [-0.0105, -0.0145, 0.085], [0.0105, 0.0135, 0.09], [0.0315, 0.041, 0.081]].flatMap(([z, z2, l]) => finger([z, (z + z2) / 2, z2], [[0.002, -0.08], [0.0, -0.08 - l * 0.55], [-0.003, -0.08 - l]])),
    ...finger([0.03, 0.055, 0.07], [[-0.002, -0.028], [-0.004, -0.052], [-0.004, -0.085]], 0.0115)],
  relax: [...PALM_VOL(0.005), ...[[-0.031, 0.066], [-0.0105, 0.076], [0.0105, 0.08], [0.0315, 0.072]].flatMap(([z, l], i) => finger([z, z * 1.02, z * 1.0], [[0.004, -0.08], [-0.004 - 0.003 * (3 - i), -0.08 - l * 0.52], [-0.024 - 0.004 * (3 - i), -0.08 - l * 0.92]])),
    ...finger([0.03, 0.044, 0.048], [[-0.002, -0.028], [-0.012, -0.055], [-0.02, -0.085]], 0.0115)],
};
// Chaussure gauche, repère de la cheville, semelle à −8,5 cm.
const SHOE = [
  { c: ["", [0, 0.012, -0.012], [0, -0.03, -0.012], 0.04, 0.043], k: 0.02 },
  { m: ["", [0, -0.055, -0.092], [0, -0.05, 0.03], 0.04, 0.045, [0, 1, 0], null], k: 0.02 },
  { m: ["", [0, -0.035, -0.01], [0.004, -0.062, 0.14], 0.036, 0.034, [0, 1, 0], null], k: 0.02 },
  { m: ["", [0.004, -0.064, 0.02], [0.008, -0.064, 0.2], 0.047, 0.033, [0, 1, 0], null], k: 0.02 },
  { m: ["", [0.002, -0.08, -0.094], [0.008, -0.08, 0.2], 0.044, 0.02, [0, 1, 0], null], k: 0.01 },
];

const joint = (name, s) => (/^(sh|el|hip|kn|an)$/.test(name) ? name + (s > 0 ? "L" : "R") : name);

/** Volume du catalogue placé dans le monde du moulage (`rig` nul : repère local, mains et chaussures). */
function place(rig, vol, s) {
  const [origin, a, b] = vol.c || vol.m;
  const at = (n, p) => { const q = new Vector3(s * p[0], p[1], p[2]); return rig ? rig.j[joint(n, s)].localToWorld(q) : q; };
  const A = at(origin, a), B = at(vol.to || origin, b);
  let p;
  if (vol.c && vol.sx) { // tronc : capsule élargie d'épaule à épaule
    const base = capsule(new Vector3(A.x / vol.sx, A.y, A.z), new Vector3(B.x / vol.sx, B.y, B.z), vol.c[3], vol.c[4]);
    p = { ...base, br: base.br * vol.sx, d: (x, y, z) => { const e = base.d(x / vol.sx, y, z); return e; } };
  } else if (vol.c) p = capsule(A, B, vol.c[3], vol.c[4]);
  else {
    const n = new Vector3(s * vol.m[5][0], vol.m[5][1], vol.m[5][2]);
    if (rig) n.applyQuaternion(rig.j[joint(origin, s)].getWorldQuaternion(new Quaternion()));
    p = spindle(A, B, vol.m[3], vol.m[4], n);
  }
  p.k = vol.k;
  const name = vol.name || vol.m?.[6];
  p.muscle = name ? name + (name === "cheveux" ? "" : s > 0 ? "L" : "R") : null;
  p.bare = !!vol.bare;
  p.g = vol.g || { T: 1 };
  p.side = s;
  return p;
}

// ------------------------------------------------------------------ Attache de la peau au squelette
export const BONES = ["pelvis", "spine", "chest", "neck", "head", ...["L", "R"].flatMap((s) =>
  ["cl", "shH", "sh", "elH", "el", "tw1", "tw2", "hipH", "hip", "knH", "kn", "an"].map((b) => b + s))];
const BI = Object.fromEntries(BONES.map((b, i) => [b, i]));
const HALF = [["shH", "sh"], ["elH", "el"], ["hipH", "hip"], ["knH", "kn"]];
const CLAV = (s) => new Vector3(s * 0.02, 0.215, 0.02);

/** Os de dessin : les articulations du squelette, plus des os intermédiaires (demi-pli de l'épaule,
 *  du coude, de la hanche et du genou, clavicule, torsion de l'avant-bras) qui évitent que la peau
 *  se pince dans les grands angles. */
export function createBones(rig) {
  const extra = {}, bones = BONES.map((b) => {
    if (rig.j[b]) return rig.j[b];
    const o = new Object3D(); o.matrixAutoUpdate = false; extra[b] = o; return o;
  });
  const rest = {};
  const q0 = new Quaternion(), q1 = new Quaternion(), q2 = new Quaternion(), p = new Vector3(), one = new Vector3(1, 1, 1), I = new Quaternion();
  const rel = (jn) => { rig.j[jn].parent.getWorldQuaternion(q0); rig.j[jn].getWorldQuaternion(q1); return q0.clone().invert().multiply(q1); };
  const update = () => {
    rig.root.updateMatrixWorld(true);
    for (const [S, s] of [["L", 1], ["R", -1]]) {
      for (const [h, jn] of HALF) {
        const r = rel(jn + S), r0 = rest[jn + S] || (rest[jn + S] = r.clone());
        const delta = r.multiply(r0.clone().invert());
        if (delta.w < 0) delta.set(-delta.x, -delta.y, -delta.z, -delta.w);
        q2.copy(I).slerp(delta, 0.5).multiply(r0);
        extra[h + S].matrixWorld.compose(rig.j[jn + S].getWorldPosition(p), q0.clone().multiply(q2), one);
      }
      const chest = rig.j.chest, c = CLAV(s);
      const from = new Vector3(s * 0.185, 0.21, 0).sub(c).normalize(), to = rig.j["sh" + S].position.clone().sub(c).normalize();
      chest.getWorldQuaternion(q0);
      q0.multiply(q1.setFromUnitVectors(from, to));
      extra["cl" + S].matrixWorld.compose(chest.localToWorld(c), q0, one);
      const el = rig.j["el" + S];
      el.getWorldQuaternion(q0); el.getWorldPosition(p);
      const tw = (rig.twist[S] * Math.PI) / 180;
      for (const [b, k] of [["tw1", 0.5], ["tw2", 1]]) extra[b + S].matrixWorld.compose(p, q0.clone().multiply(q1.setFromAxisAngle(new Vector3(0, 1, 0), tw * k)), one);
    }
  };
  return { bones, update };
}

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function skinner(rig) {
  const P = (n) => rig.j[n].getWorldPosition(new Vector3());
  const y0 = P("pelvis").y, limb = {};
  for (const S of ["L", "R"]) {
    const sh = P("sh" + S), hip = P("hip" + S);
    limb[S] = { sh, sd: P("wr" + S).sub(sh).normalize(), hip, hd: P("an" + S).sub(hip).normalize() };
  }
  const w = new Float32Array(BONES.length), q = new Vector3();
  return (x, y, z, groups) => {
    w.fill(0);
    const add = (b, k) => { w[BI[b]] += k; };
    if (groups.T > 0) {
      const g = groups.T, h = y - y0, S = x >= 0 ? "L" : "R";
      const a = ss(0.02, 0.17, h), b = ss(0.2, 0.33, h), c = ss(0.51, 0.59, h), d = ss(0.62, 0.68, h);
      add("pelvis", g * (1 - a)); add("spine", g * a * (1 - b));
      const cl = 0.9 * ss(0.05, 0.16, Math.abs(x)) * ss(0.34, 0.47, h) * (1 - c);
      add("chest", g * b * (1 - c) * (1 - cl)); add("cl" + S, g * b * cl);
      add("neck", g * c * (1 - d)); add("head", g * d);
    }
    for (const S of ["L", "R"]) {
      const l = limb[S];
      if (groups["A" + S] > 0) {
        const g = groups["A" + S], t = q.set(x, y, z).sub(l.sh).dot(l.sd);
        const u = ss(-0.05, 0.11, t), e = ss(UPPER_ARM - 0.05, UPPER_ARM + 0.05, t), f = ss(UPPER_ARM + 0.03, UPPER_ARM + WRIST - 0.01, t);
        add("cl" + S, g * (1 - u) ** 2); add("shH" + S, g * 2 * u * (1 - u));
        const arm = g * u * u;
        add("sh" + S, arm * (1 - e) ** 2); add("elH" + S, arm * 2 * e * (1 - e));
        const fo = arm * e * e;
        add("el" + S, fo * (1 - f) ** 2); add("tw1" + S, fo * 2 * f * (1 - f)); add("tw2" + S, fo * f * f);
      }
      if (groups["L" + S] > 0) {
        const g = groups["L" + S], t = q.set(x, y, z).sub(l.hip).dot(l.hd);
        const u = ss(-0.07, 0.13, t), e = ss(THIGH - 0.06, THIGH + 0.06, t), a = ss(THIGH + SHIN - 0.04, THIGH + SHIN + 0.01, t);
        add("pelvis", g * (1 - u) ** 2); add("hipH" + S, g * 2 * u * (1 - u));
        const le = g * u * u;
        add("hip" + S, le * (1 - e) ** 2); add("knH" + S, le * 2 * e * (1 - e));
        add("kn" + S, le * e * e * (1 - a)); add("an" + S, le * e * e * a);
      }
    }
    return w;
  };
}

/** Garde les quatre os les plus forts d'un sommet. */
function top4(w, si, sw, o) {
  let sum = 0;
  for (let n = 0; n < 4; n++) {
    let best = 0, bi = 0;
    for (let i = 0; i < w.length; i++) if (w[i] > best) { best = w[i]; bi = i; }
    si[o + n] = bi; sw[o + n] = best; sum += best; w[bi] = 0;
  }
  for (let n = 0; n < 4; n++) sw[o + n] /= sum || 1;
}

/** Creux (< 0) et bosses (> 0) de la surface, de -1 à 1 : assombrit les sillons entre les muscles. */
function relief({ position: p, normal: n, index, count }) {
  let sum = new Float32Array(count), near = new Uint16Array(count);
  const add = (a, b) => {
    const dx = p[b * 3] - p[a * 3], dy = p[b * 3 + 1] - p[a * 3 + 1], dz = p[b * 3 + 2] - p[a * 3 + 2];
    sum[a] -= (dx * n[a * 3] + dy * n[a * 3 + 1] + dz * n[a * 3 + 2]) / (dx * dx + dy * dy + dz * dz + 1e-9); near[a]++;
  };
  const smooth = () => {
    const out = new Float32Array(count), k = new Uint16Array(count);
    for (let i = 0; i < index.length; i += 3) for (let e = 0; e < 3; e++) { const a = index[i + e], b = index[i + ((e + 1) % 3)]; out[a] += sum[b]; out[b] += sum[a]; k[a]++; k[b]++; }
    for (let i = 0; i < count; i++) out[i] = 0.5 * sum[i] + (0.5 * out[i]) / (k[i] || 1);
    sum = out;
  };
  for (let i = 0; i < index.length; i += 3) for (let e = 0; e < 3; e++) { add(index[i + e], index[i + ((e + 1) % 3)]); add(index[i + ((e + 1) % 3)], index[i + e]); }
  for (let i = 0; i < count; i++) sum[i] /= near[i] || 1;
  for (let n = 0; n < 4; n++) smooth();
  // Une surface de 6 cm de rayon est neutre ; un sillon de 2 cm de rayon est au plus sombre.
  return sum.map((c) => Math.max(-1, Math.min(1, (c - 7) / 26)));
}

/** Sculpte le corps ou la tête, et note pour chaque sommet ses os et ses deux muscles principaux. */
function skin(rig, prims, step) {
  const m = sculpt(prims, step), si = new Uint16Array(m.count * 4), sw = new Float32Array(m.count * 4);
  const names = [...new Set(prims.map((p) => p.muscle).filter(Boolean))];
  const mi = new Int8Array(m.count * 2).fill(-1), mw = new Float32Array(m.count * 2);
  const weigh = skinner(rig), part = new Float32Array(names.length);
  for (let i = 0; i < m.count; i++) {
    let min = 1, close = 1;
    m.near(i, (p, d) => { if (d < min) min = d; if (d < close && (p.muscle || p.bare)) close = d; });
    const groups = { T: 0, AL: 0, AR: 0, LL: 0, LR: 0 };
    // Couleur : chaque point de la peau revient au muscle le plus proche, s'il affleure (12 mm).
    const cover = 1 - ss(0.011, 0.02, close);
    let sum = 0, msum = 0;
    part.fill(0);
    m.near(i, (p, d) => {
      if (p.muscle || p.bare) {
        const f = Math.exp((close - d) / 0.0035);
        msum += f;
        if (p.muscle) part[names.indexOf(p.muscle)] += f;
      }
      const e = Math.exp((min - d) / 0.014);
      if (e < 0.004) return;
      const S = p.side > 0 ? "L" : "R";
      for (const [g, k] of Object.entries(p.g)) groups[g === "T" ? "T" : g + S] += e * k;
      sum += e;
    });
    for (const g in groups) groups[g] /= sum;
    top4(weigh(m.position[i * 3], m.position[i * 3 + 1], m.position[i * 3 + 2], groups), si, sw, i * 4);
    for (let n = 0; n < 2; n++) {
      let best = 0, bi = -1;
      for (let a = 0; a < part.length; a++) if (part[a] > best) { best = part[a]; bi = a; }
      if (bi >= 0) { mi[i * 2 + n] = bi; mw[i * 2 + n] = (best / msum) * cover; part[bi] = 0; }
    }
  }
  return { ...m, skinIndex: si, skinWeight: sw, names, mi, mw, relief: relief(m) };
}

let cache = null;
/** La partie longue : tout ce qui se sculpte. Que des nombres et des noms, pour passer d'un fil à l'autre. */
export function sculptParts() {
  const rig = createRig();
  applyPose(rig, BIND);
  const both = (list) => list.flatMap((x) => [place(rig, x, 1), place(rig, x, -1)]);
  const local = (list, step, clip) => sculpt(list.map((x) => place(null, x, 1)), step, clip);
  const plain = ({ near: _, ...m }) => m; // `near` : une fonction, utile à la sculpture seulement
  return {
    body: plain(skin(rig, [...CENTER.map((x) => place(rig, x, 1)), ...both(SIDE)], 0.011)),
    head: plain(skin(rig, HEAD.flatMap((x) => (x.both ? [place(rig, x, 1), place(rig, x, -1)] : [place(rig, x, 1)])), 0.0075)),
    hands: Object.fromEntries(Object.entries(HANDS).map(([k, l]) => [k, plain(local(l, 0.0045))])),
    shoe: plain(local(SHOE, 0.0075, -0.085)),
  };
}
/** Tampons des tableaux, à transférer sans copie. */
export const buffersOf = ({ body, head, hands, shoe }) =>
  [body, head, ...Object.values(hands), shoe].flatMap((m) => Object.values(m).filter(ArrayBuffer.isView).map((a) => a.buffer));

/** Complète le corps sculpté (squelette de repos, repères du short) et le garde en mémoire. */
export function adoptBody(parts) {
  if (cache) return cache;
  const rig = createRig();
  applyPose(rig, BIND);
  const { bones, update } = createBones(rig);
  update();
  const inverses = bones.map((b) => new Matrix4().copy(b.matrixWorld).invert());
  const P = (n) => rig.j[n].getWorldPosition(new Vector3());
  const marks = { waist: P("pelvis").y + 0.055, hip: P("hipL"), leg: P("anL").sub(P("hipL")).normalize(), neck: P("neck").y };
  cache = { ...parts, inverses, marks };
  return cache;
}
export const bodyReady = () => !!cache;
/** Toutes les pièces du mannequin, calculées une seule fois par ouverture de l'app. */
export const buildBody = () => cache || adoptBody(sculptParts());
