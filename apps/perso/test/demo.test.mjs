// Démonstrations 3D (13/11/2026) : contrôle, sans écran, que chaque pose tient debout.
// Une démonstration fausse serait pire que pas de démonstration : les appuis doivent toucher le
// sol, rien ne doit passer dessous, une main ou un pied posé doit être à portée du bras ou de la
// jambe, et rien ne traverse un mur. Vérifié aux positions clés ET pendant le trajet, des deux côtés.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TEMPLATES } from "@rawcare/core/session/templates";
import { EXERCISE_CATALOG } from "@rawcare/core/session/exoCatalog";
import { DEMOS, hasDemo } from "../src/demo/demos.js";
import { createRig, applyPose, snapshot, RADIUS, BAR, SAFETY_R, barLine } from "../src/demo/rig.js";
import { MUSCLES } from "../src/demo/muscles.js";
import { buildTimeline, poseAt, mirrorPose, mirrorDemo } from "../src/demo/timeline.js";
import { sculptParts, buffersOf, adoptBody, buildBody, bodyReady, BONES } from "../src/demo/body.js";

const rig = createRig();
const eachVersion = (fn) => {
  for (const [nom, d] of Object.entries(DEMOS)) {
    fn(nom, d);
    if (d.sides) fn(`${nom} (autre côté)`, mirrorDemo(d));
  }
};
const lowest = (s) => Math.min(...Object.entries(s).map(([n, p]) => p[1] - RADIUS[n]));
const beyondWall = (s, w) => Math.max(...Object.entries(s).map(([n, p]) => (w.side === "back" ? w.z - (p[2] - RADIUS[n]) : p[2] + RADIUS[n] - w.z)));

test("chaque exercice de la séance Mobilité a sa démonstration, et chaque démonstration est un exercice de l'app", () => {
  for (const e of TEMPLATES["Mobilité"].exos) assert.ok(hasDemo(e.n), `pas de démonstration : ${e.n}`);
  // Le catalogue « Ajouter un exercice » laisse de côté l'échauffement Basket : ses noms viennent du gabarit.
  const noms = new Set([...EXERCISE_CATALOG.map((c) => c.ex.n), ...TEMPLATES.Basket.exos.map((e) => e.n)]);
  for (const e of TEMPLATES.Basket.exos) assert.ok(hasDemo(e.n), `pas de démonstration : ${e.n}`);
  // Soins dessinés avant que la session Douleurs les ajoute au cœur (24/12/2026). À retirer d'ici ensuite.
  const aVenir = new Set(["Mollets debout sur une jambe", "Mollets assis (machine)", "Extension au banc à lombaires",
    "Repos jambes sur un banc", "Équilibre sur une jambe", "Curl marteau, descente lente"]);
  for (const nom of Object.keys(DEMOS)) assert.ok(noms.has(nom) || aVenir.has(nom), `démonstration sans exercice : ${nom}`);
  // Depuis le 24/12/2026 (demande de Yoann), tout exercice que l'app propose a sa démonstration.
  for (const nom of noms) assert.ok(hasDemo(nom), `pas de démonstration : ${nom}`);
  for (const nom of ["Développé couché haltères", "Développé incliné haltères", "Développé militaire haltères",
    "Élévations latérales haltères", "Curl marteau (prise neutre)", "Oiseau haltères",
    "Squat sur sécurités", "Mollets debout à la barre", "Soulevé de terre roumain"]) assert.ok(hasDemo(nom), `pas de démonstration : ${nom}`);
  // Étape 3 : poulies et machines, et leurs variantes d'équipement (même geste, même démonstration).
  for (const nom of ["Tirage vertical prise neutre", "Rowing barre ou machine", "Rowing poulie basse", "Écarté poulie basse",
    "Élévations latérales poulie", "Extension triceps poulie haute", "Face pull", "Rear delt machine (reverse pec deck)",
    "Iso leg extension @60° (si genou raide)", "Leg extension unilatérale", "Leg curl unilatéral", "Hip thrust",
    "Presse à cuisses", "Presse à cuisses (HSR)", "Mollets à la presse", "Développé couché (disque)", "Leg extension unilatérale (poulie)",
    "Machine à abducteurs (poulie)", "Machine à abducteurs (disque)", "Rowing machine à disques",
    "Dips assis machine (poulie)", "Dips assis machine (disque)", "Hip thrust (poulie)", "Hip thrust (disque)"]) assert.ok(hasDemo(nom), `pas de démonstration : ${nom}`);
});

