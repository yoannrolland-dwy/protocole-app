// Matériel des démonstrations 3D (23/12/2026) : barre, haltères, rack, bancs, poulies, machines.
// Dessiné avec des formes simples (tubes, coussins arrondis), sans fichier de modèle.
// `buildEquipment(props, ctx)` rend `{ group, update, points, dispose }` : `update()` recale ce qui
// suit les mains ou les pieds, `points` sont les repères à garder dans le cadre de la caméra.
import {
  Group, Mesh, Vector3, Quaternion, Matrix4, MeshStandardMaterial, CylinderGeometry, SphereGeometry, TorusGeometry, MathUtils,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BAR, SAFETY_R } from "./rig.js";
import { COLORS } from "../design/tokens.js";

const UP = new Vector3(0, 1, 0), XAX = new Vector3(1, 0, 0);
const V = (p) => (p.isVector3 ? p.clone() : new Vector3(p[0], p[1], p[2]));

function materials() {
  const std = (color, roughness, metalness = 0, more = {}) => new MeshStandardMaterial({ color, roughness, metalness, ...more });
  return {
    steel: std("#8e8e86", 0.45, 0.35), dark: std("#4b4b46", 0.55, 0.25), chrome: std("#c4c4bb", 0.28, 0.5),
    pad: std("#46463f", 0.8), plate: std("#383834", 0.6, 0.15), rim: std("#5c5c55", 0.5, 0.2),
    mat: std("#23231f", 0.95), wall: std("#2b2b27", 0.95), cable: std("#d9d9d0", 0.5), rubber: std("#1f1f1c", 0.9),
    ball: std(COLORS.warn, 0.75),
  };
}

/** Range les formes fixes par matière et les fond en un seul objet par matière (moins de dessins). */
class Batch {
  constructor() { this.byMat = new Map(); }
  add(geo, mat, matrix) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    if (matrix) g.applyMatrix4(matrix);
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k);
    if (!this.byMat.has(mat)) this.byMat.set(mat, []);
    this.byMat.get(mat).push(g);
    return this;
  }
  tube(a, b, r, mat, seg = 12) {
    const A = V(a), B = V(b), d = B.clone().sub(A);
    return this.add(new CylinderGeometry(r, r, d.length(), seg), mat, new Matrix4().compose(A.add(B).multiplyScalar(0.5), new Quaternion().setFromUnitVectors(UP, d.normalize()), new Vector3(1, 1, 1)));
  }
  /** Montant à section carrée arrondie. */
  beam(a, b, w, mat, d = w) {
    const A = V(a), B = V(b), dir = B.clone().sub(A), len = dir.length();
    dir.normalize();
    const q = Math.abs(dir.y) > 0.999 ? new Quaternion() : new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(...frame(dir)));
    return this.add(new RoundedBoxGeometry(w, len, d, 2, Math.min(w, d) * 0.2), mat, new Matrix4().compose(A.add(B).multiplyScalar(0.5), q, new Vector3(1, 1, 1)));
  }
  /** Coussin : centre, taille, inclinaison autour de X en degrés. */
  pad(at, size, mat, rx = 0, r = 0.025) {
    return this.add(new RoundedBoxGeometry(...size, 4, Math.min(r, Math.min(...size) * 0.49)), mat, new Matrix4().compose(V(at), new Quaternion().setFromAxisAngle(XAX, MathUtils.degToRad(rx)), new Vector3(1, 1, 1)));
  }
  wheel(at, r, mat, axis = XAX, w = 0.03) {
    return this.add(new CylinderGeometry(r, r, w, 24), mat, new Matrix4().compose(V(at), new Quaternion().setFromUnitVectors(UP, axis), new Vector3(1, 1, 1)));
  }
  build(group, { shadow = true } = {}) {
    for (const [mat, list] of this.byMat) {
      const m = new Mesh(mergeGeometries(list), mat);
      list.forEach((g) => g.dispose());
      m.castShadow = shadow; m.receiveShadow = true;
      group.add(m);
    }
    return group;
  }
}
/** Repère dont l'axe Y suit `dir`, X restant horizontal. */
function frame(dir) {
  const x = Math.abs(dir.y) < 0.999 ? new Vector3().crossVectors(UP, dir).normalize() : new Vector3(1, 0, 0);
  return [x, dir.clone(), new Vector3().crossVectors(x, dir).normalize()];
}

/** Disque de fonte, axe Y : flancs, bourrelet et moyeu. */
function plateInto(b, M, y, r, w) {
  const at = new Matrix4().makeTranslation(0, y, 0);
  b.add(new CylinderGeometry(r, r, w * 0.62, 40), M.plate, at);
  b.add(new TorusGeometry(r - w * 0.42, w * 0.5, 8, 40).rotateX(Math.PI / 2), M.plate, at.clone());
  b.add(new CylinderGeometry(r * 0.26, r * 0.26, w * 1.05, 20), M.rim, at.clone());
  return b;
}

