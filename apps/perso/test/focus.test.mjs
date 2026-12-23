import test from "node:test";
import assert from "node:assert/strict";
import { TYPES, TEMPLATES } from "@rawcare/core/session/templates";
import { buildExercises, toggleSet, currentSet } from "@rawcare/core/session/engine";
import { partnerOf, nextExo, afterSet, focusStart, isComplete, doneCount, bump, stepOf } from "../src/lib/focus.js";

const build = (type) => buildExercises({ type, training: [], hsrWeek: 5 });
const light = (type) => !!TEMPLATES[type].light;
const muscu = TYPES.filter((t) => TEMPLATES[t].kind === "muscu");

test("superset squat et mollets : une série de l'un, une série de l'autre, liste jamais réordonnée", () => {
  let exos = build("Lower A");
  const names = exos.map((e) => e.nom);
  const sq = names.indexOf("Squat sur sécurités"), mo = names.indexOf("Mollets debout à la barre");
  assert.equal(partnerOf("Lower A", exos, sq), mo);
  assert.equal(partnerOf("Lower A", exos, mo), sq);
  let at = sq; const seen = [];
  while (!isComplete(exos[sq]) || !isComplete(exos[mo])) {
    seen.push(at);
    exos = toggleSet(exos, at, exos[at].series.findIndex((s) => !s.fait));
    at = afterSet({ type: "Lower A", exos, ei: at });
  }
  assert.deepEqual(seen, seen.map((_, i) => (i % 2 ? mo : sq)));
  assert.deepEqual(exos.map((e) => e.nom), names);
});

test("chaque séance va au bout, sans exercice oublié ni option imposée", () => {
  for (const type of muscu) {
    let exos = build(type), at = focusStart(exos, 0), n = 0; const shown = new Set([at]);
    while (at != null && n++ < 400) {
      const si = exos[at].opt ? -1 : exos[at].series.findIndex((s) => !s.fait); // options passées
      if (si < 0) { at = nextExo(exos, at); shown.add(at); continue; }
      exos = toggleSet(exos, at, si);
      at = afterSet({ type, exos, ei: at, light: light(type) });
      shown.add(at);
    }
    for (const [i, e] of exos.entries()) if (e.opt && i > 0) assert.ok(shown.has(i), `${type} : option jamais montrée, ${e.nom}`);
    assert.equal(currentSet(exos), null, type);
    for (const e of exos) assert.equal(isComplete(e), !e.opt || doneCount(e) > 0, `${type} : ${e.nom}`);
  }
});

test("reprise : l'exercice entamé, pas le premier sauté", () => {
  const exos = toggleSet(build("Upper A"), 3, 0);
  assert.equal(focusStart(exos, 0), 3);
  assert.equal(focusStart(build("Lower A"), 0), 0, "séance neuve : le premier, même en option");
});

test("pas des boutons : 2,5 kg, 1 kg en haltères, 5 s, jamais sous zéro", () => {
  assert.equal(bump("60", 2.5), "62.5");
  assert.equal(bump("", 2.5), "2.5");
  assert.equal(bump("1", -2.5), "0");
  assert.equal(stepOf({ materiel: "halteres" }, "poids"), 1);
  assert.equal(stepOf({ mode: "temps" }, "val"), 5);
});