test("barre : les disques ne touchent jamais le sol ; au squat, la barre se pose sur les sécurités sans passer dessous", () => {
  eachVersion((nom, d) => {
    if (!d.props?.barbell) return;
    const tl = buildTimeline(d.frames, { cut: d.cut });
    const safety = d.props.rack?.safety;
    for (let t = 0; t < tl.total; t += 0.1) {
      applyPose(rig, poseAt(tl, t).pose, { pin: d.pin, rest: d.rest });
      const { center } = barLine(snapshot(rig));
      assert.ok(center.y - BAR.plate > 0.005, `${nom}, à ${t.toFixed(1)} s : un disque touche le sol`);
      if (safety != null) assert.ok(center.y - BAR.r - (safety + SAFETY_R) > -0.008, `${nom}, à ${t.toFixed(1)} s : la barre passe sous les sécurités`);
    }
    d.frames.forEach((f, i) => {
      if (!f.onSafety) return;
      applyPose(rig, f.pose, { pin: d.pin, rest: d.rest });
      const { center } = barLine(snapshot(rig));
      assert.ok(Math.abs(center.y - BAR.r - (safety + SAFETY_R)) < 0.01, `${nom}, position ${i} : la barre devrait reposer sur les sécurités`);
    });
  });
  assert.ok(DEMOS["Squat sur sécurités"].frames.some((f) => f.onSafety), "le squat montre l'arrêt sur les sécurités");
});

test("rééducation du genou : la leg extension et la presse HSR restent dans 10-60° de flexion", () => {
  const flex = (s, S) => { const t = [0, 1, 2].map((i) => s["kn" + S][i] - s["hip" + S][i]), b = [0, 1, 2].map((i) => s["an" + S][i] - s["kn" + S][i]);
    return Math.acos(t.reduce((x, v, i) => x + v * b[i], 0) / Math.hypot(...t) / Math.hypot(...b)) * 180 / Math.PI; };
  for (const [nom, sides] of [["Leg extension unilatérale", ["L"]], ["Presse à cuisses (HSR)", ["L", "R"]], ["Iso leg extension @60° (si genou raide)", ["L", "R"]]]) {
    const d = DEMOS[nom], tl = buildTimeline(d.frames, { cut: d.cut });
    let lo = 180, hi = 0;
    for (let t = 0; t < tl.total; t += 0.05) {
      applyPose(rig, poseAt(tl, t).pose, { pin: d.pin, rest: d.rest });
      const s = snapshot(rig);
      for (const S of sides) { const k = flex(s, S); lo = Math.min(lo, k); hi = Math.max(hi, k); }
    }
    if (nom.startsWith("Iso")) { assert.ok(Math.abs(DEMOS[nom].frames[1].pose.kneeL - 60) < 1e-9, "tenue à 60°"); continue; }
    assert.ok(lo > 8 && hi < 62, `${nom} : de ${lo.toFixed(1)}° à ${hi.toFixed(1)}°`);
  }
});

test("bancs et cale : les points d'appui sont posés dessus", () => {
  eachVersion((nom, d) => {
    if (!d.rest) return;
    d.frames.forEach((f, i) => {
      applyPose(rig, f.pose, { pin: d.pin, rest: d.rest });
      const s = snapshot(rig);
      const low = Math.min(...d.rest.points.map((p) => s[p][1] - RADIUS[p]));
      assert.ok(Math.abs(low - d.rest.y) < 1e-6, `${nom}, position ${i} : pas posé sur l'appui`);
    });
  });
});

