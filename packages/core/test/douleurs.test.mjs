// Douleurs du matin et séances adaptées (23/12/2026, docs/douleurs/2026-12-23-cadre.md). `log` écrit des
// matins d'AVANT la note sur 10 (1 un peu, 2 moyen, 3 fort) : ils doivent rester lisibles. La note, les
// soins et la Mobilité refaite (24/12/2026) sont dans soins.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { T0, d, at, fixClock, planFor, BS, kneeOk, kneeRed, session } from "./_helpers.mjs";
import { painState, activeZones, checkInDone, consultAdvice, avoidReason, painWords, PAIN_RULES, painTags } from "../src/douleurs.js";
import { buildSession, adaptationChanges, canRestore, restoreExercise, restoreRemoved, restoreAll, previewAdaptation, decide } from "../src/session/adaptation.js";
import { buildExercises, sessionRecord, substituteExercise, toggleSet, substitutionCandidates } from "../src/session/engine.js";
import { TEMPLATES } from "../src/session/templates.js";
import { catalogEntry } from "../src/session/exoCatalog.js";
import { newSessionDraft, finishCheck, logSet } from "../src/session/voiceSession.js";
import { exerciseSessions, exerciseTrend, exoProgress, progressiveOverloadSuggestion, recordToBeat, recentSessionsDetail } from "../src/training.js";
import { lastPerf, lastExerciseSets } from "../src/session/perf.js";
import { e1rmHistory } from "../src/strength.js";
import { recommendSessions } from "../src/recommender.js";
import { nextSessions } from "../src/nextSession.js";
import { skippedExercises, sessionLine } from "../src/coach/bridgeWeek.js";
import { briefInApp } from "../src/coach/brief.js";

fixClock();
const log = (zones, date = T0) => [{ date, zones }];
const open = (type, zones, training = []) => buildSession({ type, training, hsrWeek: 4, painLog: log(zones), date: T0 });
const names = (r) => r.exos.filter((e) => !e.soin).map((e) => e.nom);
const sets = (r, nom) => { const e = r.exos.find((x) => x.nom === nom); return e && (e.perLeg ? e.series.length / 2 : e.series.length); };
const LOGS = Object.keys(TEMPLATES).filter((t) => TEMPLATES[t].kind === "muscu");
const doAll = (exos) => exos.map((e) => ({ ...e, series: e.series.map((s) => ({ ...s, poids: s.poids === "" ? 40 : s.poids, val: s.val || 8, fait: true })) }));

test("sans douleur : séance identique, exercice par exercice, avec ou sans bilan", () => {
  for (const type of LOGS) {
    const ref = buildExercises({ type, training: [], hsrWeek: 4 });
    for (const painLog of [undefined, [], log({}), log({ dos: 3 }, d(5)).slice(0, 0)]) {
      const r = buildSession({ type, training: [], hsrWeek: 4, painLog, date: T0 });
      assert.deepEqual(r.exos, ref, type);
      assert.equal(r.adaptation, null);
    }
  }
});

test("chaque règle vise un exercice qui existe, chaque remplaçant aussi", () => {
  const tags = new Set([...LOGS.flatMap((t) => TEMPLATES[t].exos), catalogEntry("Presse à cuisses").ex].flatMap(painTags));
  for (const [zone, byLevel] of Object.entries(PAIN_RULES)) for (const [lvl, rules] of Object.entries(byLevel)) for (const [tag, r] of Object.entries(rules)) {
    assert.ok(tags.has(tag), `${zone} ${lvl} ${tag}`);
    if (r.par) assert.ok(catalogEntry(r.par), r.par);
    assert.ok(r.pourquoi || r.conseil, "toujours une raison");
  }
});

test("dos : un peu = squat et roumain à une série de moins, rien d'autre ne change", () => {
  const r = open("Lower A", { dos: 1 });
  assert.deepEqual(names(r), TEMPLATES["Lower A"].exos.map((e) => e.n));
  assert.equal(sets(r, "Squat sur sécurités"), 3);
  assert.equal(sets(r, "Soulevé de terre roumain"), 2);
  assert.equal(sets(r, "Mollets debout à la barre"), 3, "superset : autant de séries que le squat");
});

