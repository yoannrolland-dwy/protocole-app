// Mannequin des démonstrations 3D (13/11/2026) : squelette et poses, sans aucun dessin.
// Écrit pour PROTOCOLE ; seul le calcul de three.js sert ici (Object3D, vecteurs), donc ce fichier
// tourne aussi sous Node : les tests vérifient les appuis au sol de chaque pose sans écran.
//
// Repère : Y vers le haut, le mannequin regarde vers +Z, son côté gauche est en +X. Mètres.
// Une pose est écrite en angles ANATOMIQUES, en degrés (voir `applyPose`) : c'est ce qui rend les
// exercices lisibles et faciles à corriger.
import { Object3D, Vector3, Quaternion, Euler, Matrix4, MathUtils } from "three";

const SH = 0.185; // demi-largeur d'épaules
const HP = 0.095; // demi-largeur de hanches
export const UPPER_ARM = 0.29, FOREARM = 0.30, THIGH = 0.43, SHIN = 0.42;
export const WRIST = 0.235, PALM = FOREARM - WRIST; // coude → poignet, poignet → creux de la main
const BALL_Z = 0.105, SOLE = 0.085; // appui de l'avant-pied et hauteur de la cheville, pied à plat

// [nom, parent, décalage depuis le parent en position debout, rayon du volume]
export const JOINTS = [
  ["pelvis", null, [0, 0, 0], 0.105],
  ["spine", "pelvis", [0, 0.11, 0], 0.1],
  ["chest", "spine", [0, 0.17, 0], 0.11],
  ["ribs", "chest", [0, 0.13, 0], 0.115],
  ["neck", "chest", [0, 0.27, 0], 0.05],
  ["head", "neck", [0, 0.1, 0], 0.1],
  ["shL", "chest", [SH, 0.21, 0], 0.055], ["elL", "shL", [0, -UPPER_ARM, 0], 0.042], ["wrL", "elL", [0, -WRIST, 0], 0.03], ["haL", "wrL", [0, -PALM, 0], 0.035],
  ["shR", "chest", [-SH, 0.21, 0], 0.055], ["elR", "shR", [0, -UPPER_ARM, 0], 0.042], ["wrR", "elR", [0, -WRIST, 0], 0.03], ["haR", "wrR", [0, -PALM, 0], 0.035],
  ["hipL", "pelvis", [HP, -0.04, 0], 0.075], ["knL", "hipL", [0, -THIGH, 0], 0.055], ["anL", "knL", [0, -SHIN, 0], 0.045],
  ["ballL", "anL", [0, -0.05, BALL_Z], 0.035], ["toeL", "ballL", [0, 0, 0.065], 0.035], ["heelL", "anL", [0, -0.05, -0.06], 0.035],
  ["hipR", "pelvis", [-HP, -0.04, 0], 0.075], ["knR", "hipR", [0, -THIGH, 0], 0.055], ["anR", "knR", [0, -SHIN, 0], 0.045],
  ["ballR", "anR", [0, -0.05, BALL_Z], 0.035], ["toeR", "ballR", [0, 0, 0.065], 0.035], ["heelR", "anR", [0, -0.05, -0.06], 0.035],
];
export const RADIUS = Object.fromEntries(JOINTS.map(([n, , , r]) => [n, r]));

// Points d'un membre, écartés du calcul d'appui quand ce membre est guidé par une cible.
const LIMB_POINTS = {
  handL: ["elL", "wrL", "haL"], handR: ["elR", "wrR", "haR"],
  footL: ["knL", "anL", "ballL", "toeL", "heelL"], footR: ["knR", "anR", "ballR", "toeR", "heelR"],
};

export function createRig() {
  const j = {};
  for (const [name, parent, off] of JOINTS) {
    const o = new Object3D();
    o.name = name;
    o.position.set(off[0], off[1], off[2]);
    if (parent) j[parent].add(o);
    j[name] = o;
  }
  const root = new Object3D();
  root.add(j.pelvis);
  return { root, j, hand: { L: "relax", R: "relax" }, twist: { L: 0, R: 0 } };
}

const rad = MathUtils.degToRad;
const SIDES = [["L", 1], ["R", -1]];
const DOWN = new Vector3(0, -1, 0);
const _v = new Vector3(), _a = new Vector3(), _b = new Vector3(), _q = new Quaternion(), _q2 = new Quaternion();

export const worldPos = (rig, name, out = new Vector3()) => rig.j[name].getWorldPosition(out);