test("forme d'une démonstration : positions, consignes, repères, muscles connus", () => {
  for (const [nom, d] of Object.entries(DEMOS)) {
    assert.ok(d.frames.length >= 2, nom);
    for (const f of d.frames) {
      assert.ok(f.cue && f.cue.length > 10, `${nom} : consigne manquante`);
      assert.ok(f.d > 0 && f.hold >= 0, `${nom} : durées`);
    }
    assert.ok(d.sentir && d.eviter, `${nom} : repères « à sentir » et « à éviter »`);
    assert.ok(d.muscles.main.length > 0, `${nom} : au moins un muscle principal`);
    const bare = (m) => (MUSCLES[m] ? m : m.replace(/[LR]$/, ""));
    for (const m of [...d.muscles.main, ...d.muscles.second]) assert.ok(MUSCLES[bare(m)], `${nom} : muscle inconnu ${m}`);
    for (const m of d.muscles.main) assert.ok(!d.muscles.second.includes(m), `${nom} : ${m} à la fois principal et secondaire`);
    if (d.sides) assert.match(d.side, /^[LR]$/, `${nom} : côté qui travaille`);
    // Les mêmes cibles à chaque position : une main posée ne devient pas libre en cours de route.
    const targets = (f) => Object.keys(f.pose).filter((k) => /^(hand|foot)[LR]$/.test(k) && f.pose[k]).sort().join(",");
    for (const f of d.frames) assert.equal(targets(f), targets(d.frames[0]), `${nom} : cibles différentes d'une position à l'autre`);
    assert.equal(d.frames.every((f) => !!f.pose.pos) || d.frames.every((f) => !f.pose.pos), true, `${nom} : bassin posé à la main ou au sol, pas les deux`);
  }
});

test("positions clés : appuis au sol, rien sous le sol, cibles à portée, mur respecté", () => {
  eachVersion((nom, d) => {
    d.frames.forEach((f, i) => {
      const { reach } = applyPose(rig, f.pose, { pin: d.pin, rest: d.rest });
      const s = snapshot(rig);
      const where = `${nom}, position ${i}`;
      assert.ok(lowest(s) > -0.012, `${where} : un point passe sous le sol (${lowest(s).toFixed(3)} m)`);
      for (const p of d.touch || []) {
        const h = s[p][1] - RADIUS[p];
        assert.ok(Math.abs(h) < 0.03, `${where} : ${p} devrait toucher le sol (à ${h.toFixed(3)} m)`);
      }
      for (const [k, v] of Object.entries(reach)) assert.ok(v < 0.004, `${where} : ${k} hors de portée de ${v.toFixed(3)} m`);
      if (d.props?.wall) assert.ok(beyondWall(s, d.props.wall) < 0.015, `${where} : le corps traverse le mur`);
    });
  });
});

test("pendant le trajet : rien ne s'enfonce, rien ne se décroche, le corps ne saute pas", () => {
  eachVersion((nom, d) => {
    const tl = buildTimeline(d.frames, { cut: d.cut });
    let prev = null;
    for (let t = 0; t < tl.total; t += 0.1) {
      const { reach } = applyPose(rig, poseAt(tl, t).pose, { pin: d.pin, rest: d.rest });
      const s = snapshot(rig);
      const where = `${nom}, à ${t.toFixed(1)} s`;
      assert.ok(lowest(s) > -0.03, `${where} : un point s'enfonce (${lowest(s).toFixed(3)} m)`);
      for (const [k, v] of Object.entries(reach)) assert.ok(v < 0.02, `${where} : ${k} se décroche de ${v.toFixed(3)} m`);
      if (d.props?.wall) assert.ok(beyondWall(s, d.props.wall) < 0.03, `${where} : le corps traverse le mur`);
      // Un vrai saut est rapide (près de 2 m/s à l'impulsion) : seuil relevé pour les démonstrations de saut.
      if (prev) assert.ok(Math.hypot(s.pelvis[0] - prev[0], s.pelvis[1] - prev[1], s.pelvis[2] - prev[2]) < (d.jump ? 0.2 : 0.08), `${where} : le bassin saute`);
      prev = s.pelvis;
    }
  });
});

