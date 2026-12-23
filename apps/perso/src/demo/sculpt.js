// Sculpture des démonstrations 3D (23/12/2026) : transforme une liste de volumes simples, fondus
// les uns dans les autres, en une seule surface lisse. C'est ce qui donne au mannequin une peau
// continue sans aucun fichier de modèle : tout est calculé sur le téléphone, une fois, à la
// première ouverture d'une démonstration. Écrit pour PROTOCOLE.
//
// Principe : chaque volume donne une distance (négative à l'intérieur). On mélange ces distances,
// on cherche où le mélange vaut zéro sur une grille, et on relie ces points (« surface nets »).
// Calcul pur, sans dessin : testé sous Node.
import { Vector3, Matrix4, Matrix3 } from "three";

/** Volume allongé entre deux points, rayon `ra` puis `rb`. */
export function capsule(a, b, ra, rb) {
  const ax = a.x, ay = a.y, az = a.z, dx = b.x - ax, dy = b.y - ay, dz = b.z - az;
  const l2 = dx * dx + dy * dy + dz * dz || 1e-9;
  const c = a.clone().add(b).multiplyScalar(0.5);
  return {
    cx: c.x, cy: c.y, cz: c.z, br: Math.sqrt(l2) / 2 + Math.max(ra, rb),
    d(x, y, z) {
      const px = x - ax, py = y - ay, pz = z - az;
      let t = (px * dx + py * dy + pz * dz) / l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = px - dx * t, qy = py - dy * t, qz = pz - dz * t;
      return Math.sqrt(qx * qx + qy * qy + qz * qz) - (ra + (rb - ra) * t);
    },
  };
}

/** Ellipsoïde : `m` place et oriente ses axes, `r` ses trois rayons. */
export function ellipsoid(m, r) {
  const inv = new Matrix3().setFromMatrix4(m).transpose().elements; // rotation inverse
  const e = m.elements, ox = e[12], oy = e[13], oz = e[14];
  const [rx, ry, rz] = r;
  return {
    cx: ox, cy: oy, cz: oz, br: Math.max(rx, ry, rz),
    d(x, y, z) {
      const px = x - ox, py = y - oy, pz = z - oz;
      const u = inv[0] * px + inv[3] * py + inv[6] * pz;
      const v = inv[1] * px + inv[4] * py + inv[7] * pz;
      const w = inv[2] * px + inv[5] * py + inv[8] * pz;
      const k0 = Math.sqrt((u / rx) ** 2 + (v / ry) ** 2 + (w / rz) ** 2);
      const k1 = Math.sqrt((u / (rx * rx)) ** 2 + (v / (ry * ry)) ** 2 + (w / (rz * rz)) ** 2);
      return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
    },
  };
}

/** Fuseau (un muscle) : ellipsoïde de `a` à `b`, large de `w`, épais de `t`, tourné vers `n`. */
export function spindle(a, b, w, t, n, over = 1.08) {
  const y = b.clone().sub(a), len = y.length();
  y.multiplyScalar(1 / len);
  const z = n.clone().addScaledVector(y, -n.dot(y)).normalize();
  const x = new Vector3().crossVectors(y, z);
  const m = new Matrix4().makeBasis(x, y, z).setPosition(a.clone().add(b).multiplyScalar(0.5));
  return ellipsoid(m, [w, (len / 2) * over, t]);
}

/**
 * `prims` : volumes, chacun avec `k` (douceur du fondu, en mètres). `step` : taille de la maille.
 * `floor` : hauteur sous laquelle le volume est coupé à plat.
 * Rend `{ position, normal, index, near }` ; `near(i, fn)` appelle `fn(volume, distance)` pour les
 * volumes voisins du sommet `i` (sert à colorer les muscles et à attacher la peau au squelette).
 */