const X = new Vector3(1, 0, 0), _m = new Matrix4();

/** Donne à l'articulation une orientation du monde (son parent est déjà à jour). */
function setWorldQuat(joint, q) {
  joint.parent.getWorldQuaternion(_q).invert();
  joint.quaternion.copy(_q).multiply(q);
}
const basis = (x, y, z) => new Quaternion().setFromRotationMatrix(_m.makeBasis(x, y, z));

/** Membre à deux segments vers une cible : la première articulation vise le coude (ou le genou),
 *  la seconde vise la cible. `pole` : direction vers laquelle le coude ou le genou plie. `lb` :
 *  longueur du second segment. Le pli se fait toujours autour de l'axe X de l'articulation, comme
 *  une vraie charnière : c'est ce qui garde la peau et les muscles du bon côté du membre. */
function solveTwoBone(rig, a, b, target, pole, lb, arm) {
  const A = rig.j[a], B = rig.j[b];
  const la = Math.abs(B.position.y);
  rig.root.updateMatrixWorld(true);
  const S = A.getWorldPosition(new Vector3());
  const dir = _v.copy(target).sub(S);
  const full = dir.length();
  const d = MathUtils.clamp(full, Math.abs(la - lb) + 1e-4, la + lb - 1e-4);
  dir.normalize();
  const cosA = MathUtils.clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);
  const perp = _a.copy(pole).addScaledVector(dir, -pole.dot(dir));
  if (perp.lengthSq() < 1e-8) perp.set(0, 0, 1).addScaledVector(dir, -dir.z);
  perp.normalize();
  const seg = _b.copy(dir).multiplyScalar(cosA).addScaledVector(perp, sinA); // sens du premier segment
  const front = perp.clone().multiplyScalar(cosA).addScaledVector(dir, -sinA); // côté où pointe le pli
  if (arm) front.negate();
  const up = seg.clone().negate();
  setWorldQuat(A, basis(new Vector3().crossVectors(up, front), up, front));
  const bend = Math.PI - Math.acos(MathUtils.clamp((la * la + lb * lb - d * d) / (2 * la * lb), -1, 1));
  B.quaternion.setFromAxisAngle(X, arm ? -bend : bend);
  rig.root.updateMatrixWorld(true);
  return full - (la + lb); // > 0 : cible hors de portée, de cette distance
}

/** Distance épaule-main pour un coude plié de `deg` degrés. */
export const armReach = (deg) => Math.sqrt(UPPER_ARM ** 2 + FOREARM ** 2 + 2 * UPPER_ARM * FOREARM * Math.cos(rad(deg)));

/** Bras vers sa cible, main comprise. Main serrée : le creux de la main est sur la poignée, et la
 *  main se met en travers de la poignée dans la limite d'un poignet. Main à plat : la cible est le
 *  poignet, les doigts suivent `palm`. */
function solveArm(rig, side, target, pole, grip, palm, palmN, bend) {
  const el = rig.j["el" + side];
  let reach;
  if (palm) {
    reach = solveTwoBone(rig, "sh" + side, "el" + side, target, pole, WRIST, true);
    orientHand(rig, side, palm, null, palmN);
    return reach;
  }
  reach = solveTwoBone(rig, "sh" + side, "el" + side, target, pole, FOREARM, true);
  for (let it = 0; it < (bend != null ? 1 : 3); it++) { // coude imposé : seule la main se met en travers
    const fore = DOWN.clone().applyQuaternion(el.getWorldQuaternion(new Quaternion()));
    let h = fore;
    if (grip) {
      const across = fore.clone().addScaledVector(grip, -fore.dot(grip));
      if (across.lengthSq() > 1e-6) {
        across.normalize();
        const off = fore.angleTo(across), max = rad(28);
        h = off > max ? fore.clone().lerp(across, max / off).normalize() : across;
      }
      if (bend != null) { orientHand(rig, side, h, grip); break; }
      const wrist = target.clone().addScaledVector(h, -PALM);
      solveTwoBone(rig, "sh" + side, "el" + side, wrist, pole, WRIST, true);
    }
    orientHand(rig, side, h, grip);
    if (!grip) break;
  }
  return reach;
}

