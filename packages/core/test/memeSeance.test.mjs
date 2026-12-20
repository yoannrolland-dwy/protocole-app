// Tendance hausse / stable / baisse : même type de séance, séries en commun (20/12/2026, demande de
// Yoann). Un exercice fait en 2 séries un jour et en 3 un autre ne doit plus fausser la flèche, ni
// l'annonce de JEFFREY, ni le plateau, ni le Coach. Données synthétiques.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { exerciseSessions, exerciseTrend, exoProgress, progressiveOverloadSuggestion, commonShapes } from "../src/training.js";
import { exerciseEnd, sessionReport, trendWithToday } from "../src/session/exerciseEnd.js";
import { newSessionDraft, logSet } from "../src/session/voiceSession.js";
import { fixClock, T0, d } from "./_helpers.mjs";

before(() => fixClock());
const NOM = "Élévations latérales poulie"; // Upper A : 2 séries, Upper B : 3 séries
const sets = (reps, poids = 10, leg = null) => reps.map((v) => ({ poids, val: v, fait: true, leg }));
const S = (daysAgo, type, reps, poids = 10) => ({ id: `s${daysAgo}`, date: d(daysAgo), type,
  exercices: [{ nom: NOM, mode: "reps", series: sets(reps, poids) }] });
const trend = (...tr) => exerciseTrend(exerciseSessions(tr, NOM)).key;

test("séries en commun : 1re contre 1re, 2e contre 2e, la série en plus ne compte pas", () => {
  const [a, b] = commonShapes({ series: sets([10, 10]) }, { series: sets([8, 8, 8]) });
  assert.equal(a.n, 2); assert.equal(b.n, 2);
  assert.equal(a.reps, 20); assert.equal(b.reps, 16);
});

test("2 séries puis 3 séries, même séance : mieux sur les séries en commun = hausse", () => {
  assert.equal(trend(S(7, "Upper A", [8, 8]), S(0, "Upper A", [10, 10, 10])), "up");
  assert.equal(trend(S(7, "Upper A", [10, 10]), S(0, "Upper A", [10, 10, 8])), "flat", "même chose sur les 2 premières : stable");
});

test("3 séries puis 2 séries, même séance : mieux sur les séries en commun = hausse", () => {
  assert.equal(trend(S(7, "Upper A", [8, 8, 8]), S(0, "Upper A", [10, 10])), "up");
  assert.equal(trend(S(7, "Upper A", [10, 10, 10]), S(0, "Upper A", [10, 10])), "flat", "une série de moins n'est pas une baisse");
});

test("baisse : jamais tirée d'une autre séance (fatigue différente)", () => {
  // Avant : Upper B à 3 × 12 servait de référence à deux Upper A à 2 × 10 → « baisse ».
  assert.equal(trend(S(14, "Upper B", [12, 12, 12]), S(7, "Upper A", [10, 10]), S(0, "Upper A", [10, 10])), "flat");
});

test("baisse confirmée dans la même séance, 3 séries puis 2, et 2 séries puis 3", () => {
  assert.equal(trend(S(14, "Upper A", [12, 12, 12]), S(7, "Upper A", [10, 10]), S(0, "Upper A", [10, 10])), "down");
  assert.equal(trend(S(14, "Upper A", [12, 12]), S(7, "Upper A", [10, 10, 10]), S(0, "Upper A", [10, 10, 10])), "down",
    "les 1re et 2e séries tombent vraiment de 12 à 10");
  assert.equal(trend(S(14, "Upper A", [12, 12]), S(7, "Upper A", [12, 11, 10]), S(0, "Upper A", [12, 11, 9])), "flat",
    "une rep de moins sur les 2 premières : pas une baisse");
});

test("la hausse compare à la dernière fois dans la même séance, pas à une autre", () => {
  // Upper B plus fort entre les deux, mais l'Upper A du jour progresse sur l'Upper A d'avant.
  assert.equal(trend(S(14, "Upper A", [10, 10]), S(7, "Upper B", [12, 12, 12]), S(0, "Upper A", [11, 11])), "up");
  assert.equal(trend(S(14, "Upper A", [12, 12]), S(7, "Upper B", [8, 8, 8]), S(0, "Upper A", [11, 11])), "flat");
});

test("jamais fait dans cette séance : comparé à la dernière fois ailleurs, hausse seulement", () => {
  assert.equal(trend(S(7, "Upper B", [10, 10, 10]), S(0, "Full Body", [11, 11])), "up");
  assert.equal(trend(S(14, "Upper B", [12, 12, 12]), S(7, "Upper B", [9, 9, 9]), S(0, "Full Body", [9, 9])), "flat",
    "pas de baisse sans deux séances de ce type");
  assert.equal(trend(S(7, "Upper B", [10, 10, 10]), S(0, "Full Body", [8, 8], 12)), "up", "plus lourd = hausse");
});

test("exercice unilatéral : séries en commun comptées jambe par jambe", () => {
  const uni = (daysAgo, g, dr) => ({ date: d(daysAgo), type: "Lower B",
    exercices: [{ nom: NOM, mode: "reps", perLeg: true, series: [...sets(g, 20, "G"), ...sets(dr, 20, "D")] }] });
  assert.equal(trend(uni(7, [10, 10, 10], [10, 10, 10]), uni(0, [11, 11], [11, 11])), "up");
  assert.equal(trend(uni(7, [10, 10], [10, 10]), uni(0, [10, 10, 8], [10, 10, 8])), "flat");
});