export function sculpt(prims, step, floor = null) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of prims) {
    const c = [p.cx, p.cy, p.cz];
    for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], c[i] - p.br); hi[i] = Math.max(hi[i], c[i] + p.br); }
  }
  const B = 8, size = B * step, blockR = (size * Math.sqrt(3)) / 2;
  const nb = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i] + 4 * step) / size));
  const org = [0, 1, 2].map((i) => (lo[i] + hi[i]) / 2 - (nb[i] * size) / 2);
  const nx = nb[0] * B + 1, ny = nb[1] * B + 1, nz = nb[2] * B + 1;
  const field = new Float32Array(nx * ny * nz).fill(1);
  const lists = new Array(nb[0] * nb[1] * nb[2]);

  // Mélange doux : le plus petit l'emporte, arrondi sur `k` là où deux volumes se rejoignent.
  const blend = (list, x, y, z) => {
    let d = 1;
    for (let i = 0; i < list.length; i++) {
      const p = list[i], e = p.d(x, y, z), k = p.k, h = k - Math.abs(d - e);
      d = d < e ? d : e;
      if (h > 0) d -= (h * h) / (4 * k);
    }
    // Dessous plat (semelle) : tout ce qui dépasse sous `floor` est coupé.
    return floor == null ? d : Math.max(d, floor - y);
  };

  for (let bz = 0; bz < nb[2]; bz++) for (let by = 0; by < nb[1]; by++) for (let bx = 0; bx < nb[0]; bx++) {
    const cx = org[0] + (bx + 0.5) * size, cy = org[1] + (by + 0.5) * size, cz = org[2] + (bz + 0.5) * size;
    const list = [];
    for (const p of prims) {
      const far = Math.hypot(cx - p.cx, cy - p.cy, cz - p.cz) - p.br;
      if (far < blockR + 0.05) list.push(p);
    }
    lists[bx + nb[0] * (by + nb[1] * bz)] = list;
    const x0 = bx * B, y0 = by * B, z0 = bz * B;
    const mid = list.length ? blend(list, cx, cy, cz) : 1;
    const whole = !list.length || Math.abs(mid) > blockR * 1.7;
    // Le dernier plan de chaque bloc est recalculé par le bloc suivant ; au bord il reste dehors.
    for (let k = 0; k < B; k++) for (let j = 0; j < B; j++) {
      let o = x0 + nx * (y0 + j + ny * (z0 + k));
      const y = org[1] + (y0 + j) * step, z = org[2] + (z0 + k) * step;
      for (let i = 0; i < B; i++, o++) field[o] = whole ? mid : blend(list, org[0] + (x0 + i) * step, y, z);
    }
  }

  const cellVert = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [], vlist = [];
  const corner = new Float32Array(8);
  const sx = 1, sy = nx, sz = nx * ny;
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = i + sy * j + sz * k;
    let neg = 0;
    for (let c = 0; c < 8; c++) { const v = field[o + (c & 1) * sx + ((c >> 1) & 1) * sy + ((c >> 2) & 1) * sz]; corner[c] = v; if (v < 0) neg++; }
    if (neg === 0 || neg === 8) continue;
    let x = 0, y = 0, z = 0, n = 0;
    for (const [a, b] of E) {
      const va = corner[a], vb = corner[b];
      if (va < 0 === vb < 0) continue;
      const t = va / (va - vb);
      x += (a & 1) + ((b & 1) - (a & 1)) * t;
      y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
      z += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t;
      n++;
    }
    cellVert[o] = pos.length / 3;
    pos.push(org[0] + (i + x / n) * step, org[1] + (j + y / n) * step, org[2] + (k + z / n) * step);
    vlist.push(lists[((i / B) | 0) + nb[0] * (((j / B) | 0) + nb[1] * ((k / B) | 0))]);
  }

  // Une face par arête de la grille que la surface traverse.
  const index = [];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) index.push(a, c, b, a, d, c); else index.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = i + sy * j + sz * k, v = field[o] < 0;
    if (v !== field[o + sx] < 0) quad(cellVert[o - sy - sz], cellVert[o - sz], cellVert[o], cellVert[o - sy], !v);
    if (v !== field[o + sy] < 0) quad(cellVert[o - sx - sz], cellVert[o - sx], cellVert[o], cellVert[o - sz], !v);
    if (v !== field[o + sz] < 0) quad(cellVert[o - sx - sy], cellVert[o - sy], cellVert[o], cellVert[o - sx], !v);
  }

  // Chaque sommet est ramené sur la vraie surface ; le relief des muscles vient de la pente exacte.
  const N = pos.length / 3, position = new Float32Array(pos), normal = new Float32Array(N * 3), e = 0.002;
  for (let v = 0; v < N; v++) {
    const list = vlist[v], o = v * 3;
    let x = position[o], y = position[o + 1], z = position[o + 2], gx = 0, gy = 0, gz = 0;
    for (let it = 0; it < 3; it++) {
      const a = blend(list, x + e, y - e, z - e), b = blend(list, x - e, y - e, z + e), c = blend(list, x - e, y + e, z - e), d = blend(list, x + e, y + e, z + e);
      gx = a - b - c + d; gy = -a - b + c + d; gz = -a + b - c + d;
      const g = Math.hypot(gx, gy, gz) || 1;
      gx /= g; gy /= g; gz /= g;
      if (it === 2) break;
      const m = Math.max(-step * 0.6, Math.min(step * 0.6, blend(list, x, y, z)));
      x -= gx * m; y -= gy * m; z -= gz * m;
    }
    position[o] = x; position[o + 1] = y; position[o + 2] = z;
    normal[o] = gx; normal[o + 1] = gy; normal[o + 2] = gz;
  }
  const near = (v, fn) => { const o = v * 3; for (const p of vlist[v]) fn(p, p.d(position[o], position[o + 1], position[o + 2])); };
  return { position, normal, index: N > 65535 ? new Uint32Array(index) : new Uint16Array(index), count: N, near };
}