/** Oriente la main : `fingers` du poignet vers les doigts, puis le pouce (`thumb`) ou la paume. */
function orientHand(rig, side, fingers, thumb, palmN) {
  const s = side === "L" ? 1 : -1, wr = rig.j["wr" + side];
  if (!thumb && !palmN) { wr.quaternion.identity(); rig.root.updateMatrixWorld(true); return; }
  const y = fingers.clone().negate().normalize();
  let z;
  if (thumb) z = thumb.clone().addScaledVector(y, -thumb.dot(y));
  else { const x = palmN.clone().multiplyScalar(-s); x.addScaledVector(y, -x.dot(y)).normalize(); z = new Vector3().crossVectors(x, y); }
  if (z.lengthSq() < 1e-6) z.set(0, 0, 1);
  z.normalize();
  setWorldQuat(wr, basis(new Vector3().crossVectors(y, z), y, z));
  rig.root.updateMatrixWorld(true);
}

/** Torsion de l'avant-bras (degrés) : 0 = pouce du côté du biceps, vers l'avant bras pendant. */
function foreTwist(rig, side) {
  const q = rig.j["wr" + side].quaternion;
  let t = 2 * Math.atan2(q.y, q.w);
  if (t > Math.PI) t -= 2 * Math.PI; else if (t < -Math.PI) t += 2 * Math.PI;
  return MathUtils.radToDeg(t);
}

/** Pied à plat : la semelle parallèle au sol, la pointe dans la direction `yaw` (degrés, 0 = +Z).
 *  `pitch` (degrés, autour de l'axe gauche-droite) incline la semelle, par exemple sur le plateau
 *  d'une presse. `loose` (0 à 1) : le pied suit le tibia au lieu du sol (couché sur le côté). */
function flatFoot(rig, ankle, yaw = 0, pitch = 0, loose = 0, ankleX = 0) {
  const A = rig.j[ankle], own = new Quaternion().setFromAxisAngle(X, ankleX);
  A.parent.getWorldQuaternion(_q).invert();
  _q2.setFromEuler(new Euler(rad(pitch), rad(yaw), 0, "YXZ"));
  A.quaternion.copy(_q).multiply(_q2);
  if (loose) A.quaternion.slerp(own, loose);
}

const set = (o, x, y, z, order) => o.rotation.set(rad(x), rad(y), rad(z), order);
const v3 = (p) => new Vector3(p[0], p[1], p[2]);

/** L'omoplate accompagne le bras : au-dessus de l'épaule, elle monte et se rapproche du cou. `arm` :
 *  direction du bras (monde). `manual: [haut, avant]` en mètres s'y ajoute (épaules serrées ou qui
 *  s'avancent). C'est ce décalage que suit la peau du haut du dos. */
function setScapula(rig, side, arm, manual) {
  const s = side === "L" ? 1 : -1, sh = rig.j["sh" + side];
  const local = arm.clone().applyQuaternion(sh.parent.getWorldQuaternion(new Quaternion()).invert()).normalize();
  const lift = MathUtils.smoothstep(MathUtils.radToDeg(Math.acos(MathUtils.clamp(-local.y, -1, 1))), 75, 170);
  const [up, fwd] = manual || [0, 0];
  sh.position.set(s * (SH - 0.018 * lift - 0.12 * Math.abs(fwd)), 0.21 + 0.035 * lift + up, fwd);
  rig.root.updateMatrixWorld(true);
}