test("plateau : 2 séries meilleures que les 2 premières d'une séance à 3 séries = progrès", () => {
  const seq = (n) => [S(7 * n, "Upper A", [10, 10, 10]), ...Array.from({ length: n }, (_, i) => S(7 * (n - 1 - i), "Upper A", [11, 11]))];
  // Avant : 2 séries = format jamais vu, pas un progrès → « plateau depuis 4 séances » à tort.
  assert.equal(progressiveOverloadSuggestion(exerciseSessions(seq(3), NOM), NOM), null, "3 séances depuis le progrès");
  assert.equal(progressiveOverloadSuggestion(exerciseSessions(seq(4), NOM), NOM)?.sessions, 4, "puis 4 : plateau");
});

test("Coach IA : exoProgress suit la même règle (type de séance transmis)", () => {
  const tr = [S(14, "Upper B", [12, 12, 12]), S(7, "Upper A", [10, 10]), S(0, "Upper A", [10, 10])];
  assert.equal(exoProgress(tr)[0].tendance, "stable");
  assert.equal(exoProgress([S(7, "Upper A", [8, 8, 8]), S(0, "Upper A", [10, 10])])[0].tendance, "hausse");
});

test("JEFFREY : fin d'exercice et compte rendu comparés à la même séance, séries en commun", () => {
  const training = [S(14, "Upper B", [12, 12, 12]), S(7, "Upper A", [8, 8, 8])];
  const e = { nom: NOM, mode: "reps", series: sets([10, 10]) };
  assert.equal(trendWithToday(e, { training, date: T0, type: "Upper A" }), "hausse", "2 × 10 après 3 × 8 en Upper A");
  const r = exerciseEnd({ exos: [e], ei: 0, si: 1, training, date: T0, type: "Upper A", rand: () => 0 });
  assert.equal(r.tendance, "hausse");
  assert.match(r.phrase, /en hausse par rapport à la dernière fois/);
  assert.equal(sessionReport({ type: "Upper A", exos: [e], training, date: T0, rand: () => 0 }).hausse, 1);
  // Inverse : 3 séries aujourd'hui après 2 séries, en Upper B.
  const e3 = { nom: NOM, mode: "reps", series: sets([10, 10, 8]) };
  assert.equal(trendWithToday(e3, { training: [S(7, "Upper B", [9, 9])], date: T0, type: "Upper B" }), "hausse");
});

test("charge plus lourde sur la série en plus : hausse (charge d'abord)", () => {
  const tr = [S(7, "Upper A", [10, 10]),
    { date: d(0), type: "Upper A", exercices: [{ nom: NOM, mode: "reps", series: [...sets([10, 10]), ...sets([8], 12)] }] }];
  assert.equal(trend(...tr), "up");
});

test("plateau et flèche d'accord : une séance plus courte qui progresse ne fait pas oublier la 3e série", () => {
  const seq = [[10, 10, 10], [11, 11], [11, 11, 10], [11, 11, 11], [11, 11, 12]].map((r, i) => S(28 - i * 7, "Upper A", r));
  const hs = exerciseSessions(seq, NOM);
  assert.equal(exerciseTrend(hs).key, "up");
  assert.equal(progressiveOverloadSuggestion(hs, NOM), null, "la 3e série monte : pas un plateau");
});

test("Coach IA : la tendance lit tout l'historique, la liste reste sur la fenêtre", () => {
  const all = [S(28, "Upper A", [12, 12]), S(10, "Upper A", [10, 10]), S(7, "Upper B", [12, 12, 12]), S(0, "Upper A", [10, 10])];
  const window = all.slice(1);
  assert.equal(exoProgress(window)[0].tendance, "stable", "14 jours : deux Upper A seulement");
  const r = exoProgress(window, { history: all })[0];
  assert.equal(r.tendance, "baisse", "deux Upper A sous celui d'avant");
  assert.equal(r.series_max.length, 3, "séries listées : celles de la fenêtre");
});

test("voix : la fin d'exercice dite par JEFFREY compare au même type de séance", () => {
  const DI = "Développé incliné haltères"; // 1er exercice d'Upper A, 4 séries ; Full Body : 3
  const one = (daysAgo, type, reps) => ({ id: `v${daysAgo}`, date: d(daysAgo), type,
    exercices: [{ nom: DI, mode: "reps", series: sets(reps, 30) }] });
  const tr = [one(14, "Upper A", [8, 8, 8, 8]), one(7, "Full Body", [12, 12, 12])];
  const c = { training: tr, knee: [], now: Date.UTC(2026, 9, 4, 8), rand: () => 0 };
  let dr = newSessionDraft({ type: "Upper A", training: tr, hsrWeek: 9, date: T0, start: "07:00" });
  assert.equal(dr.exos[0].nom, DI);
  let r;
  for (let i = 0; i < dr.exos[0].series.length; i++) { r = logSet(dr, { reps: 10, kg: 30 }, c); dr = r.draft; }
  assert.equal(r.finExercice.tendance, "hausse", "4 × 10 après l'Upper A à 4 × 8");
  // Sans le type, la dernière fois serait la Full Body à 3 × 12 : « stable ».
  assert.equal(trendWithToday(dr.exos[0], { training: tr, date: T0 }), "stable");
});
