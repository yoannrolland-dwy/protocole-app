// Volume hebdomadaire par groupe musculaire (volume.js) — chantier T2, 04/10/2026.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { weeklyVolumeByGroup, volumeForCoach, groupOf, indirectGroupOf, zoneStatus, PRIORITY_GROUPS, VOLUME_TARGET, VOLUME_ZONES, muscleState, muscleVolume, volumeForBridge } from "../src/volume.js";
import { TEMPLATES, exoSeriesCount } from "../src/session/templates.js";
import { buildCoachPrompt } from "../src/coach/prompt.js";
import { DEFAULT_TARGETS } from "../src/targets.js";
import { fixClock, T0, d, summaryOf } from "./_helpers.mjs";

before(() => fixClock());
const sets = (n, fait = true) => Array.from({ length: n }, () => ({ poids: 30, val: 10, fait }));
const ex = (nom, n, extra = {}) => ({ nom, mode: "reps", series: sets(n), ...extra });
const byG = (r) => Object.fromEntries(r.groups.map((g) => [g.groupe, g.series]));

test("séries cochées des 7 derniers jours, sommées par groupe ; hors fenêtre ignoré", () => {
  const training = [
    { date: T0, type: "Upper A", exercices: [ex("Développé incliné haltères", 3), ex("Élévations latérales haltères", 3), ex("Rowing barre ou machine", 4)] },
    { date: d(6), type: "Upper B", exercices: [ex("Développé couché haltères", 3), ex("Élévations latérales poulie", 3)] },
    { date: d(7), type: "Upper A", exercices: [ex("Développé incliné haltères", 3)] }, // J−7 : hors fenêtre de 7 jours
  ];
  const r = weeklyVolumeByGroup(training);
  assert.equal(r.from, d(6));
  assert.equal(r.to, T0);
  const g = byG(r);
  assert.equal(g.pecs, 6);
  assert.equal(g.epaules, 6);
  assert.equal(g.dos, 4);
});

test("seules les séries COCHÉES comptent ; un exercice sans série cochée n'apparaît pas", () => {
  const training = [{ date: T0, type: "Upper A", exercices: [{ nom: "Développé incliné haltères", mode: "reps", series: [...sets(2, true), ...sets(2, false)] }, ex("Rowing barre ou machine", 3, { series: sets(3, false) })] }];
  const r = weeklyVolumeByGroup(training);
  assert.equal(byG(r).pecs, 2);
  assert.equal(byG(r).dos, undefined);
});

test("mode « temps » exclu (gainage, isométries) et contenu Basket/Mobilité entièrement exclu de fait", () => {
  const training = [
    { date: T0, type: "Upper A", exercices: [{ nom: "Core — Planche", mode: "temps", series: sets(3) }] },
    { date: T0, type: "Basket", exercices: [{ nom: "Primer iso genou (wall-sit @60°)", mode: "temps", series: sets(4) }, { nom: "Montée en charge : squats", mode: "temps", series: sets(2) }] },
    { date: T0, type: "Mobilité", exercices: [{ nom: "Iso flexion coude prise marteau + supination", mode: "temps", series: sets(3) }, { nom: "Mobilité épaules (coiffe des rotateurs)", mode: "temps", series: sets(2) }] },
  ];
  const r = weeklyVolumeByGroup(training);
  assert.deepEqual(r.groups.filter((g) => g.series > 0), []);
  // le mode se lit aussi depuis le gabarit si l'entrée ne le porte pas
  assert.equal(groupOf({ nom: "Core — Planche", series: sets(1) }), null);
  assert.equal(groupOf({ nom: "Cardio léger (vélo ou trot)", mode: "reps", series: sets(1) }), null, "groupe cardio exclu même en reps");
});

test("exercice substitué : compte pour le groupe de l'exercice réellement fait, repli sur l'origine si nom inconnu", () => {
  assert.equal(groupOf({ nom: "Rowing poulie basse", origine: "Rowing barre ou machine", mode: "reps" }), "dos");
  assert.equal(groupOf({ nom: "Machine inconnue XYZ", origine: "Développé couché haltères", mode: "reps" }), "pecs");
  assert.equal(groupOf({ nom: "Machine inconnue XYZ", mode: "reps" }), null);
});

test("groupes prioritaires (pecs, épaules) toujours présents avec leur statut, même à 0 ; les autres omis à 0", () => {
  const r = weeklyVolumeByGroup([]);
  assert.deepEqual(r.groups.map((g) => g.groupe), PRIORITY_GROUPS);
  assert.ok(r.groups.every((g) => g.series === 0 && g.status === "sous" && g.priority));
  const r2 = weeklyVolumeByGroup([{ date: T0, type: "Lower A", exercices: [ex("Presse à cuisses (HSR)", 3)] }]);
  const quad = r2.groups.find((g) => g.groupe === "quadriceps");
  assert.equal(quad.series, 3);
  assert.equal(quad.status, null, "groupe non prioritaire : pas de statut de zone");
});