test("dos moyen et fort : ni squat ni roumain, le remplaçant garde sa prescription", () => {
  const m = open("Lower A", { dos: 2 });
  assert.ok(!names(m).includes("Squat sur sécurités") && !names(m).includes("Soulevé de terre roumain"));
  const presse = m.exos.find((e) => e.nom === "Presse à cuisses");
  assert.equal(presse.target, "8-10");
  assert.equal(presse.origine, "Squat sur sécurités");
  assert.equal(presse.series.length, 4);
  assert.equal(presse.series[0].poids, "", "jamais faite : pas de charge proposée");
  assert.equal(sets(m, "Hip thrust"), 3);
  assert.ok(names(m).includes("Mollets à la presse"));
  const f = open("Lower A", { dos: 3 });
  assert.equal(sets(f, "Presse à cuisses"), 3);
  assert.equal(sets(f, "Hip thrust"), 2);
  assert.equal(sets(f, "Mollets à la presse"), 3);
  // Lower C : le hip thrust y est déjà, le roumain est retiré, pas doublé.
  const c = open("Lower C", { dos: 2 });
  assert.equal(names(c).filter((n) => n === "Hip thrust").length, 1);
  assert.deepEqual(c.adaptation.retires.map((x) => x.nom), ["Soulevé de terre roumain"]);
});

test("dos fort + Upper A : tout reste, le rowing passe sur la machine à poitrine appuyée", () => {
  const r = open("Upper A", { dos: 3 });
  assert.deepEqual(names(r), TEMPLATES["Upper A"].exos.map((e) => (e.n === "Rowing barre ou machine" ? "Rowing machine à disques" : e.n)));
  assert.deepEqual(adaptationChanges(r.exos, r.adaptation).map((c) => c.exercice), ["Rowing barre ou machine", "Soins"]);
});

test("Achille : un peu = consigne seule, moyen = une série de moins, fort = tenue sans bouger", () => {
  const u = open("Lower B", { achille: 1 });
  assert.equal(sets(u, "Mollets debout à la barre"), 4);
  assert.match(u.exos.find((e) => e.nom === "Mollets debout à la barre").conseil, /lents/i);
  assert.ok(!u.exos.some((e) => e.adapte));
  assert.equal(sets(open("Lower B", { achille: 2 }), "Mollets debout à la barre"), 3);
  const f = open("Lower B", { achille: 3 }).exos.find((e) => e.nom === "Iso mollets debout");
  assert.equal(f.series.length, 5);
  assert.equal(f.mode, "temps");
  assert.equal(f.series[0].val, 30);
  assert.deepEqual(open("Basket", { achille: 2 }).adaptation.retires.map((x) => x.nom), ["Montée en charge : sauts"]);
});

test("coude : moyen = tirages et curl à une série de moins, fort = deux séries et pas de curl", () => {
  const m = open("Upper B", { coude: 2 });
  assert.equal(sets(m, "Tirage vertical prise neutre"), 3);
  assert.equal(sets(m, "Curl marteau (prise neutre)"), 2);
  const f = open("Upper B", { coude: 3 });
  assert.equal(sets(f, "Tirage vertical prise neutre"), 2);
  assert.ok(!names(f).includes("Curl marteau (prise neutre)"));
  assert.equal(names(f).length, TEMPLATES["Upper B"].exos.length - 1);
});

test("plusieurs douleurs : le plus prudent gagne, les baisses ne s'additionnent pas", () => {
  const r = open("Lower A", { dos: 3, achille: 3 });
  assert.ok(!names(r).includes("Mollets à la presse"));
  assert.ok(names(r).includes("Iso mollets debout"));
  assert.equal(sets(open("Lower A", { dos: 1, achille: 2 }), "Mollets debout à la barre"), 3);
  const up = open("Upper A", { dos: 3, coude: 3 });
  assert.equal(sets(up, "Rowing machine à disques"), 2);
  // Un remplaçant refusé par une autre zone : l'exercice est retiré.
  const mollets = TEMPLATES["Lower B"].exos.find((e) => e.n === "Mollets debout à la barre");
  assert.equal(decide(mollets, 4, [{ zone: "dos", niveau: 2 }, { zone: "achille", niveau: 3 }]).nom, "Iso mollets debout");
});

test("aucune séance n'est jamais vidée, quel que soit le cumul", () => {
  for (const type of LOGS.filter((t) => t !== "Mobilité")) for (const dos of [0, 1, 2, 3]) for (const achille of [0, 1, 2, 3]) for (const coude of [0, 1, 2, 3]) {
    const r = open(type, { dos, achille, coude });
    assert.ok(names(r).length >= TEMPLATES[type].exos.length - 3, `${type} ${dos}${achille}${coude}`);
    assert.ok(r.exos.every((e) => e.series.length > 0), type);
    assert.equal(new Set(r.exos.map((e) => e.nom)).size, r.exos.length, `doublon ${type} ${dos}${achille}${coude}`);
  }
});