// Haltère : demi-poignée, rayon des têtes d'angle à angle, longueur d'une tête.
export const DUMBBELL = { grip: 0.07, r: 0.0875, head: 0.105 };
const LIGHT = { grip: 0.065, r: 0.062, head: 0.06 }; // curls poignets
const GLIDE = 0.115; // du centre du buste à la peau du dos
export function buildEquipment(p, ctx) {
  const M = materials(), group = new Group(), updates = [], points = [], fades = [];
  const { rig, bounds } = ctx;
  const still = new Batch();
  const at = (name) => ctx.pointOf(name);

  /** Pièce qui bouge : dessinée dans son propre repère, recalée à chaque image par `place(g)`. */
  const moving = (build, place) => {
    const g = new Group(), b = new Batch();
    build(b); b.build(g); group.add(g);
    updates.push(() => place(g));
    return g;
  };
  /** Bras de machine : une barre rigide qui part de `end()` et passe par l'axe fixe `pivot`. */
  const lever = (end, pivot, len, { w = 0.045, mat = M.steel, extra } = {}) => {
    const P = V(pivot);
    const g = moving((b) => { b.beam([0, 0, 0], [0, len, 0], w, mat); extra?.(b); }, (o) => {
      const e = V(end());
      o.position.copy(e);
      const d = P.clone().sub(e).normalize();
      o.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(...frame(d)));
    });
    still.wheel(pivot, 0.045, M.chrome, XAX, w + 0.025);
    return g;
  };
  /** Ce qui est tenu dans la main `S` : axe Z = la poignée, côté du pouce. */
  const inHand = (S, build) => moving(build, (g) => { rig.j["ha" + S].getWorldPosition(g.position); rig.j["wr" + S].getWorldQuaternion(g.quaternion); });
  /** Dossier dans l'axe du buste (à la position de départ), de `a` à `b` mètres au-dessus du bassin. */
  const backrest = (a, b, { w = 0.32, t = 0.07, gap = GLIDE } = {}) => {
    const hip = at("pelvis"), up = at("chest").sub(hip).normalize(), back = new Vector3().crossVectors(up, XAX).normalize();
    const c = hip.clone().addScaledVector(up, (a + b) / 2).addScaledVector(back, gap + t / 2);
    still.pad([c.x, c.y, c.z], [w, b - a, t], M.pad, MathUtils.radToDeg(Math.atan2(up.z, up.y)));
    return { center: c, up, back, on: (d, off = gap + t) => hip.clone().addScaledVector(up, d).addScaledVector(back, off) };
  };
  /** Assise : dessus à `y`, de `z0` à `z1`, sur un pied. */
  const seat = (y, z0, z1, w = 0.38) => {
    still.pad([0, y - 0.035, (z0 + z1) / 2], [w, 0.07, z1 - z0], M.pad).beam([0, 0.04, (z0 + z1) / 2], [0, y - 0.07, (z0 + z1) / 2], 0.075, M.steel);
  };
  /** Disques enfilés sur un axe horizontal, vers l'extérieur du côté `s`. */
  const plates = (b, [x, y, z], s, n = 2, r = 0.17) => {
    b.tube([x, y, z], [x + s * (0.05 + n * 0.04), y, z], 0.018, M.chrome);
    for (let i = 0; i < n; i++) b.wheel([x + s * (0.035 + i * 0.04), y, z], r, M.plate, XAX, 0.034).wheel([x + s * (0.035 + i * 0.04), y, z], r * 0.3, M.rim, XAX, 0.038);
  };

  /** Objet qui s'efface quand il passe entre la caméra et le corps (montant, disque). */
  const fadeable = (build, center, reachR) => {
    const g = new Group(), b = new Batch();
    build(b); b.build(g);
    const mats = [];
    g.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); mats.push(o.material); } });
    group.add(g);
    fades.push({ g, mats, center: V(center), r: reachR });
    return g;
  };
  /** Câble tendu entre deux points qui bougent. */
  const cable = (from, to, r = 0.0045) => {
    const m = new Mesh(new CylinderGeometry(r, r, 1, 8), M.cable);
    m.castShadow = true;
    group.add(m);
    updates.push(() => {
      const a = V(from()), b = V(to()), d = b.clone().sub(a), l = d.length();
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.scale.set(1, l, 1);
      m.quaternion.setFromUnitVectors(UP, d.multiplyScalar(1 / l));
    });
  };
  /** Pile de poids : la partie levée monte de `lift()` mètres. */
  const stack = (x, z, lift, { plates = 9, taken = 4, w = 0.24, d = 0.12, y0 = 0.12 } = {}) => {
    const h = 0.045, low = new Batch(), up = new Batch(), moving = new Group();
    for (let i = 0; i < plates; i++) (i < plates - taken ? low : up).pad([x, y0 + i * h, z], [w, h * 0.84, d], M.plate, 0, 0.006);
    up.tube([x, y0 + (plates - 1) * h, z], [x, y0 + plates * h + 0.05, z], 0.011, M.chrome);
    low.build(group); up.build(moving); group.add(moving);
    updates.push(() => { moving.position.y = Math.max(0, lift()); });
    return () => new Vector3(x, y0 + plates * h + 0.05 + moving.position.y, z);
  };

  if (p.mat) {
    const side = p.mat.across, w = 0.72, len = Math.max(1.85, (side ? bounds.size.x : bounds.size.z) + 0.25); // `across` : couché sur le côté
    still.add(new RoundedBoxGeometry(side ? len : w, 0.02, side ? w : len, 2, 0.009), M.mat, new Matrix4().makeTranslation(side ? bounds.center.x : 0, 0, bounds.center.z));
  }

  // Rack : quatre montants, traverses, et les sécurités à leur hauteur.
  if (p.rack) {
    const { z = 0, x = 0.62, safety } = p.rack, H = 2.15, D = 0.42;
    for (const sx of [-x, x]) {
      for (const sz of [z - D, z + D]) {
        fadeable((b) => {
          b.beam([sx, 0, sz], [sx, H, sz], 0.06, M.steel);
          for (let y = 0.45; y < 1.75; y += 0.1) b.wheel([sx + Math.sign(sx) * 0.0305, y, sz], 0.009, M.rubber, XAX, 0.002);
        }, [sx, 1.1, sz], 0.05);
      }
      still.beam([sx, 0.03, z - D - 0.1], [sx, 0.03, z + D + 0.1], 0.06, M.steel).beam([sx, H, z - D], [sx, H, z + D], 0.055, M.steel);
      if (safety != null) {
        // Sécurité : un tube épais couché d'avant en arrière, gainé, avec ses butées.
        fadeable((b) => {
          b.tube([sx, safety, z - D - 0.05], [sx, safety, z + D + 0.05], SAFETY_R, M.chrome, 18);
          for (const k of [-1, 1]) b.pad([sx, safety, z + k * D], [0.085, 0.11, 0.085], M.dark, 0, 0.01);
        }, [sx, safety, z], 0.05);
      }
    }
    still.beam([-x, H, z - D], [x, H, z - D], 0.055, M.steel).beam([-x, 0.03, z - D], [x, 0.03, z - D], 0.05, M.steel);
    points.push(new Vector3(-x, 0, z), new Vector3(x, 0, z));
  }

  // Barre olympique chargée : elle passe par le creux des deux mains.
  if (p.barbell) {
    const bar = new Group();
    const b = new Batch();
    b.add(new CylinderGeometry(BAR.r, BAR.r, 1.34, 14), M.chrome);
    for (const k of [-1, 1]) {
      const sleeve = new Matrix4().makeTranslation(0, k * (0.67 + 0.215), 0);
      b.add(new CylinderGeometry(0.025, 0.025, 0.43, 16), M.chrome, sleeve);
      b.add(new CylinderGeometry(0.036, 0.036, 0.022, 18), M.steel, new Matrix4().makeTranslation(0, k * 0.67, 0));
      b.add(new CylinderGeometry(0.038, 0.038, 0.035, 18), M.steel, new Matrix4().makeTranslation(0, k * (BAR.plateAt + BAR.plateW * 2.3), 0));
    }
    b.build(bar);
    const plates = [-1, 1].map((k) => {
      const g = new Group();
      plateInto(plateInto(new Batch(), M, 0, BAR.plate, BAR.plateW), M, k * BAR.plateW * 1.05, BAR.plate, BAR.plateW).build(g); // deux disques de 45 cm par côté
      const mats = [];
      g.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); mats.push(o.material); } });
      g.position.y = k * BAR.plateAt;
      bar.add(g);
      const f = { g, mats, center: new Vector3(), r: BAR.plate };
      fades.push(f);
      return f;
    });
    group.add(bar);
    updates.push(() => {
      const a = at("haL"), c = at("haR");
      bar.position.copy(a).add(c).multiplyScalar(0.5);
      bar.quaternion.setFromUnitVectors(UP, a.sub(c).normalize());
      bar.updateMatrixWorld(true);
      for (const f of plates) f.g.getWorldPosition(f.center);
    });
  }

  if (p.wall) {
    const back = p.wall.side === "back", z = p.wall.z + (back ? -0.04 : 0.04);
    const f = fadeable((b) => b.pad([0, 1.15, z], [1.7, 2.3, 0.08], M.wall, 0, 0.004), [0, 1.0, z], 0.4);
    f.children.forEach((m) => { m.castShadow = false; });
  }
  if (p.post) {
    fadeable((b) => { b.beam([0, 0, p.post.z + 0.02], [0, 2.1, p.post.z + 0.02], 0.045, M.steel).pad([0, 0.015, p.post.z + 0.02], [0.45, 0.03, 0.45], M.dark, 0, 0.01); }, [0, 1, p.post.z], 0.03);
    points.push(new Vector3(0, 0, p.post.z + 0.1));
  }
  if (p.step) still.pad([0, p.step.h / 2 - 0.006, p.step.z], [p.step.w, p.step.h - 0.012, p.step.d], M.steel, 0, 0.012).pad([0, p.step.h - 0.006, p.step.z], [p.step.w - 0.01, 0.014, p.step.d - 0.01], M.rubber, 0, 0.005);

  // Banc plat posé en travers, sous les mollets.
  if (p.cross) {
    const { z, d, w, h } = p.cross;
    still.pad([0, h - 0.035, z], [w, 0.07, d], M.pad).beam([-w / 2 + 0.1, h - 0.1, z], [w / 2 - 0.1, h - 0.1, z], 0.06, M.steel);
    for (const x of [-w / 2 + 0.2, w / 2 - 0.2]) still.beam([x, 0.03, z], [x, h - 0.1, z], 0.06, M.steel).beam([x, 0.03, z - 0.2], [x, 0.03, z + 0.2], 0.055, M.steel);
  }

  // Banc réglable : à plat (tout le corps), ou assise et dossier incliné.
  if (p.bench) {
    const y = 0.45, flat = p.bench.back === 0, lying = at("chest").z < -0.1;
    if (flat) {
      const z0 = lying ? -0.95 : -0.98, z1 = lying ? 0.14 : 0.13;
      still.pad([0, y - 0.035, (z0 + z1) / 2], [0.3, 0.07, z1 - z0], M.pad).beam([0, y - 0.1, z0 + 0.08], [0, y - 0.1, z1 - 0.08], 0.06, M.steel);
      for (const z of [z0 + 0.18, z1 - 0.18]) still.beam([0, 0.03, z], [0, y - 0.1, z], 0.06, M.steel).beam([-0.24, 0.03, z], [0.24, 0.03, z], 0.055, M.steel);
      still.beam([0, 0.03, z0 + 0.18], [0, 0.03, z1 - 0.18], 0.05, M.steel);
    } else {
      still.pad([0, y - 0.035, 0.05], [0.32, 0.07, 0.36], M.pad).beam([0, 0.03, 0.05], [0, y - 0.07, 0.05], 0.07, M.steel);
      const bk = backrest(-0.02, 0.78, { w: 0.3 }), hold = bk.on(0.42), foot = new Vector3(0, 0.03, Math.min(-0.42, hold.z - 0.05));
      still.beam(hold, foot, 0.05, M.steel).beam([0, 0.03, 0.12], foot, 0.06, M.steel);
      for (const z of [0.12, foot.z]) still.beam([-0.24, 0.03, z], [0.24, 0.03, z], 0.055, M.steel);
    }
  }

  // Haltères hexagonaux lourds, tenus par le milieu de la poignée : têtes de 17,5 cm sur 10,5 cm.
  if (p.dumbbells) for (const S of ["L", "R"]) inHand(S, (b) => {
    const { grip, r, head } = p.dumbbells === "legers" ? LIGHT : DUMBBELL, Z = new Vector3(0, 0, 1), turn = new Matrix4().makeRotationZ(Math.PI / 6), bevel = 0.016;
    b.tube([0, 0, -grip - 0.01], [0, 0, grip + 0.01], 0.0165, M.chrome, 14);
    const hex = (r0, r1, h, z, k) => b.add(new CylinderGeometry(r1, r0, h, 6).applyMatrix4(new Matrix4().makeRotationX((k * Math.PI) / 2)).applyMatrix4(turn), M.plate, new Matrix4().makeTranslation(0, 0, k * z));
    for (const k of [-1, 1]) {
      hex(r - bevel, r, bevel, grip + bevel / 2, k); hex(r, r, head - 2 * bevel, grip + head / 2, k); hex(r, r - bevel, bevel, grip + head - bevel / 2, k);
      b.wheel([0, 0, k * (grip - 0.004)], 0.03, M.rim, Z, 0.012).wheel([0, 0, k * (grip + head)], r * 0.52, M.rim, Z, 0.005);
    }
  });

  // Sangle coincée sous le pied, tenue par une poignée.
  if (p.strap) {
    const S = p.strap;
    inHand(S, (b) => handle(b, M));
    cable(() => at("ball" + S).setY(0.012), () => at("ha" + S).add(new Vector3(0, -0.09, 0)), 0.011);
    for (const k of [-1, 1]) cable(() => rig.j["ha" + S].getWorldPosition(new Vector3()).add(new Vector3(0, 0, k * 0.06).applyQuaternion(rig.j["wr" + S].getWorldQuaternion(new Quaternion()))), () => at("ha" + S).add(new Vector3(0, -0.09, 0)), 0.006);
  }

  if (p.ball) {
    const r = 0.12, seams = [new TorusGeometry(r, 0.0022, 6, 40), new TorusGeometry(r, 0.0022, 6, 40).rotateY(Math.PI / 2), new TorusGeometry(r, 0.0022, 6, 40).rotateX(Math.PI / 2)];
    moving((b) => { b.add(new SphereGeometry(r, 32, 20), M.ball); seams.forEach((t) => b.add(t, M.rubber)); }, (g) => {
      const q = ctx.pose().ball;
      g.position.set(q[0], q[1], q[2]); g.rotation.x = q[2] * 3;
    });
  }

  if (p.station) STATIONS[p.station]({ still, M, updates, points, group, at, rig, cable, stack, fadeable, moving, lever, inHand, backrest, seat, plates, p, s: p.side === "R" ? -1 : 1 });

  still.build(group);
  return {
    group, points, fades, update: () => { for (const u of updates) u(); },
    dispose() {
      group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      for (const f of fades) f.mats.forEach((m) => m.dispose());
      Object.values(M).forEach((m) => m.dispose());
    },
  };
}