test("zoneStatus (zone 12-16 depuis le 10/12/2026) : 11 sous, 12 et 16 dans, 17 au-dessus", () => {
  assert.deepEqual(VOLUME_TARGET, { min: 12, max: 16 });
  assert.equal(zoneStatus(11), "sous");
  assert.equal(zoneStatus(12), "dans");
  assert.equal(zoneStatus(16), "dans");
  assert.equal(zoneStatus(17), "au-dessus");
});

test("Coach IA : volume_hebdo_series dans le résumé + consigne quand il y a des séries ; rien sinon", () => {
  const empty = { weight: [], sleep: [], training: [], knee: [], macros: [], notes: [], steps: [], targets: DEFAULT_TARGETS, foodLog: [], foodOverrides: {}, profile: "", journal: "", basketSchedule: { weekly: [], matchDates: [] }, weeklyPlan: [], energy: null, matchWeek: false };
  const training = [{ date: d(1), type: "Upper A", exercices: [ex("Développé incliné haltères", 3), ex("Rowing barre ou machine", 4)] }];
  const u = buildCoachPrompt({ ...empty, training, phase: "seche" }, "").user;
  const s = summaryOf(u);
  assert.deepEqual(s.volume_hebdo_series, { pecs: 3, epaules: 0, dos: 4, biceps: 2, triceps: 1.5 });
  assert.deepEqual(volumeForCoach(training), s.volume_hebdo_series);
  assert.match(u, /volume_hebdo_series.*zone cible 12-16 séries\/semaine pour pecs\/epaules \(prioritaires\), 8-12 pour dos, biceps, triceps, mollets et ischios\/fessiers.*8 et plus pour les quadriceps/);
  const u0 = buildCoachPrompt({ ...empty, phase: "seche" }, "").user;
  assert.ok(!u0.includes("volume_hebdo"), "aucune série : prompt sans ce champ ni cette consigne");
});

test("travail indirect (30/10/2026) : développés → triceps à ½, tirages du dos → biceps à ½", () => {
  assert.equal(indirectGroupOf({ nom: "Développé couché haltères" }), "triceps");
  assert.equal(indirectGroupOf({ nom: "Développé militaire haltères" }), "triceps");
  assert.equal(indirectGroupOf({ nom: "Tirage vertical prise neutre" }), "biceps");
  assert.equal(indirectGroupOf({ nom: "Rowing barre ou machine" }), "biceps");
  assert.equal(indirectGroupOf({ nom: "Face pull" }), null, "arrière d'épaule : pas de biceps");
  assert.equal(indirectGroupOf({ nom: "Écarté poulie basse" }), null, "isolation pecs : pas de triceps");
  const training = [{ date: T0, type: "Upper A", exercices: [
    ex("Développé incliné haltères", 3), ex("Développé militaire haltères", 2), ex("Extension triceps poulie haute", 3),
    ex("Tirage vertical prise neutre", 3), ex("Rowing barre ou machine", 3),
  ] }];
  const r = weeklyVolumeByGroup(training);
  const tri = r.groups.find((g) => g.groupe === "triceps");
  assert.deepEqual([tri.series, tri.direct, tri.indirect], [5.5, 3, 5]);
  const bi = r.groups.find((g) => g.groupe === "biceps");
  assert.deepEqual([bi.series, bi.direct, bi.indirect], [3, 0, 6], "biceps visibles même sans curl");
  // Les groupes d'origine gardent leurs séries directes.
  assert.equal(byG(r).dos, 6);
  assert.equal(byG(r).pecs, 3);
});

// ---- Repères pour chaque muscle (10/12/2026, docs/suivi-jeffrey/2026-12-10-semaine-et-reperes-muscles.md) ----

test("zones de Yoann : priorités 12-16, autres 8-12, quadriceps 8 et plus, coiffe / core / avant-bras sans zone", () => {
  assert.deepEqual(VOLUME_ZONES.pecs, { min: 12, max: 16 });
  assert.deepEqual(VOLUME_ZONES.epaules, { min: 12, max: 16 });
  for (const m of ["dos", "biceps", "triceps", "ischios-fessiers", "mollets"]) assert.deepEqual(VOLUME_ZONES[m], { min: 8, max: 12 }, m);
  assert.deepEqual(VOLUME_ZONES.quadriceps, { min: 8 });
  for (const m of ["coiffe", "core", "avant-bras", "ischios", "fessiers"]) assert.equal(VOLUME_ZONES[m], undefined, m);
});