test("bilan pas rempli : le niveau de la veille compte un jour de plus, puis s'efface", () => {
  assert.equal(painState(log({ dos: 2 }, d(1)), T0).levels.dos, 2);
  assert.equal(painState(log({ dos: 2 }, d(1)), T0).reporte, true);
  assert.equal(painState(log({ dos: 2 }, d(2)), T0).levels.dos, 0);
  assert.equal(painState([...log({ dos: 2 }, d(1)), ...log({})], T0).levels.dos, 0);
  assert.equal(checkInDone(log({}), T0), true);
  assert.equal(checkInDone(log({}, d(1)), T0), false);
  assert.equal(painState([{ date: T0, zones: { dos: 9 } }], T0).levels.dos, 0, "valeur illisible ignorée");
});

test("reprise : une série de moins à la première séance après un jour fort, puis normal", () => {
  const p = [...log({ dos: 3 }, d(2)), ...log({}, d(1)), ...log({})];
  const r = buildSession({ type: "Lower A", training: [], hsrWeek: 4, painLog: p, date: T0 });
  assert.equal(sets(r, "Squat sur sécurités"), 3);
  assert.match(r.exos.find((e) => e.nom === "Squat sur sécurités").adapte.raison, /reprise/);
  const squat = { nom: "Squat sur sécurités", mode: "reps", series: [{ poids: 60, val: 5, fait: true }] };
  assert.deepEqual(painState(p, T0, { training: [session(d(1), "Lower A", [squat])] }).reprise, []);
  assert.deepEqual(painState([...log({ dos: 2 }, d(2)), ...log({})], T0).reprise, [], "seulement après un jour fort");
});

test("refus : un exercice, un exercice retiré, ou toute la séance", () => {
  const ref = buildExercises({ type: "Lower C", training: [], hsrWeek: 4 });
  const r = open("Lower C", { dos: 3 });
  const i = r.exos.findIndex((e) => e.nom === "Presse à cuisses");
  assert.deepEqual(restoreExercise(r.exos, i)[i], ref.find((e) => e.nom === "Squat sur sécurités"));
  const one = restoreRemoved(r.exos, r.adaptation, "Soulevé de terre roumain");
  assert.equal(one.exos.findIndex((e) => e.nom === "Soulevé de terre roumain"), ref.findIndex((e) => e.nom === "Soulevé de terre roumain"));
  assert.equal(one.adaptation.retires.length, 0);
  assert.deepEqual(restoreAll(r.exos, r.adaptation).exos, ref);
  // Une série cochée : l'exercice adapté reste.
  const started = toggleSet(r.exos, i, 0);
  assert.equal(canRestore(started[i]), false);
  assert.ok(restoreAll(started, r.adaptation).exos.some((e) => e.nom === "Presse à cuisses"));
  // « Remplacer » par l'exercice d'origine rend l'exercice prévu, avec sa prescription.
  const orig = substitutionCandidates(r.exos[i], TEMPLATES["Lower C"]).find((c) => c.isOriginal);
  assert.equal(substituteExercise(r.exos, i, orig)[i].target, "4-6");
  // Tout refusé : l'enregistrement est celui d'une séance normale.
  const all = restoreAll(r.exos, r.adaptation);
  const rec = sessionRecord({ id: "x", date: T0, type: "Lower C", start: "08:00", exos: all.exos, adaptation: all.adaptation });
  assert.ok(!("adapte" in rec) && rec.exercices.every((e) => !("adapte" in e)));
});

test("enregistrement et réouverture : marque gardée, retiré reste retiré, soin pas fait oublié", () => {
  const r = open("Lower C", { dos: 3 });
  const exos = r.exos.map((e) => (e.soin ? e : doAll([e])[0]));
  const rec = sessionRecord({ id: "x", date: T0, type: "Lower C", start: "08:00", exos, adaptation: r.adaptation });
  assert.deepEqual(rec.adapte, { zones: ["dos"], retires: ["Soulevé de terre roumain"] });
  assert.deepEqual(rec.exercices.find((e) => e.nom === "Presse à cuisses").adapte, ["dos"]);
  assert.ok(!rec.exercices.some((e) => e.nom === "Chat-vache"));
  const again = buildSession({ type: "Lower C", training: [rec], hsrWeek: 4, initial: rec, painLog: log({ dos: 3 }), date: T0 });
  assert.deepEqual(again.exos.map((e) => e.nom), rec.exercices.map((e) => e.nom));
  assert.equal(again.exos.find((e) => e.nom === "Presse à cuisses").target, "8-10");
  assert.deepEqual(sessionRecord({ id: "x", date: T0, type: "Lower C", start: "08:00", exos: again.exos, adaptation: again.adaptation }), rec);
  // Séance normale rouverte un jour de douleur : jamais réadaptée.
  const plain = sessionRecord({ id: "y", date: T0, type: "Lower C", start: "08:00", exos: doAll(buildExercises({ type: "Lower C", hsrWeek: 4 })) });
  assert.ok(buildSession({ type: "Lower C", hsrWeek: 4, initial: plain, painLog: log({ dos: 3 }), date: T0 }).exos.every((e) => !e.adapte));
});