/** Poignée de poulie, dans le repère de la main (axe Z). */
function handle(b, M) {
  return b.tube([0, 0, -0.062], [0, 0, 0.062], 0.0155, M.rubber, 14);
}

const STATIONS = {
  // Tirage vertical : on est assis face à la colonne, cuisses calées sous les rouleaux.
  tirage({ still: b, M, updates, points, group, at, cable, stack }) {
    const zc = 0.98, top = 2.32;
    b.pad([0, 0.435, -0.03], [0.36, 0.07, 0.4], M.pad).beam([0, 0.04, 0], [0, 0.4, 0], 0.07, M.steel);
    b.beam([0, 0.035, -0.32], [0, 0.035, zc + 0.12], 0.075, M.steel).beam([-0.32, 0.035, -0.28], [0.32, 0.035, -0.28], 0.06, M.steel);
    b.beam([-0.34, 0.035, zc], [0.34, 0.035, zc], 0.06, M.steel);
    for (const s of [-1, 1]) b.beam([s * 0.19, 0.04, zc], [s * 0.19, top, zc], 0.055, M.steel);
    b.beam([-0.19, top, zc], [0.19, top, zc], 0.055, M.steel).beam([0, top + 0.03, zc + 0.03], [0, top + 0.03, -0.1], 0.065, M.steel);
    // Rouleaux de cuisses et leur support.
    b.beam([0, 0.42, 0.4], [0, 0.74, 0.4], 0.05, M.steel).beam([0, 0.42, 0.4], [0, 0.42, zc], 0.05, M.steel).tube([-0.27, 0.685, 0.31], [0.27, 0.685, 0.31], 0.014, M.chrome).beam([0, 0.72, 0.4], [0, 0.69, 0.31], 0.04, M.steel);
    for (const s of [-1, 1]) b.tube([s * 0.055, 0.685, 0.31], [s * 0.255, 0.685, 0.31], 0.058, M.pad, 22);
    for (const s of [-0.08, 0.08]) b.tube([s, 0.1, zc], [s, top - 0.05, zc], 0.009, M.chrome);
    const P1 = [0, top - 0.06, -0.02], P2 = [0, top - 0.06, zc];
    for (const w of [P1, P2]) b.wheel(w, 0.055, M.rubber).wheel(w, 0.02, M.chrome, XAX, 0.05).beam([0, top + 0.03, w[2]], w, 0.02, M.dark);
    // Poignée à prise neutre : deux poignées parallèles sous une traverse.
    const g = new Group(), HW = 0.2, hb = new Batch();
    for (const s of [-1, 1]) {
      hb.tube([s * HW, 0, -0.062], [s * HW, 0, 0.062], 0.0155, M.rubber, 14);
      for (const k of [-1, 1]) hb.tube([s * HW, 0, k * 0.066], [s * HW, 0.075, k * 0.05], 0.007, M.chrome, 10);
      hb.tube([s * HW, 0.075, -0.05], [s * HW, 0.075, 0.05], 0.008, M.chrome, 10).tube([s * HW, 0.075, 0], [0, 0.14, 0], 0.012, M.chrome);
    }
    hb.wheel([0, 0.15, 0], 0.018, M.chrome, XAX, 0.012);
    hb.build(g); group.add(g);
    updates.push(() => { g.position.copy(at("mains")); });
    const eye = () => at("mains").add(new Vector3(0, 0.165, 0));
    let y0 = null;
    const lift = stack(0, zc, () => { const y = at("mains").y; y0 = Math.max(y0 ?? y, y); return y0 - y; }, { w: 0.3 });
    cable(() => [0, top - 0.06, -0.075], eye);
    cable(() => [0, top - 0.005, -0.02], () => [0, top - 0.005, zc]);
    cable(() => [0, top - 0.06, zc + 0.055], lift);
    points.push(new Vector3(0, 0, zc * 0.8), new Vector3(0, 1.98, 0));
  },

  // Poulie basse assise : banc, cale-pieds inclinés, poignée en V, colonne.
  rowing({ still: b, M, points, at, rig, cable, stack, inHand, moving }) {
    const zc = 1.36, P = [0, 0.4, 1.2];
    b.pad([0, 0.365, 0.12], [0.34, 0.07, 0.8], M.pad).beam([0, 0.3, -0.2], [0, 0.3, 0.55], 0.06, M.steel);
    for (const z of [-0.12, 0.42]) b.beam([0, 0.03, z], [0, 0.3, z], 0.06, M.steel);
    b.beam([0, 0.035, -0.2], [0, 0.035, zc], 0.07, M.steel).beam([-0.26, 0.035, -0.15], [0.26, 0.035, -0.15], 0.055, M.steel).beam([-0.32, 0.035, zc], [0.32, 0.035, zc], 0.06, M.steel);
    for (const S of ["L", "R"]) {
      const q = rig.j["an" + S].getWorldQuaternion(new Quaternion()), c = at("an" + S).add(new Vector3(0, -0.103, 0.045).applyQuaternion(q));
      b.add(new RoundedBoxGeometry(0.15, 0.03, 0.31, 3, 0.012), M.rubber, new Matrix4().compose(c, q, new Vector3(1, 1, 1)));
      b.beam([c.x, c.y - 0.02, c.z + 0.03], [c.x * 0.4, 0.05, c.z + 0.16], 0.04, M.steel);
    }
    column(b, M, 0, zc, 1.75, 0.16);
    b.wheel(P, 0.055, M.rubber).wheel(P, 0.02, M.chrome, XAX, 0.05).beam([0, P[1], P[2]], [0, P[1], zc], 0.03, M.dark);
    for (const S of ["L", "R"]) inHand(S, (h) => handle(h, M));
    // Triangle : des deux poignées vers l'anneau du câble.
    const eye = () => { const m = at("mains"); return m.add(V(P).sub(m).normalize().multiplyScalar(0.16)); };
    for (const S of ["L", "R"]) for (const k of [-1, 1]) cable(() => at("ha" + S).add(new Vector3(0, 0, k * 0.062).applyQuaternion(rig.j["wr" + S].getWorldQuaternion(new Quaternion()))), eye, 0.007);
    let d0 = null;
    const load = stack(0, zc, () => { const d = eye().distanceTo(V(P)); d0 ??= d; return d - d0; }, { w: 0.24 });
    cable(eye, () => [0, P[1] + 0.03, P[2] - 0.045]);
    cable(() => [0, 1.72, zc], load);
    points.push(new Vector3(0, 0.1, zc - 0.05), new Vector3(0, 1.1, zc - 0.05));
  },

  // Rowing à disques : plastron, deux bras pendus à un axe haut, disques sur les bras.
  rowingPlastron({ still: b, M, points, at, inHand, lever, seat, plates }) {
    const y = 1.66, z = 0.41;
    seat(0.45, -0.2, 0.19, 0.34);
    b.pad([0, 0.99, 0.165], [0.27, 0.36, 0.075], M.pad).beam([0, 0.96, 0.2], [0, 0.96, 0.8], 0.055, M.steel);
    b.beam([0, 0.035, -0.25], [0, 0.035, 0.86], 0.075, M.steel).beam([-0.3, 0.035, -0.2], [0.3, 0.035, -0.2], 0.06, M.steel).beam([-0.4, 0.035, 0.8], [0.4, 0.035, 0.8], 0.06, M.steel);
    b.beam([0, 0.04, 0.8], [0, y, 0.8], 0.075, M.steel).beam([0, y, 0.84], [0, y, z], 0.065, M.steel).beam([-0.36, y, z], [0.36, y, z], 0.05, M.steel);
    for (const S of ["L", "R"]) {
      const s = S === "L" ? 1 : -1;
      inHand(S, (h) => handle(h, M));
      lever(() => at("ha" + S).add(new Vector3(0, 0.07, 0)), [s * 0.31, y, z], 0.8, { extra: (g) => plates(g, [0, 0.52, 0], s, 2, 0.15) });
    }
    points.push(new Vector3(0, 0, 0.8), new Vector3(0, y, 0.6));
  },

  // Deux poulies basses en vis-à-vis.
  "vis-a-vis"({ M, points, at, rig, cable, fadeable, inHand }) {
    for (const S of ["L", "R"]) {
      const s = S === "L" ? 1 : -1, x = s * 1.06, P = new Vector3(s * 0.94, 0.26, -0.04);
      fadeable((b) => {
        column(b, M, x, -0.04, 2.25, 0.09);
        b.beam([x - s * 0.03, P.y, -0.04], [P.x, P.y, -0.04], 0.05, M.dark).wheel(P, 0.05, M.rubber, new Vector3(0, 0, 1));
        for (let i = 0; i < 9; i++) b.pad([x + s * 0.08, 0.14 + i * 0.045, -0.04], [0.1, 0.038, 0.22], M.plate, 0, 0.006);
        b.beam([x + s * 0.02, 0.03, -0.36], [x + s * 0.02, 0.03, 0.28], 0.06, M.steel);
      }, [x, 1.1, -0.04], 0.1);
      pulleyHandle({ M, at, rig, cable, inHand }, S, () => P);
      points.push(new Vector3(s * 0.96, 0.15, 0));
    }
  },

  // Colonne à poulie réglable : `at` [x, z], hauteur `pulley`, poignée simple ou corde.
  poulie({ M, points, at, rig, cable, fadeable, inHand, updates, group, p, s }) {
    const x = p.at[0] * s, z = p.at[1], y = p.pulley;
    const toBody = new Vector3(-x, 0, 0.06 - z).normalize(), P = new Vector3(x, y, z).addScaledVector(toBody, 0.1);
    const axis = new Vector3(toBody.z, 0, -toBody.x);
    fadeable((b) => {
      const back = new Vector3(x, 0, z).addScaledVector(toBody, -0.1);
      b.beam([x, 0, z], [x, 2.3, z], 0.07, M.steel).beam([back.x, 0.03, back.z], [P.x, 0.03, P.z], 0.12, M.dark, 0.3);
      for (let i = 0; i < 9; i++) b.pad([back.x, 0.14 + i * 0.045, back.z], [Math.abs(toBody.z) > 0.7 ? 0.24 : 0.12, 0.038, Math.abs(toBody.z) > 0.7 ? 0.12 : 0.24], M.plate, 0, 0.006);
      b.beam([x, y - 0.07, z], [x, y + 0.07, z], 0.095, M.dark).beam([x, y, z], P, 0.035, M.dark).wheel(P, 0.05, M.rubber, axis).wheel(P, 0.018, M.chrome, axis, 0.045);
    }, [x, 1.1, z], 0.06);
    points.push(new Vector3(P.x, Math.min(y + 0.05, 2.05), P.z), new Vector3(P.x, 0.02, P.z));
    if (p.grip === "poignee") pulleyHandle({ M, at, rig, cable, inHand }, p.side, () => P);
    else {
      // Corde : un nœud sur le câble, deux brins qui passent dans les mains et finissent en boule.
      const knot = () => { const m = at("mains"); const d = P.clone().sub(m), l = d.length(); return m.addScaledVector(d, Math.min(0.24, l * 0.6) / l); };
      cable(() => P, knot);
      const k = new Mesh(new SphereGeometry(0.018, 14, 10), M.chrome);
      group.add(k); updates.push(() => k.position.copy(knot()));
      for (const S of ["L", "R"]) {
        const thumb = () => new Vector3(0, 0, 1).applyQuaternion(rig.j["wr" + S].getWorldQuaternion(new Quaternion()));
        // Le brin entre du côté du nœud (pouce ou petit doigt).
        const side = () => (thumb().dot(knot().sub(at("ha" + S))) >= 0 ? 1 : -1);
        cable(knot, () => at("ha" + S).addScaledVector(thumb(), 0.05 * side()), 0.012);
        inHand(S, (b) => { b.tube([0, 0, -0.06], [0, 0, 0.06], 0.013, M.cable, 12); });
        const end = new Mesh(new SphereGeometry(0.024, 14, 10), M.rubber);
        end.castShadow = true;
        group.add(end); updates.push(() => end.position.copy(at("ha" + S).addScaledVector(thumb(), -0.068 * side())));
      }
    }
    if (p.towel) {
      const S = p.side, t = new Mesh(new CylinderGeometry(0.032, 0.032, 0.15, 18), M.cable);
      t.castShadow = true;
      group.add(t);
      updates.push(() => { const e = at("el" + S), h = at("sh" + S); t.position.copy(e).lerp(h, 0.22).add(new Vector3(-s * 0.065, 0, 0)); });
    }
  },

  // Dips assis (photo de la machine de Yoann, 23/12/2026) : deux bras partent de derrière le dossier et
  // longent les côtes ; la poignée est dans le prolongement du bras. Pile sur le côté, ou disques à l'arrière.
  dips({ still: b, M, points, at, rig, stack, fadeable, inHand, lever, seat, backrest, plates, p }) {
    const [y, z] = p.pivot, disc = p.load === "disque";
    seat(0.45, -0.18, 0.24, 0.34);
    const rear = backrest(0.06, 0.66, { w: 0.3 }).on(0.4);
    b.beam([0, 0.035, z - 0.12], [0, 0.035, 0.3], 0.075, M.steel).beam([-0.3, 0.035, 0.26], [0.3, 0.035, 0.26], 0.06, M.steel).beam([-0.4, 0.035, z - 0.08], [0.4, 0.035, z - 0.08], 0.06, M.steel);
    b.beam([0, 0.04, z], [0, rear.y, z], 0.075, M.steel).beam(rear, [0, rear.y, z], 0.055, M.steel).beam([-0.36, y, z], [0.36, y, z], 0.055, M.steel);
    for (const S of ["L", "R"]) {
      const s = S === "L" ? 1 : -1, tail = () => at("ha" + S).addScaledVector(new Vector3(0, 0, 1).applyQuaternion(rig.j["wr" + S].getWorldQuaternion(new Quaternion())), -0.085);
      inHand(S, (h) => { handle(h, M).tube([0, 0, -0.06], [0, 0, -0.1], 0.0155, M.steel); });
      lever(tail, [s * 0.36, y, z], disc ? 0.86 : 0.7, { w: 0.05, extra: disc ? (g) => plates(g, [0, 0.8, 0], s, 2, 0.15) : null });
    }
    if (!disc) {
      const x = 0.74, y0 = at("mains").y;
      stack(x, z, () => (y0 - at("mains").y) * 1.1, { w: 0.12, d: 0.24 });
      fadeable((t) => {
        for (const k of [-1, 1]) t.beam([x, 0.03, z + k * 0.17], [x, 1.3, z + k * 0.17], 0.05, M.steel);
        t.pad([x, 1.32, z], [0.2, 0.06, 0.42], M.steel, 0, 0.02).pad([x + 0.085, 0.68, z], [0.02, 1.2, 0.36], M.dark, 0, 0.006).beam([0.4, 0.035, z - 0.08], [x, 0.035, z - 0.08], 0.06, M.steel);
      }, [x, 0.7, z], 0.1);
      points.push(new Vector3(x, 1.25, z));
    }
    points.push(new Vector3(0, 0, z - 0.05));
  },

  // Pec deck inversé : plastron, bras de machine au-dessus de la tête, axes au-dessus des épaules.
  oiseau({ still: b, M, points, at, stack, inHand, lever, seat, group, updates }) {
    const y = 1.52, zc = 0.62;
    void lever;
    seat(0.47, -0.2, 0.18, 0.34);
    b.pad([0, 1.0, 0.165], [0.27, 0.46, 0.075], M.pad).beam([0, 0.98, 0.2], [0, 0.98, zc], 0.055, M.steel);
    b.beam([0, 0.035, -0.25], [0, 0.035, zc + 0.2], 0.075, M.steel).beam([-0.3, 0.035, -0.2], [0.3, 0.035, -0.2], 0.06, M.steel).beam([-0.36, 0.035, zc + 0.14], [0.36, 0.035, zc + 0.14], 0.06, M.steel);
    b.beam([0, 0.04, zc], [0, y + 0.06, zc], 0.08, M.steel).beam([0, y + 0.06, zc + 0.03], [0, y + 0.06, -0.04], 0.065, M.steel).beam([-0.23, y + 0.06, 0], [0.23, y + 0.06, 0], 0.055, M.steel);
    const a0 = at("haL"), lift = stack(0, zc + 0.12, () => at("haL").distanceTo(a0) * 0.25, { w: 0.26 });
    void lift;
    for (const S of ["L", "R"]) {
      const s = S === "L" ? 1 : -1, piv = new Vector3(s * 0.185, y, 0);
      inHand(S, (h) => handle(h, M));
      b.wheel([piv.x, y + 0.01, 0], 0.05, M.chrome, UP, 0.07);
      const g = new Group(), arm = new Batch();
      arm.beam([0, 0, 0], [0, 0, 1], 0.04, M.steel);
      arm.build(g); group.add(g);
      const drop = new Group(), db = new Batch();
      db.tube([0, 0.06, 0], [0, 1, 0], 0.014, M.chrome); db.build(drop); group.add(drop);
      updates.push(() => {
        const h = at("ha" + S), d = new Vector3(h.x - piv.x, 0, h.z - piv.z), l = d.length();
        g.position.copy(piv); g.scale.set(1, 1, l + 0.02); g.rotation.y = Math.atan2(d.x, d.z);
        drop.position.copy(h); drop.scale.set(1, y - h.y, 1);
      });
    }
    points.push(new Vector3(0, 0, zc), new Vector3(0, y + 0.08, 0.2));
  },

  // Mollets assis : avant des pieds sur la cale, boudin sur les genoux, disques sur le bras.
  molletsAssis({ still: b, M, points, at, moving, lever, seat, plates }) {
    seat(0.52, -0.2, 0.2, 0.36);
    b.beam([0, 0.035, -0.12], [0, 0.035, 1.0], 0.08, M.steel).beam([-0.28, 0.035, -0.1], [0.28, 0.035, -0.1], 0.06, M.steel).beam([-0.28, 0.035, 0.98], [0.28, 0.035, 0.98], 0.06, M.steel);
    b.pad([0, 0.105, 0.565], [0.48, 0.03, 0.15], M.rubber, 0, 0.008).beam([0, 0.04, 0.565], [0, 0.09, 0.565], 0.09, M.steel);
    const pivot = [0, 0.62, 0.95], knee = () => { const k = at("knL"); return new Vector3(0, k.y + 0.105, k.z - 0.02); };
    b.beam([0, 0.04, 0.95], [0, 0.6, 0.95], 0.07, M.steel);
    moving((g) => {
      g.tube([-0.23, 0, 0], [0.23, 0, 0], 0.05, M.pad, 22).tube([-0.25, 0, 0], [0.25, 0, 0], 0.013, M.chrome);
      for (const k of [-1, 1]) g.beam([k * 0.07, 0.03, 0.02], [k * 0.07, 0.1, 0.07], 0.022, M.steel);
      g.tube([-0.22, 0.105, 0.075], [0.22, 0.105, 0.075], 0.0155, M.rubber, 14);
    }, (g) => g.position.copy(knee()));
    lever(knee, pivot, 0.6, { extra: (g) => { for (const k of [-1, 1]) plates(g, [k * 0.02, 0.3, 0], k, 2, 0.14); } });
    points.push(new Vector3(0, 0, 1.0), new Vector3(0, 0.7, 1.0));
  },

  // Banc à lombaires : coussin sous le bassin, plateau et boudin qui bloquent les pieds, à 45°.
  lombaires({ still: b, M, points, at }) {
    const hip = at("hipL").add(at("hipR")).multiplyScalar(0.5), an = at("anL").add(at("anR")).multiplyScalar(0.5);
    const u = hip.clone().sub(an).normalize(), n = new Vector3(0, -u.z, u.y), deg = MathUtils.radToDeg(Math.atan2(u.z, u.y)); // n : devant le corps
    const on = (o, a, c) => { const v = o.clone().addScaledVector(u, a).addScaledVector(n, c); return [0, v.y, v.z]; };
    const c = on(hip, -0.1, 0.15), foot = on(an, -0.105, 0.03), roll = on(an, 0.05, -0.095);
    for (const k of [-1, 1]) b.pad([k * 0.105, c[1], c[2]], [0.19, 0.24, 0.075], M.pad, deg);
    b.beam(on(hip, -0.1, 0.205), on(an, -0.02, 0.205), 0.07, M.steel);
    b.pad(foot, [0.46, 0.03, 0.3], M.rubber, deg, 0.008).beam(on(an, -0.13, 0.03), on(an, -0.13, 0.2), 0.05, M.steel).beam(on(an, -0.02, 0.2), on(an, -0.14, 0.2), 0.06, M.steel);
    b.tube([-0.2, roll[1], roll[2]], [0.2, roll[1], roll[2]], 0.045, M.pad, 22).tube([-0.25, roll[1], roll[2]], [0.25, roll[1], roll[2]], 0.013, M.chrome);
    const low = on(an, -0.12, 0.03);
    for (const k of [-1, 1]) b.beam([k * 0.245, roll[1], roll[2]], [k * 0.245, low[1], low[2]], 0.035, M.steel);
    b.beam([0, 0.035, an.z - 0.15], [0, 0.035, c[2] + 0.12], 0.08, M.steel).beam([-0.3, 0.035, an.z - 0.12], [0.3, 0.035, an.z - 0.12], 0.06, M.steel).beam([-0.3, 0.035, c[2] + 0.1], [0.3, 0.035, c[2] + 0.1], 0.06, M.steel);
    const top = on(hip, -0.14, 0.22), bas = on(an, -0.1, 0.2);
    b.beam([0, 0.04, top[2] + 0.02], top, 0.07, M.steel).beam([0, 0.04, bas[2]], bas, 0.06, M.steel);
    points.push(new Vector3(0, 0, an.z - 0.15), new Vector3(0, 0, c[2] + 0.12));
  },

  // Leg extension et leg curl assis : l'axe de la machine est en face du genou, le rouleau tourne avec lui.
  legExt({ still: b, M, points, at, rig, stack, moving, seat, backrest, plates, p, s }) {
    const disc = p.load === "disque", one = !!p.side, S = p.side || "L", hip = at("hipL"), kn = at("knL"), zk = kn.z, yk = kn.y;
    seat(0.5, -0.22, zk - 0.09, 0.42);
    const bk = backrest(0.02, 0.74, { w: 0.36 }), rear = bk.on(0.4);
    b.beam([0, 0.035, -0.62], [0, 0.035, zk + 0.02], 0.08, M.steel).beam([-0.34, 0.035, -0.55], [0.34, 0.035, -0.55], 0.06, M.steel).beam([-0.34, 0.035, zk - 0.12], [0.34, 0.035, zk - 0.12], 0.06, M.steel);
    b.beam([0, 0.04, -0.5], [0, 1.15, -0.5], 0.07, M.steel).beam([rear.x, rear.y, rear.z], [0, rear.y, -0.5], 0.05, M.steel);
    for (const k of [-1, 1]) b.tube([k * 0.29, 0.545, -0.06], [k * 0.29, 0.545, 0.12], 0.016, M.rubber, 14).tube([k * 0.29, 0.545, -0.06], [k * 0.19, 0.46, -0.06], 0.011, M.steel).tube([k * 0.29, 0.545, 0.12], [k * 0.19, 0.46, 0.12], 0.011, M.steel);
    // Axe et bras de levier, du côté extérieur de la jambe qui travaille.
    const xo = s * (Math.abs(kn.x) + 0.135), y0 = 0.42;
    b.beam([xo, y0, zk - 0.2], [xo, yk, zk], 0.045, M.steel).beam([xo, y0, zk - 0.2], [0, y0, zk - 0.2], 0.05, M.steel).wheel([xo, yk, zk], 0.05, M.chrome, XAX, 0.06);
    const rz = p.curl ? -0.098 : 0.098, ry = -0.355, x0 = one ? s * Math.abs(kn.x) : 0, half = one ? 0.1 : 0.21;
    moving((g) => {
      g.tube([x0 - half, ry, rz], [x0 + half, ry, rz], 0.05, M.pad, 22).tube([x0 - half - 0.012, ry, rz], [xo + s * 0.035, ry, rz], 0.012, M.chrome);
      g.beam([xo + s * 0.035, 0.0, 0.0], [xo + s * 0.035, ry, rz], 0.036, M.steel);
      if (disc) { g.beam([xo + s * 0.035, 0, 0], [xo + s * 0.035, -0.1, -0.24], 0.036, M.steel); plates(g, [xo + s * 0.04, -0.1, -0.24], s, 2, 0.13); }
    }, (g) => { const k = rig.j["kn" + S]; g.position.set(0, yk, zk); k.getWorldQuaternion(g.quaternion); });
    if (p.curl) {
      // Coussin qui bloque les cuisses.
      const zp = zk - 0.1, yp = hip.y + 0.13;
      b.tube([-0.2, yp, zp], [0.2, yp, zp], 0.048, M.pad, 22).tube([-0.26, yp, zp], [0.26, yp, zp], 0.013, M.chrome);
      for (const k of [-1, 1]) b.beam([k * 0.26, yp, zp], [k * 0.26, 0.42, zp - 0.05], 0.035, M.steel).beam([k * 0.26, 0.42, zp - 0.05], [0, 0.42, zp - 0.05], 0.035, M.steel);
    }
    if (!disc) {
      const k = rig.j["kn" + S], a = k.rotation.x;
      stack(0, -0.62, () => (p.locked ? 0 : Math.abs(k.rotation.x - a) * 0.16), { w: 0.28 });
      b.beam([-0.17, 0.04, -0.62], [-0.17, 1.15, -0.62], 0.04, M.steel).beam([0.17, 0.04, -0.62], [0.17, 1.15, -0.62], 0.04, M.steel).beam([-0.19, 1.15, -0.62], [0.19, 1.15, -0.62], 0.05, M.steel).beam([0, 1.15, -0.62], [0, 1.15, -0.5], 0.05, M.steel);
    }
    points.push(new Vector3(0, 0, -0.6), new Vector3(0, 1.1, -0.55));
  },

  // Abducteurs : coussins contre l'extérieur des genoux, repose-pieds qui s'ouvrent avec les jambes.
  abducteurs({ still: b, M, points, at, rig, stack, moving, seat, backrest, plates, p }) {
    const disc = p.load === "disque", yb = 0.33;
    seat(0.5, -0.22, 0.26, 0.4);
    const rear = backrest(0.02, 0.74, { w: 0.36 }).on(0.4);
    b.beam([0, 0.035, -0.62], [0, 0.035, 0.5], 0.08, M.steel).beam([-0.34, 0.035, -0.55], [0.34, 0.035, -0.55], 0.06, M.steel).beam([-0.3, 0.035, 0.46], [0.3, 0.035, 0.46], 0.06, M.steel);
    b.beam([0, 0.04, -0.5], [0, 1.15, -0.5], 0.07, M.steel).beam(rear, [0, rear.y, -0.5], 0.05, M.steel).beam([-0.12, yb, 0], [0.12, yb, 0], 0.06, M.steel);
    for (const k of [-1, 1]) b.tube([k * 0.29, 0.545, -0.06], [k * 0.29, 0.545, 0.12], 0.016, M.rubber, 14).tube([k * 0.29, 0.545, -0.06], [k * 0.19, 0.46, -0.06], 0.011, M.steel).tube([k * 0.29, 0.545, 0.12], [k * 0.19, 0.46, 0.12], 0.011, M.steel);
    for (const S of ["L", "R"]) {
      const k = S === "L" ? 1 : -1;
      b.wheel([k * 0.095, yb, 0], 0.05, M.chrome, UP, 0.08);
      // Repère de la cuisse, à plat : l'axe Z va de la hanche au genou.
      moving((g) => {
        g.pad([k * 0.115, 0.0, 0.36], [0.05, 0.17, 0.2], M.pad).beam([k * 0.155, 0.0, 0.36], [k * 0.155, yb - 0.565, 0.36], 0.04, M.steel).beam([k * 0.155, yb - 0.565, 0.36], [0, yb - 0.565, 0], 0.045, M.steel);
        g.beam([k * 0.155, yb - 0.565, 0.36], [k * 0.13, -0.5, 0.5], 0.035, M.steel).tube([k * 0.14, -0.515, 0.5], [k * -0.05, -0.515, 0.5], 0.018, M.rubber, 14);
        if (disc) plates(g, [k * 0.17, yb - 0.565, 0.25], k, 2, 0.12);
      }, (g) => { const h = at("hip" + S), kn = at("kn" + S); g.position.copy(h); g.rotation.y = Math.atan2(kn.x - h.x, kn.z - h.z); });
    }
    if (!disc) {
      const x0 = at("knL").x;
      stack(0, -0.62, () => (at("knL").x - x0) * 0.6, { w: 0.28 });
      b.beam([-0.17, 0.04, -0.62], [-0.17, 1.15, -0.62], 0.04, M.steel).beam([0.17, 0.04, -0.62], [0.17, 1.15, -0.62], 0.04, M.steel).beam([-0.19, 1.15, -0.62], [0.19, 1.15, -0.62], 0.05, M.steel).beam([0, 1.15, -0.62], [0, 1.15, -0.5], 0.05, M.steel);
    }
    void rig;
    points.push(new Vector3(0, 0, -0.6), new Vector3(0, 1.1, -0.55));
  },

  // Hip thrust : coussin sous le haut du dos, rouleau sur les hanches porté par deux bras.
  hipThrust({ still: b, M, points, at, rig, stack, moving, lever, plates, p }) {
    const disc = p.load === "disque", X0 = 0.36, piv = [0.4, -0.16];
    b.pad([0, 0.375, -0.06], [0.56, 0.09, 0.3], M.pad, 0, 0.04).beam([0, 0.3, -0.06], [0, 0.03, -0.06], 0.09, M.steel).beam([-X0, 0.3, -0.1], [X0, 0.3, -0.1], 0.06, M.steel);
    for (const k of [-1, 1]) b.beam([k * X0, 0.03, -0.4], [k * X0, 0.03, 1.12], 0.06, M.steel).beam([k * X0, 0.03, -0.1], [k * X0, piv[0], piv[1]], 0.05, M.steel);
    b.beam([-X0, 0.03, -0.38], [X0, 0.03, -0.38], 0.06, M.steel).beam([-X0, 0.03, 1.1], [X0, 0.03, 1.1], 0.06, M.steel).beam([-X0, 0.03, -0.06], [X0, 0.03, -0.06], 0.05, M.steel);
    moving((g) => {
      g.tube([-0.19, 0, 0.165], [0.19, 0, 0.165], 0.062, M.pad, 24).tube([-X0, 0, 0.165], [X0, 0, 0.165], 0.015, M.chrome);
    }, (g) => { rig.j.pelvis.getWorldPosition(g.position); rig.j.pelvis.getWorldQuaternion(g.quaternion); });
    for (const k of [-1, 1]) lever(() => rig.j.pelvis.localToWorld(new Vector3(k * X0, 0, 0.165)), [k * X0, piv[0], piv[1]], 0.76, { w: 0.042, extra: disc ? (g) => plates(g, [0, 0.12, 0], k, 2, 0.16) : null });
    if (!disc) {
      const y0 = at("pelvis").y;
      stack(0, -0.52, () => (at("pelvis").y - y0) * 0.7, { w: 0.28 });
      for (const k of [-0.17, 0.17]) b.beam([k, 0.04, -0.52], [k, 1.0, -0.52], 0.04, M.steel);
      b.beam([-0.19, 1.0, -0.52], [0.19, 1.0, -0.52], 0.05, M.steel).beam([0, 0.03, -0.38], [0, 0.03, -0.6], 0.06, M.steel);
      points.push(new Vector3(0, 0.95, -0.52));
    }
    points.push(new Vector3(0, 0, 1.1), new Vector3(0, 0, -0.38));
  },

  // Presse à 45° : le chariot glisse sur deux rails qui passent sous les jambes.
  presse({ still: b, M, points, at, rig, moving, stack, cable, backrest, plates, p }) {
    const pile = p.load === "poulie";
    const k45 = Math.SQRT1_2, along = new Vector3(0, k45, k45), out = new Vector3(0, k45, k45), down = new Vector3(0, -k45, k45);
    b.pad([0, 0.365, 0.02], [0.44, 0.07, 0.34], M.pad, -8).beam([0, 0.04, -0.02], [0, 0.33, -0.02], 0.09, M.steel);
    const bk = backrest(0.02, 0.86, { w: 0.44, t: 0.08 }), rear = bk.on(0.5);
    b.beam(rear, [0, 0.04, rear.z - 0.12], 0.07, M.steel);
    for (const s of [-1, 1]) {
      b.tube([s * 0.33, 0.42, -0.02], [s * 0.33, 0.505, 0.09], 0.016, M.rubber, 14).tube([s * 0.33, 0.42, -0.02], [s * 0.22, 0.34, -0.02], 0.012, M.steel);
      b.tube([s * 0.31, 0.1, -0.06], [s * 0.31, 1.62, 1.46], 0.026, M.chrome, 16).beam([s * 0.31, 0.03, 1.3], [s * 0.31, 1.46, 1.3], 0.06, M.steel).beam([s * 0.31, 0.035, -0.75], [s * 0.31, 0.035, 1.34], 0.06, M.steel);
    }
    for (const z of [-0.72, -0.02, 1.3]) b.beam([-0.31, 0.035, z], [0.31, 0.035, z], 0.06, M.steel);
    // Point d'appui sur le plateau : milieu des semelles, ou avant-pied pour les mollets.
    const sole = () => (p.calf ? at("ballL").add(at("ballR")).multiplyScalar(0.5).addScaledVector(out, 0.04)
      : at("pieds").add(new Vector3(0, -0.088, 0.03).applyQuaternion(rig.j.anL.getWorldQuaternion(new Quaternion()))));
    const s0 = sole(), base = s0.clone().addScaledVector(out, 0.02).addScaledVector(down, p.calf ? -0.17 : 0.02);
    moving((g) => {
      // Repère du plateau : Y vers l'extérieur, Z vers le bas de la pente du plateau.
      g.add(new RoundedBoxGeometry(0.62, 0.035, p.calf ? 0.42 : 0.52, 3, 0.012), M.rubber);
      // Les patins descendent jusqu'aux rails, qui passent par (0,1 ; -0,06) dans la pente.
      const foot = V([0, 0.1, -0.06]).sub(base).dot(down) - 0.05;
      for (const s of [-1, 1]) {
        g.beam([s * 0.27, 0.03, -0.2], [s * 0.27, 0.03, foot], 0.05, M.steel).beam([s * 0.31, 0.05, foot - 0.02], [s * 0.31, 0.2, foot - 0.02], 0.07, M.dark);
        if (!pile) { g.beam([s * 0.27, 0.03, -0.02], [s * 0.27, 0.36, -0.02], 0.045, M.steel); plates(g, [s * 0.28, 0.34, -0.02], s, 3, 0.17); }
      }
      if (!pile) g.beam([-0.27, 0.34, -0.02], [0.27, 0.34, -0.02], 0.045, M.steel);
      g.beam([-0.27, 0.03, foot - 0.02], [0.27, 0.03, foot - 0.02], 0.05, M.steel);
    }, (g) => {
      g.position.copy(base).addScaledVector(along, sole().sub(s0).dot(along));
      g.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(XAX, out, down));
    });
    if (pile) {
      // Version à pile de poids : le câble part du chariot, passe en haut des rails et descend à la pile.
      const top = [0, 1.68, 1.44], slide = () => sole().sub(s0).dot(along);
      const lift = stack(0, 1.44, () => Math.max(0, -slide()) * 0.9, { w: 0.3 });
      b.beam([-0.31, 1.62, 1.46], [0.31, 1.62, 1.46], 0.05, M.steel).wheel(top, 0.05, M.rubber).beam([0, 0.035, 1.3], [0, 0.035, 1.5], 0.06, M.steel);
      for (const k of [-0.18, 0.18]) b.beam([k, 0.03, 1.44], [k, 1.62, 1.44], 0.035, M.steel);
      cable(() => base.clone().addScaledVector(along, slide()).addScaledVector(out, 0.03), () => top);
      cable(() => top, lift);
    }
    points.push(new Vector3(0, 0, -0.72), new Vector3(0, 0, 1.25), new Vector3(0, 1.55, 0.9));
  },

  // Crunch machine : le haut du dossier et les poignées tournent avec le buste.
  crunch({ still: b, M, points, at, rig, stack, moving, seat, lever, inHand }) {
    seat(0.46, -0.2, 0.3, 0.4);
    const hip = at("pelvis"), piv = [hip.y + 0.17, hip.z - 0.01];
    b.pad([0, hip.y + 0.1, hip.z - 0.155], [0.34, 0.26, 0.07], M.pad, -6).beam([0, hip.y + 0.08, hip.z - 0.18], [0, hip.y + 0.08, -0.46], 0.05, M.steel);
    b.beam([0, 0.035, -0.68], [0, 0.035, 0.62], 0.08, M.steel).beam([-0.34, 0.035, -0.5], [0.34, 0.035, -0.5], 0.06, M.steel).beam([-0.3, 0.035, 0.6], [0.3, 0.035, 0.6], 0.06, M.steel);
    b.beam([0, 0.04, -0.46], [0, 1.35, -0.46], 0.07, M.steel).beam([-0.3, piv[0], -0.46], [0.3, piv[0], -0.46], 0.05, M.steel);
    // Rouleaux devant les chevilles.
    const an = at("anL");
    b.tube([-0.2, an.y + 0.06, an.z + 0.095], [0.2, an.y + 0.06, an.z + 0.095], 0.048, M.pad, 22).beam([0, an.y + 0.06, an.z + 0.095], [0, 0.04, 0.6], 0.045, M.steel);
    for (const S of ["L", "R"]) {
      const s = S === "L" ? 1 : -1;
      b.beam([s * 0.3, piv[0], -0.46], [s * 0.3, piv[0], piv[1]], 0.045, M.steel);
      inHand(S, (h) => handle(h, M));
      lever(() => rig.j.chest.localToWorld(new Vector3(s * 0.3, 0.3, 0.06)), [s * 0.3, piv[0], piv[1]], 0.52, { w: 0.04 });
    }
    // Boudins sur l'avant des épaules, barre des poignées.
    moving((g) => {
      for (const s of [-1, 1]) g.tube([s * 0.075, 0.245, 0.105], [s * 0.155, 0.3, 0.02], 0.04, M.pad, 20).tube([s * 0.3, 0.3, 0.06], [s * 0.25, 0.225, 0.215], 0.014, M.chrome).tube([s * 0.25, 0.225, 0.215], [s * 0.1, 0.225, 0.215], 0.0145, M.chrome);
    }, (g) => { rig.j.chest.getWorldPosition(g.position); rig.j.chest.getWorldQuaternion(g.quaternion); });
    const y0 = at("neck").y;
    stack(0, -0.6, () => (y0 - at("neck").y) * 0.8, { w: 0.28 });
    b.beam([0, 0.04, -0.72], [0, 1.35, -0.72], 0.05, M.steel).beam([0, 1.35, -0.74], [0, 1.35, -0.44], 0.05, M.steel);
    points.push(new Vector3(0, 0, -0.66), new Vector3(0, 1.3, -0.5));
  },

  // Développés assis (couché, incliné, militaire) : mêmes pièces, l'axe des bras change de place.
  developpe({ still: b, M, points, at, cable, stack, inHand, lever, seat, backrest, plates, p }) {
    const [px, py, pz] = p.pivot, disc = p.load === "disque", low = py < 0.6, zc = -0.62;
    seat(0.45, -0.18, 0.24, 0.36);
    const rear = backrest(0.04, 0.82, { w: 0.32 }).on(0.45);
    b.beam([0, 0.035, zc - 0.12], [0, 0.035, 0.3], 0.08, M.steel).beam([-0.36, 0.035, 0.27], [0.36, 0.035, 0.27], 0.06, M.steel).beam([-0.42, 0.035, zc], [0.42, 0.035, zc], 0.06, M.steel);
    b.beam([0, 0.04, zc], [0, Math.max(1.5, low ? 0 : py + 0.05), zc], 0.08, M.steel).beam(rear, [0, rear.y, zc], 0.055, M.steel);
    if (low) { b.beam([-px, py, pz], [px, py, pz], 0.055, M.steel).beam([0, 0.04, pz - 0.14], [0, py, pz], 0.06, M.steel); }
    else b.beam([-px, py, pz], [px, py, pz], 0.06, M.steel).beam([0, py, pz], [0, py, zc], 0.06, M.steel);
    for (const S of ["L", "R"]) {
      const s = S === "L" ? 1 : -1, end = () => { const h = at("ha" + S); return h.setX(s * px); };
      inHand(S, (h) => handle(h, M));
      cable(() => at("ha" + S), end, 0.0155);
      lever(end, [s * px, py, pz], low ? 0.86 : 0.92, { w: 0.05, extra: disc ? (g) => plates(g, [0, low ? 0.52 : 0.6, 0], s, 2, 0.17) : null });
    }
    if (!disc) {
      const h0 = at("mains");
      stack(0, zc - 0.13, () => at("mains").distanceTo(h0) * 0.7, { w: 0.28 });
      b.beam([0, 0.04, zc - 0.25], [0, 1.5, zc - 0.25], 0.05, M.steel).beam([0, 1.5, zc - 0.27], [0, 1.5, zc + 0.02], 0.05, M.steel);
    }
    points.push(new Vector3(0, 0, zc), new Vector3(0, 1.4, zc));
  },
};

/** Colonne à deux montants, avec ses tiges. */
function column(b, M, x, z, h, half) {
  for (const k of [-1, 1]) {
    const dx = Math.abs(x) > 0.5 ? 0 : k * half, dz = Math.abs(x) > 0.5 ? k * half : 0;
    b.beam([x + dx, 0.03, z + dz], [x + dx, h, z + dz], 0.05, M.steel);
  }
  if (Math.abs(x) > 0.5) b.beam([x, h, z - half], [x, h, z + half], 0.05, M.steel);
  else b.beam([x - half, h, z], [x + half, h, z], 0.05, M.steel);
}

/** Poignée simple au bout d'un câble : la barre dans la main, l'étrier, puis le câble. */
function pulleyHandle({ M, at, rig, cable, inHand }, S, from) {
  const eye = () => { const h = at("ha" + S); return h.add(from().clone().sub(h).normalize().multiplyScalar(0.12)); };
  inHand(S, (b) => handle(b, M));
  for (const k of [-1, 1]) cable(() => at("ha" + S).add(new Vector3(0, 0, k * 0.062).applyQuaternion(rig.j["wr" + S].getWorldQuaternion(new Quaternion()))), eye, 0.006);
  cable(eye, from);
}