/**
 * Applique une pose. Clés (toutes facultatives, 0 par défaut) :
 * - `root: [bascule avant, lacet, roulis]` : 0 debout, 90 à plat ventre (tête vers +Z), −90 sur le dos ;
 * - `pos: [x, y, z]` : bassin posé à cet endroit (sinon le corps est posé au sol tout seul) ;
 * - `spine`, `chest`, `neck : [flexion avant, rotation, inclinaison]` ;
 * - `hipL/hipR : [flexion, abduction, rotation externe]`, `kneeL/kneeR` : flexion,
 *   `ankleL/ankleR` : flexion dorsale (négatif = pointe tendue) ;
 * - `shL/shR : [flexion, abduction, rotation externe]`, `elL/elR` : flexion ;
 * - `scapL/scapR : [haut, avant]` : décalage de l'épaule, en mètres (omoplates serrées : négatif) ;
 * - cibles : `handL/handR: [x, y, z]` (creux de la main), `footL/footR: [x, y, z]` (cheville, pied
 *   mis à plat), avec `elbowL/R` et `kneePoleL/R` : direction où plie le coude ou le genou ;
 * - `bend` : pli du coude imposé, en degrés : la cible ne donne plus que la direction du bras, et la
 *   main décrit un arc autour de l'épaule (élévations, écartés, soulevé de terre) ;
 * - `gripL/gripR: [x, y, z]` : main serrée sur une poignée, côté du pouce ; `palmL/palmR: [x, y, z]` :
 *   main à plat, sens des doigts (la cible est alors le poignet), `palmNL/palmNR` : vers où regarde
 *   la paume (le sol par défaut) ; `cup: 1` : mains arrondies (ballon) ; `fist: 1` : main fermée sur une
 *   poignée, le poignet restant posé à la cible pendant que `palm` le plie (curls poignets) ;
 * - `tipL/tipR` : talon levé de tant de degrés, l'avant du pied restant au sol ; `toes: 1` : les
 *   orteils restent à plat quand le talon se lève ; `toeL/toeR` : pli des orteils, en degrés ;
 * - `looseL/looseR` (0 à 1) : pied guidé qui se couche sur le côté avec le tibia ;
 * - `flatL/flatR: 1` : pied à plat sans cible ; `yawL/yawR` : ouverture du pied ; `sole` : inclinaison
 *   des semelles d'un pied guidé (plateau de presse) ;
 * - `handFrame: "chest" | "pelvis" | "head"` (ou `frameL/frameR` pour une seule main) : les cibles des
 *   mains sont données dans le repère de ce point du corps (barre posée sur le dos, main derrière la
 *   tête) : elles suivent le corps qui bouge.
 * `opts.pin = { p, z, x? }` : ce point est ramené à cette profondeur (les appuis ne glissent pas).
 * `opts.rest = { points, y }` : ces points-là sont posés à cette hauteur (banc, cale) au lieu du
 * point le plus bas du corps posé au sol.
 * Rend `{ reach }` : distance manquante de chaque cible hors de portée.
 */