test("muscleState : pas_assez sous min, top de min à max, beaucoup au-dessus ; sans plafond jamais beaucoup ; sans zone null", () => {
  const z = { min: 8, max: 12 };
  assert.deepEqual([7.5, 8, 12, 12.5].map((n) => muscleState(n, z)), ["pas_assez", "top", "top", "beaucoup"]);
  assert.equal(muscleState(40, { min: 8 }), "top");
  assert.equal(muscleState(3, { min: 8 }), "pas_assez");
  assert.equal(muscleState(5, null), null);
});

test("muscleVolume : tous les muscles à zone présents à 0, sans zone seulement s'ils ont des séries, ordre prioritaires d'abord", () => {
  const r = muscleVolume([]);
  assert.deepEqual(r.muscles.map((m) => m.muscle), ["pecs", "epaules", "dos", "biceps", "triceps", "quadriceps", "ischios-fessiers", "mollets"]);
  assert.ok(r.muscles.every((m) => m.series === 0 && m.etat === "pas_assez"));
  assert.deepEqual(r.muscles.filter((m) => m.prioritaire).map((m) => m.muscle), PRIORITY_GROUPS);
  const r2 = muscleVolume([{ date: T0, type: "Mobilité", exercices: [ex("Rotation externe épaule poulie basse", 2), ex("Core — Crunch machine", 2)] }]);
  const coiffe = r2.muscles.find((m) => m.muscle === "coiffe");
  assert.deepEqual([coiffe.series, coiffe.zone, coiffe.etat], [2, null, null], "compte seul, sans verdict");
  assert.ok(r2.muscles.find((m) => m.muscle === "core"));
});

test("muscleVolume : ischios, ischios-fessiers et fessiers additionnés ; volumeForCoach garde ses groupes d'origine", () => {
  const training = [{ date: T0, type: "Lower B", exercices: [ex("Hip thrust", 3), ex("Leg curl unilatéral", 3), ex("Soulevé de terre roumain", 3)] }];
  const m = muscleVolume(training).muscles.find((x) => x.muscle === "ischios-fessiers");
  assert.deepEqual([m.series, m.libelle, m.etat], [9, "Ischios / fessiers", "top"]);
  const coach = volumeForCoach(training);
  assert.equal(coach.fessiers, 3);
  assert.equal(coach.ischios, 3);
  assert.equal(coach["ischios-fessiers"], 3);
});

test("muscleVolume : l'escalade n'est jamais comptée en séries, seulement en séances (fenêtre de 7 jours)", () => {
  const training = [
    { date: T0, type: "Escalade", exercices: [] },
    { date: d(6), type: "Escalade", duration: 90, rpe: 7 },
    { date: d(7), type: "Escalade" },
  ];
  const r = muscleVolume(training);
  assert.equal(r.escalade_seances, 2);
  assert.equal(r.muscles.find((m) => m.muscle === "dos").series, 0);
});

test("semaine idéale sans match (gabarits actuels, HSR semaines 4-5) : tout est « top »", () => {
  const sess = (date, type) => ({ date, type, exercices: TEMPLATES[type].exos.map((x) => ({ nom: x.n, mode: x.mode, series: sets(exoSeriesCount(TEMPLATES[type], x, 4)) })) });
  const training = [sess(d(6), "Lower A"), sess(d(3), "Upper A"), sess(d(1), "Lower B"), sess(T0, "Upper B"), sess(d(5), "Mobilité"), sess(d(4), "Mobilité"), sess(d(2), "Mobilité")];
  const r = muscleVolume(training);
  const etat = Object.fromEntries(r.muscles.filter((m) => m.zone).map((m) => [m.muscle, m.etat]));
  assert.deepEqual(etat, { pecs: "top", epaules: "top", dos: "top", biceps: "top", triceps: "top", quadriceps: "top", "ischios-fessiers": "top", mollets: "top" });
});

test("volumeForBridge : forme envoyée à JEFFREY, sans la liste des exercices", () => {
  const v = volumeForBridge([{ date: T0, type: "Upper A", exercices: [ex("Développé incliné haltères", 4)] }]);
  assert.deepEqual(Object.keys(v), ["du", "au", "calcul", "muscles", "escalade_seances"]);
  assert.deepEqual(v.muscles[0], { muscle: "pecs", libelle: "Pectoraux", series: 4, zone: { min: 12, max: 16 }, etat: "pas_assez", prioritaire: true, travaille_hier: false });
  assert.ok(!("travaille_hier" in v.muscles.find((m) => m.muscle === "dos")), "seulement les muscles prioritaires");
  const hier = volumeForBridge([{ date: d(1), type: "Upper A", exercices: [ex("Élévations latérales poulie", 2), ex("Développé incliné haltères", 2, { series: sets(2, false) })] }]);
  assert.deepEqual(hier.muscles.filter((m) => m.prioritaire).map((m) => [m.muscle, m.travaille_hier]), [["pecs", false], ["epaules", true]], "séries cochées hier seulement");
});