const hip = (poids, n, extra = {}) => ({ nom: "Hip thrust", mode: "reps", series: Array.from({ length: n }, () => ({ poids, val: 9, fait: true })), ...extra });
test("historique : une séance adaptée ne change ni tendance, ni plateau, ni force, ni dernière fois", () => {
  const normal = [session(d(20), "Lower B", [hip(100, 3)]), session(d(13), "Lower B", [hip(105, 3)])];
  const adapted = [...normal, session(d(6), "Lower B", [hip(60, 2, { adapte: ["dos"] })]), session(d(2), "Lower B", [hip(60, 2, { adapte: ["dos"] })])];
  assert.deepEqual(exerciseSessions(adapted, "Hip thrust"), exerciseSessions(normal, "Hip thrust"));
  assert.equal(exerciseTrend(exerciseSessions(adapted, "Hip thrust")).key, "up");
  assert.equal(progressiveOverloadSuggestion(exerciseSessions(adapted, "Hip thrust"), "Hip thrust"), null);
  assert.deepEqual(exoProgress(adapted), exoProgress(normal));
  assert.deepEqual(e1rmHistory(adapted), e1rmHistory(normal));
  assert.equal(lastPerf(adapted, "Hip thrust").poids, 105);
  assert.equal(lastExerciseSets(adapted, "Hip thrust").length, 3);
  assert.equal(lastPerf(adapted, "Hip thrust", { adapted: true }).poids, 60, "nouvelle séance adaptée : la plus récente");
  assert.equal(lastPerf(adapted.slice(2), "Hip thrust").poids, 60, "jamais faite autrement : mieux que rien");
  assert.equal(recentSessionsDetail(adapted, "Hip thrust").length, 4, "toujours visible dans l'historique");
  // Un vrai record compte, même un jour adapté.
  assert.equal(recordToBeat([...adapted, session(d(1), "Lower B", [hip(120, 2, { adapte: ["dos"] })])], "Hip thrust").poids, 120);
});

test("JEFFREY : séance démarrée à la voix adaptée pareil, pas de tendance, marque enregistrée", () => {
  const draft = newSessionDraft({ type: "Upper B", training: [], hsrWeek: 4, date: T0, start: "08:00", painLog: log({ coude: 3 }) });
  const screen = open("Upper B", { coude: 3 });
  assert.deepEqual(draft.exos, screen.exos);
  assert.deepEqual(draft.adaptation, screen.adaptation);
  assert.ok(!("adaptation" in newSessionDraft({ type: "Upper B", training: [], hsrWeek: 4, date: T0, start: "08:00" })));
  let cur = draft;
  for (let k = 0; k < 2; k++) {
    const r = logSet(cur, { exercice: "tirage vertical", reps: 8, kg: 60 }, { training: [], knee: [] });
    assert.ok(r.ok, r.raison);
    assert.ok(!r.finExercice, "exercice adapté : pas de tendance annoncée");
    cur = r.draft;
  }
  const fin = finishCheck(cur, {}, { nowMs: at(T0, 9).getTime() });
  assert.deepEqual(fin.record.adapte, { zones: ["coude"], retires: ["Curl marteau (prise neutre)"] });
});

test("pont : un exercice retiré pour une douleur n'est pas « sauté »", () => {
  const r = open("Upper B", { coude: 3 });
  const rec = sessionRecord({ id: "x", date: T0, type: "Upper B", start: "08:00", exos: doAll(r.exos), adaptation: r.adaptation });
  assert.deepEqual(skippedExercises(rec), []);
  assert.deepEqual(sessionLine(rec).adaptee_douleur, { zones: ["coude"], retires: ["Curl marteau (prise neutre)"] });
  assert.deepEqual(skippedExercises({ ...rec, adapte: undefined }), ["Curl marteau (prise neutre)"]);
});