export function applyPose(rig, pose, opts = {}) {
  const { j, root } = rig;
  const g = (k) => pose[k] ?? [0, 0, 0];
  const n = (k) => pose[k] ?? 0;
  root.position.set(0, 0, 0);
  const r = g("root");
  set(j.pelvis, r[0], r[1], r[2], "YXZ");
  for (const k of ["spine", "chest", "neck"]) { const a = g(k); set(j[k], a[0], a[1], a[2], "YXZ"); }
  for (const [side, s] of SIDES) {
    const h = g("hip" + side), sh = g("sh" + side);
    set(j["hip" + side], -h[0], s * h[2], s * h[1], "XZY");
    set(j["kn" + side], n("knee" + side), 0, 0, "XYZ");
    set(j["an" + side], -n("ankle" + side), s * n("yaw" + side), 0, "YXZ");
    j["ball" + side].rotation.set(-rad(n("toe" + side)), 0, 0);
    j["sh" + side].position.set(s * SH, 0.21, 0);
    set(j["sh" + side], -sh[0], s * sh[2], s * sh[1], "XZY");
    set(j["el" + side], -n("el" + side), 0, 0, "XYZ");
    j["wr" + side].quaternion.identity();
  }
  root.updateMatrixWorld(true);
  for (const [side, s] of SIDES) if (pose["flat" + side]) flatFoot(rig, "an" + side, s * n("yaw" + side));
  root.updateMatrixWorld(true);
  for (const [side] of SIDES) {
    if (pose.toes && !pose["foot" + side]) flatToes(rig, side);
    if (!pose["hand" + side]) setScapula(rig, side, DOWN.clone().applyQuaternion(j["sh" + side].getWorldQuaternion(new Quaternion())), pose["scap" + side]);
  }

  // Pose au sol : le point le plus bas touche le sol, sans les membres guidés par une cible.
  const guided = new Set(Object.keys(LIMB_POINTS).filter((k) => pose[k]).flatMap((k) => LIMB_POINTS[k]));
  if (pose.pos) root.position.set(pose.pos[0], pose.pos[1], pose.pos[2]);
  else {
    let low = Infinity;
    const rest = opts.rest;
    for (const [name, , , rr] of JOINTS) {
      if (rest ? !rest.points.includes(name) : guided.has(name)) continue;
      low = Math.min(low, worldPos(rig, name, _v).y - rr);
    }
    root.position.y = (rest ? rest.y : 0) - low;
    if (opts.pin) {
      root.updateMatrixWorld(true);
      const p = worldPos(rig, opts.pin.p, _v);
      root.position.z += (opts.pin.z ?? 0) - p.z;
      if (opts.pin.x != null) root.position.x += opts.pin.x - p.x;
    }
  }
  root.updateMatrixWorld(true);

  const reach = {};
  for (const [side, s] of SIDES) {
    const frame = pose["frame" + side] || pose.handFrame;
    const dirOf = (key) => {
      if (!pose[key]) return null;
      const d = v3(pose[key]).normalize();
      return pose["frame" + side] ? d.applyQuaternion(j[frame].getWorldQuaternion(new Quaternion())) : d;
    };
    const grip = dirOf("grip" + side), palm = dirOf("palm" + side);
    const palmN = palm ? dirOf("palmN" + side) || DOWN.clone() : null;
    if (pose["hand" + side]) {
      const pole = pose["elbow" + side] ? v3(pose["elbow" + side]) : new Vector3(s * 0.4, -0.6, -1);
      const target = v3(pose["hand" + side]);
      if (frame) j[frame].localToWorld(target);
      setScapula(rig, side, target.clone().sub(worldPos(rig, "sh" + side)), pose["scap" + side]);
      if (pose.bend != null) {
        const S = worldPos(rig, "sh" + side);
        target.sub(S).setLength(armReach(pose.bend)).add(S);
      }
      reach["hand" + side] = solveArm(rig, side, target, pole, grip, palm, palmN, pose.bend);
    } else if (grip || palm) {
      orientHand(rig, side, palm || DOWN.clone().applyQuaternion(j["el" + side].getWorldQuaternion(new Quaternion())), grip, palmN);
    }
    rig.hand[side] = pose.fist ? "grip" : palm && !pose["frame" + side] && !pose.cup ? "flat" : grip ? "grip" : "relax"; // sur la tête ou le ballon : main arrondie
    rig.twist[side] = foreTwist(rig, side);
    if (pose["foot" + side]) {
      const pole = pose["kneePole" + side] ? v3(pose["kneePole" + side]) : new Vector3(s * 0.08, 0, 1);
      const ankle = v3(pose["foot" + side]), tip = n("tip" + side), yaw = s * n("yaw" + side);
      if (tip) { // le talon se lève autour de l'avant-pied
        const c = Math.cos(rad(tip)), si = Math.sin(rad(tip));
        const back = SOLE * si - BALL_Z * c + BALL_Z;
        ankle.x += Math.sin(rad(yaw)) * back; ankle.z += Math.cos(rad(yaw)) * back;
        ankle.y += SOLE * c + BALL_Z * si - SOLE;
      }
      reach["foot" + side] = solveTwoBone(rig, "hip" + side, "kn" + side, ankle, pole, SHIN, false);
      flatFoot(rig, "an" + side, yaw, n("sole") + tip, n("loose" + side), -rad(n("ankle" + side)));
      root.updateMatrixWorld(true);
      if (tip || pose.toes) flatToes(rig, side);
    }
    root.updateMatrixWorld(true);
  }
  return { reach };
}

/** Les orteils restent à plat quand le talon se lève (70° au plus, comme un vrai gros orteil). */
function flatToes(rig, side) {
  const f = new Vector3(0, 0, 1).applyQuaternion(rig.j["an" + side].getWorldQuaternion(new Quaternion()));
  rig.j["ball" + side].rotation.x = -MathUtils.clamp(Math.asin(MathUtils.clamp(-f.y, -1, 1)), 0, rad(70));
  rig.root.updateMatrixWorld(true);
}

// Matériel, en mètres : barre olympique (2,2 m, disques de 45 cm), haltère, sécurités du rack.
export const BAR = { half: 1.1, r: 0.014, plate: 0.225, plateAt: 0.85, plateW: 0.05 };
export const DB = { handle: 0.075, r: 0.016, plate: 0.075, plateW: 0.05 };
export const SAFETY_R = 0.025;

/** Barre tenue à deux mains : elle passe par le centre des deux mains (positions de `snapshot`). */
export function barLine(snap) {
  const a = new Vector3(...snap.haL), b = new Vector3(...snap.haR);
  return { center: a.clone().add(b).multiplyScalar(0.5), axis: a.sub(b).normalize() };
}

/** Positions de tous les points du corps, pour les tests et pour cadrer la caméra. */
export function snapshot(rig) {
  const out = {};
  for (const [name] of JOINTS) { const p = worldPos(rig, name); out[name] = [p.x, p.y, p.z]; }
  return out;
}