test("déroulé : durée, boucle, consigne du moment, reprise sans transition", () => {
  const frames = [
    { d: 1, hold: 0.5, cue: "départ", pose: { kneeL: 0, root: [0, 0, 0] } },
    { d: 2, hold: 1, cue: "plier", pose: { kneeL: 90, root: [10, 0, 0] } },
  ];
  const tl = buildTimeline(frames);
  assert.equal(tl.total, 0.5 + 2 + 1 + 1, "tenue, aller, tenue, retour");
  assert.equal(poseAt(tl, 0).pose.kneeL, 0);
  assert.equal(poseAt(tl, 1.5).cue, "plier");
  assert.ok(Math.abs(poseAt(tl, 1.5).pose.kneeL - 45) < 0.01, "à mi-chemin");
  assert.equal(poseAt(tl, 3).pose.kneeL, 90, "tenue");
  assert.equal(poseAt(tl, 4.5 + 0.2).pose.kneeL, 0, "la boucle repart du début");
  assert.equal(buildTimeline(frames, { cut: true }).total, 0.5 + 2 + 1, "sans retour");
  // Cercles de bras : un tour complet, puis on repart sans dérouler le bras à l'envers.
  const c = DEMOS["Grands cercles de bras"];
  assert.equal(c.cut, true);
  assert.equal(c.frames.at(-1).pose.shL[0] - c.frames[0].pose.shL[0], 360);
});

test("symétrie : l'autre côté est le miroir exact", () => {
  const pose = DEMOS["Levée de jambe tendue, allongé"].frames[1].pose;
  applyPose(rig, pose, { pin: { p: "pelvis", z: 0 } });
  const a = snapshot(rig);
  applyPose(rig, mirrorPose(pose), { pin: { p: "pelvis", z: 0 } });
  const b = snapshot(rig);
  for (const [l, r] of [["anL", "anR"], ["knL", "knR"], ["haL", "haR"]]) {
    assert.ok(Math.abs(a[l][0] + b[r][0]) < 1e-6 && Math.abs(a[l][1] - b[r][1]) < 1e-6 && Math.abs(a[l][2] - b[r][2]) < 1e-6, `${l} ↔ ${r}`);
  }
  const m = mirrorDemo(DEMOS["Rotation externe épaule poulie basse"]);
  assert.deepEqual(m.muscles, { main: ["coiffeR"], second: ["deltPostR"] });
  assert.equal(m.props.side, "R", "la poulie passe de l'autre côté");
  assert.equal(m.fixedElbow, "R");
  assert.equal(m.view.az, -DEMOS["Rotation externe épaule poulie basse"].view.az, "la caméra suit le côté qui travaille");
  assert.equal(mirrorDemo(DEMOS["Iso flexion coude prise marteau + supination"]).props.strap, "R", "la sangle change de main");
});

test("repères du squelette : debout 1,72 m, bras le long du corps, jambe levée à 90°", () => {
  applyPose(rig, {});
  let s = snapshot(rig);
  assert.ok(Math.abs(s.head[1] + RADIUS.head - 1.725) < 0.01, "taille");
  assert.ok(Math.abs(s.toeL[1] - RADIUS.toeL) < 1e-6, "pieds au sol");
  assert.ok(s.haL[1] < s.elL[1] && s.elL[1] < s.shL[1], "bras pendants");
  applyPose(rig, { hipL: [90, 0, 0], kneeL: 90 });
  s = snapshot(rig);
  assert.ok(s.knL[2] > 0.4 && Math.abs(s.knL[1] - s.hipL[1]) < 1e-6, "cuisse à l'horizontale, vers l'avant");
  assert.ok(Math.abs(s.anL[2] - s.knL[2]) < 1e-6 && s.anL[1] < s.knL[1], "tibia vertical");
});