test("recommandeur : déconseille seulement basket (dos, Achille) et escalade (coude), jamais Upper ni Lower", () => {
  const base = { training: [], knee: kneeOk(), sleep: [], targets: {}, asOf: T0, limit: Infinity };
  const ref = recommendSessions(base);
  assert.deepEqual(recommendSessions({ ...base, painLog: [] }), ref);
  assert.deepEqual(recommendSessions({ ...base, painLog: log({}) }), ref);
  assert.deepEqual(recommendSessions({ ...base, painLog: log({ dos: 2, achille: 2, coude: 2 }) }), ref);
  const avoided = (zones) => recommendSessions({ ...base, painLog: log(zones) }).avoid.map((a) => a.type);
  assert.deepEqual(avoided({ dos: 3 }), ["Basket"]);
  assert.deepEqual(avoided({ achille: 3 }), ["Basket"]);
  assert.deepEqual(avoided({ coude: 3 }), ["Escalade"]);
  // Le genou garde ses règles et sa raison.
  const red = { ...base, knee: kneeRed() };
  assert.deepEqual(recommendSessions({ ...red, painLog: log({ dos: 3 }) }), recommendSessions(red));
});

test("prochaine séance : adaptation dans un champ à part, types et raisons inchangés", () => {
  const args = { now: at(d(2), 8), base: { training: [], knee: kneeOk(d(2)), sleep: [], targets: {}, basketSchedule: BS }, planFor };
  const ref = nextSessions(args);
  assert.deepEqual(nextSessions({ ...args, base: { ...args.base, painLog: log({}, d(2)) } }), ref);
  const r = nextSessions({ ...args, base: { ...args.base, painLog: log({ dos: 2 }, d(2)) } });
  const strip = (day) => day.suggestions.map(({ type, score, reason }) => ({ type, score, reason }));
  assert.deepEqual(strip(r.today), strip(ref.today));
  assert.equal(r.today.douleurs, "Dos moyen");
  assert.ok(r.today.suggestions.some((s) => s.adaptation?.resume.startsWith("Séance adaptée (Dos moyen, genou")));
  assert.match(previewAdaptation("Lower A", painState(log({ dos: 3 }), T0)).resume, /Presse à cuisses à la place de Squat sur sécurités/);
  assert.equal(previewAdaptation("Upper A", painState(log({ achille: 2 }), T0)).resume, "Séance adaptée (Achille moyen) : environ 10 minutes de soin pour le tendon d'Achille en fin de séance.");
  assert.match(previewAdaptation("Escalade", painState(log({ coude: 2 }), T0)).resume, /voies faciles/);
});

test("consulter : fort trois matins de suite, ou douleur notée depuis plus de trois semaines", () => {
  const strong = [2, 1, 0].flatMap((n) => log({ dos: 3 }, d(n)));
  assert.equal(consultAdvice(strong, T0)[0].raison, "fort");
  assert.deepEqual(consultAdvice(strong.slice(1), T0), []);
  assert.equal(consultAdvice([23, 16, 9, 2].flatMap((n) => log({ coude: 1 }, d(n))), T0)[0].raison, "longue");
  assert.deepEqual(consultAdvice([16, 9, 2].flatMap((n) => log({ coude: 1 }, d(n))), T0), []);
});

test("mots et ordre : la plus douloureuse d'abord", () => {
  const s = painState(log({ dos: 1, coude: 3 }), T0);
  assert.deepEqual(activeZones(s).map((z) => z.zone), ["coude", "dos"]);
  assert.equal(painWords(s), "Coude fort, dos un peu");
  assert.equal(avoidReason(null, "Basket"), null);
});

test("brief : attend le bilan à l'écran, inchangé pour la voix", () => {
  const args = { now: at(T0, 7), today: T0, knee: kneeOk() };
  assert.equal(briefInApp(args), "brief");
  assert.equal(briefInApp({ ...args, checkDone: false }), "wait");
  assert.equal(briefInApp({ ...args, checkDone: true }), "brief");
});

const retired = (r) => r.adaptation.retires.map((x) => x.nom);
test("refus un par un, dans n'importe quel ordre : l'ordre du gabarit est retrouvé", () => {
  for (const [type, zones] of [["Lower C", { dos: 3 }], ["Upper B", { coude: 3 }]]) {
    for (const reverse of [false, true]) {
      let { exos, adaptation } = open(type, zones);
      const list = retired({ adaptation });
      for (const nom of reverse ? list.reverse() : list) ({ exos, adaptation } = restoreRemoved(exos, adaptation, nom));
      assert.deepEqual(exos.filter((e) => !e.soin).map((e) => e.adapte?.prevu?.nom ?? e.nom), TEMPLATES[type].exos.map((e) => e.n), `${type} ${reverse}`);
      assert.equal(adaptation.retires.length, 0);
    }
  }
});