// Refonte du 23/12/2026 : les anciennes poses passaient les contrôles d'appui avec des coudes ou des
// chevilles pliés à l'envers du bon sens. On mesure donc les articulations sur tout le trajet.
const vec = (a, b) => [0, 1, 2].map((i) => b[i] - a[i]);
const angle = (u, v) => (Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / Math.hypot(...u) / Math.hypot(...v)))) * 180) / Math.PI;
const elbow = (s, S) => angle(vec(s["sh" + S], s["el" + S]), vec(s["el" + S], s["ha" + S]));
const knee = (s, S) => angle(vec(s["hip" + S], s["kn" + S]), vec(s["kn" + S], s["an" + S]));
const along = (d, fn) => {
  const tl = buildTimeline(d.frames, { cut: d.cut });
  for (let t = 0; t < tl.total; t += 0.05) { applyPose(rig, poseAt(tl, t).pose, { pin: d.pin, rest: d.rest }); fn(snapshot(rig), t); }
};

test("articulations : coude, genou et cheville restent dans ce que le corps permet", () => {
  eachVersion((nom, d) => along(d, (s, t) => {
    for (const S of ["L", "R"]) {
      const where = `${nom}, à ${t.toFixed(1)} s, côté ${S}`;
      assert.ok(elbow(s, S) < 155, `${where} : coude plié à ${elbow(s, S).toFixed(0)}°`);
      assert.ok(knee(s, S) < 142, `${where} : genou plié à ${knee(s, S).toFixed(0)}°`);
      // Cheville : angle entre le tibia et le pied, 90° à plat (moins : flexion vers le tibia).
      const a = angle(vec(s["an" + S], s["kn" + S]), vec(s["heel" + S], s["ball" + S]));
      assert.ok(a > 40 && a < 178, `${where} : cheville à ${a.toFixed(0)}°`);
    }
  }));
});

test("coude : le pli reste le même là où il ne doit pas bouger, et les tirages finissent au bon angle", () => {
  let fixed = 0, pulls = 0;
  eachVersion((nom, d) => {
    const lo = { L: 180, R: 180 }, hi = { L: 0, R: 0 };
    if (!d.fixedElbow && !d.pull) return;
    along(d, (s) => { for (const S of ["L", "R"]) { const e = elbow(s, S); lo[S] = Math.min(lo[S], e); hi[S] = Math.max(hi[S], e); } });
    for (const S of d.fixedElbow || "") { fixed++; assert.ok(hi[S] - lo[S] < 8, `${nom} : le coude ${S} varie de ${lo[S].toFixed(0)} à ${hi[S].toFixed(0)}°`); }
    if (d.pull) for (const S of ["L", "R"]) { pulls++; assert.ok(hi[S] >= d.pull[0] && hi[S] <= d.pull[1], `${nom} : fin de tirage à ${hi[S].toFixed(0)}°, attendu ${d.pull.join("-")}`); }
  });
  assert.ok(fixed > 5 && pulls > 5, "des démonstrations sont bien contrôlées");
});

test("genou de Yoann : le squat ne dépasse pas 60°, et son arrêt est sur les sécurités", () => {
  let hi = 0;
  along(DEMOS["Squat sur sécurités"], (s) => { hi = Math.max(hi, knee(s, "L"), knee(s, "R")); });
  assert.ok(hi > 55 && hi < 62, `squat jusqu'à ${hi.toFixed(1)}°`);
});

test("mannequin sculpté à part : les données passent d'un fil à l'autre sans perte", () => {
  const parts = sculptParts();
  const copy = structuredClone(parts); // ce que fait postMessage : échoue s'il reste une fonction
  assert.deepEqual(copy, parts);
  const buffers = buffersOf(parts);
  assert.equal(new Set(buffers).size, buffers.length, "un tampon ne se transfère qu'une fois");
  const sent = structuredClone(parts, { transfer: buffers });
  assert.deepEqual(sent, copy);
  assert.equal(bodyReady(), false);
  const body = adoptBody(sent);
  assert.equal(buildBody(), body, "le corps reçu sert ensuite partout, sans être resculpté");
  assert.equal(body.inverses.length, BONES.length);
  assert.ok(body.inverses[0].isMatrix4 && body.marks.hip.isVector3);
});
