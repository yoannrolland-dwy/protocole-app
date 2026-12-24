// Note des douleurs sur 10, soins de fin de séance et Mobilité refaite (24/12/2026,
// docs/douleurs/2026-12-24-proposition-soins.md). Données inventées.
import test from "node:test";
import assert from "node:assert/strict";
import { T0, d, fixClock, kneeOk, session } from "./_helpers.mjs";
import { upsert } from "../src/dateUtils.js";
import { painState, painEntry, zoneOf, levelOf, painWords, activeZones, consultAdvice } from "../src/douleurs.js";
import { buildSession, restoreAll, adaptationChanges, changeWords } from "../src/session/adaptation.js";
import { careBlock, carePlan, careLevel, careDose, careZones, mobilityPlan, planMinutes, minutesOf } from "../src/session/soins.js";
import { buildExercises, substituteExercise, sessionRecord, showsWeight, currentSet } from "../src/session/engine.js";
import { newSessionDraft, logSet } from "../src/session/voiceSession.js";
import { TEMPLATES } from "../src/session/templates.js";
import { catalogEntry } from "../src/session/exoCatalog.js";
import { exerciseSessions, exoProgress } from "../src/training.js";
import { lastPerf } from "../src/session/perf.js";
import { e1rmHistory } from "../src/strength.js";
import { heavyPullDoneOn } from "../src/recommender.js";
import { nextSessions } from "../src/nextSession.js";
import { sessionLine } from "../src/coach/bridgeWeek.js";

fixClock();
const day = (notes, date = T0) => painEntry(date, notes);
const knee = (pain, baseline = true, date = T0) => [{ date, pain, baseline }];
const state = (notes, opt = {}) => painState([...(opt.avant || []), day(notes)], T0, opt);
const open = (type, notes, opt = {}) => buildSession({ type, training: [], hsrWeek: 4, painLog: [...(opt.avant || []), day(notes)], date: T0, ...opt });
const care = (r) => r.exos.filter((e) => e.soin).map((e) => `${e.nom} ${e.scheme}`);
const doAll = (exos) => exos.map((e) => ({ ...e, series: e.series.map((s) => ({ ...s, poids: s.poids === "" ? 10 : s.poids, val: s.val || 8, fait: true })) }));
const soinDone = (date, nom, zone, extra = {}) => session(date, "Upper A", [{ nom, soin: zone, mode: "reps", series: [{ poids: 10, val: 12, fait: true }], ...extra }]);

/* ---- La note ---- */
test("note : paliers 1-3, 4-6, 7-10 ; un ancien niveau n'est jamais lu comme une note", () => {
  assert.deepEqual([0, 1, 3, 4, 6, 7, 10].map(levelOf), [0, 1, 1, 2, 2, 3, 3]);
  assert.deepEqual(day({ dos: 5, coude: 0 }), { date: T0, zones: { dos: 2 }, notes: { dos: 5 } });
  assert.deepEqual(zoneOf(day({ dos: 2 }), "dos"), { niveau: 1, note: 2 });
  assert.deepEqual(zoneOf({ date: T0, zones: { dos: 2 } }, "dos"), { niveau: 2, note: null }, "ancien « moyen » : pas de chiffre");
  assert.equal(painWords(state({ dos: 5, coude: 2 })), "Dos 5/10, coude 2/10");
  assert.equal(painWords(painState([{ date: T0, zones: { dos: 2 } }], T0)), "Dos moyen");
  assert.deepEqual(activeZones(state({ dos: 4, achille: 6 })).map((z) => z.zone), ["achille", "dos"], "même palier : la note range");
});

test("bilan corrigé : une note remise à 0 disparaît, un ancien mot pas renoté reste un mot", () => {
  const log = upsert([day({ dos: 5 })], day({}));
  assert.equal(painState(log, T0).levels.dos, 0);
  assert.equal(painState(log, T0).notes.dos, 0);
  assert.deepEqual(painEntry(T0, { coude: 4 }, { date: T0, zones: { dos: 2, coude: 1 } }), { date: T0, zones: { dos: 2, coude: 2 }, notes: { coude: 4 } });
});

test("consulter : trois matins à 7 ou plus, anciens et nouveaux matins mélangés", () => {
  assert.equal(consultAdvice([{ date: d(2), zones: { dos: 3 } }, day({ dos: 7 }, d(1)), day({ dos: 8 })], T0)[0].raison, "fort");
  assert.deepEqual(consultAdvice([day({ dos: 3 }, d(2)), day({ dos: 7 }, d(1)), day({ dos: 8 })], T0), [], "3/10 n'est pas « fort »");
});

/* ---- Les 10 minutes ---- */
test("soins : le tableau validé, zone reposée puis zone travaillée", () => {
  const LEV = "Levée de jambe tendue, allongé 2 × 8", REXT = "Rotation externe épaule poulie basse 2 × 12";
  const cas = [
    ["Upper A", { dos: 2 }, [LEV, "Bird dog 2 × 10", "Gainage latéral 4 × 20 s", "Extension au banc à lombaires 2 × 12"]],
    ["Lower A", { dos: 2 }, ["Chat-vache 1 × 10", LEV, "Bird dog 2 × 10", "Gainage latéral 4 × 20 s", "Pont fessier 2 × 12"]],
    ["Upper A", { dos: 5 }, ["Chat-vache 1 × 10", LEV, "Bird dog 2 × 10", "Gainage latéral 4 × 20 s", "Pont fessier 2 × 12"]],
    ["Upper A", { dos: 9 }, ["Repos jambes sur un banc 1 × 2 min", "Chat-vache 2 × 10", LEV, "Bird dog 2 × 10", "Essuie-glaces de hanches 2 × 10"]],
    ["Upper B", { achille: 3 }, ["Mollets debout sur une jambe 3 × 12"]],
    ["Upper B", { achille: 4 }, ["Iso mollets debout 3 × 30 s", "Mollets assis (machine) 3 × 12"]],
    ["Upper B", { achille: 7 }, ["Iso mollets debout 5 × 30 s", "Pont fessier 2 × 12"]],
    ["Lower B", { achille: 5 }, ["Cheville : genou au mur 2 × 10", "Équilibre sur une jambe 3 × 30 s", "Pont fessier 2 × 12"]],
    ["Lower B", { achille: 8 }, ["Équilibre sur une jambe 2 × 30 s", "Pont fessier 2 × 12", "Machine à abducteurs (poulie) 3 × 12"]],
    ["Lower C", { coude: 1 }, ["Curl marteau, descente lente 3 × 10", REXT]],
    ["Lower C", { coude: 5 }, ["Iso flexion coude prise marteau + supination 5 × 30 s", REXT]],
    ["Lower C", { coude: 7 }, ["Iso flexion coude prise marteau + supination 4 × 30 s", REXT]],
    ["Upper A", { coude: 5 }, [REXT, "Anges au mur 2 × 10", "Rotation thoracique à quatre pattes 2 × 8", "Grands cercles de bras 2 × 10"]],
  ];
  for (const [type, notes, attendu] of cas) assert.deepEqual(care(open(type, notes)), attendu, `${type} ${JSON.stringify(notes)}`);
  const g = (type, k) => care(buildSession({ type, training: [], hsrWeek: 4, knee: k, date: T0 }));
  assert.deepEqual(g("Upper A", knee(3)), ["Iso leg extension unilatérale @60° (genou) 5 × 45 s", "Pont fessier 1 × 12"], "genou seul, sans bilan des autres zones");
  assert.deepEqual(g("Upper A", knee(3, false)), ["Machine à abducteurs (poulie) 3 × 12", "Pont fessier 2 × 12", LEV], "pas revenu à sa base");
  assert.deepEqual(g("Lower A", knee(3)), g("Upper A", knee(3, false)));
  assert.deepEqual(g("Upper A", knee(0)), []);
});

test("soins : à la fin, pas en option, retirables, jamais après Basket ni sans douleur", () => {
  const r = open("Upper A", { dos: 5 });
  const n = TEMPLATES["Upper A"].exos.length;
  assert.ok(r.exos.slice(n).every((e) => e.soin === "dos" && !e.opt && e.added && e.zone === "soins"));
  assert.ok(r.exos.slice(0, n).every((e) => !e.soin));
  assert.deepEqual(care(open("Basket", { dos: 5 })), []);
  assert.deepEqual(care(open("Upper A", {})), []);
  assert.equal(open("Upper A", {}).adaptation, null);
  assert.equal(adaptationChanges(r.exos, r.adaptation).map(changeWords).at(-1), "environ 10 minutes de soin pour le dos en fin de séance");
  // La voix ne dit pas « séance finie » avant les soins.
  const fini = r.exos.map((e) => (e.soin ? e : doAll([e])[0]));
  assert.equal(currentSet(fini).nom, "Chat-vache");
  assert.ok(restoreAll(r.exos, r.adaptation).exos.every((e) => !e.soin));
});

test("soins : deux zones au plus, la plus douloureuse d'abord, à égalité celle que rien n'a travaillée", () => {
  const r = carePlan(state({ dos: 4, achille: 6, coude: 5 }), { type: "Upper A" });
  assert.deepEqual(r.zones.map((z) => z.zone), ["achille", "coude"]);
  assert.deepEqual(r.attente.map((z) => z.zone), ["dos"]);
  assert.deepEqual(r.list.map(([k, s]) => [k, s]), [["isoMollets", 3], ["epaule", 2]]);
  assert.equal(careZones(state({ dos: 5, coude: 5 }), { type: "Lower A" })[0].zone, "coude");
  assert.equal(careZones(state({ dos: 5, coude: 5 }), { type: "Upper A" })[0].zone, "dos");
  const g = painState([day({ dos: 4 })], T0, { knee: knee(6) });
  assert.deepEqual(careZones(g, { type: "Upper A" }).map((z) => z.zone), ["genou", "dos"]);
});

test("soins : une fois par jour, seulement si une série a été cochée", () => {
  const done = [soinDone(T0, "Chat-vache", "dos")];
  assert.deepEqual(care(open("Upper A", { dos: 5 }, { training: done })), []);
  const pasFait = [session(T0, "Upper B", [{ nom: "Chat-vache", soin: "dos", series: [{ poids: 0, val: 10, fait: false }] }])];
  assert.ok(care(open("Upper A", { dos: 5 }, { training: pasFait })).length);
  assert.ok(care(open("Upper A", { dos: 5 }, { training: [soinDone(d(1), "Chat-vache", "dos")] })).length);
});

test("soins : une autre séance du jour compte aussi comme « zone travaillée »", () => {
  const t = [session(T0, "Basket", []), session(T0, "Escalade", [])];
  assert.equal(careZones(state({ achille: 5 }), { type: "Upper A", training: t })[0].travaillee, true);
  assert.equal(careZones(state({ coude: 5 }), { type: "Lower A", training: t })[0].travaillee, true);
});

test("Achille et coude : exercices chargés un jour sur deux, tenues sinon", () => {
  const hier = (type) => ({ training: [session(d(1), type, [])] });
  assert.equal(care(open("Upper A", { achille: 2 }, hier("Lower A")))[0], "Iso mollets debout 5 × 30 s");
  assert.equal(care(open("Upper A", { achille: 2 }, hier("Upper B")))[0], "Mollets debout sur une jambe 3 × 12");
  assert.equal(care(open("Lower A", { coude: 2 }, hier("Escalade")))[0], "Iso flexion coude prise marteau + supination 5 × 30 s");
  assert.equal(care(open("Upper A", { achille: 2 }, { training: [soinDone(d(1), "Mollets debout sur une jambe", "achille")] }))[0], "Iso mollets debout 5 × 30 s");
  const basket = { basketSchedule: { weekly: [], matchDates: [T0] } };
  assert.ok(!care(open("Upper A", { achille: 5 }, basket)).some((n) => n.startsWith("Mollets")));
});

/* ---- Évolution ---- */
test("palier : hausse tout de suite, baisse au deuxième matin de suite", () => {
  const lvl = (...l) => { // du plus ancien au jour même
    const log = l.map((n, i) => (n == null ? null : day({ dos: n }, d(l.length - 1 - i)))).filter(Boolean);
    const s = painState(log, T0);
    return careLevel(s, "dos", s.levels.dos);
  };
  assert.equal(lvl(2, 5), 2);
  assert.equal(lvl(5, 2), 2, "premier matin plus bas : on ne monte pas encore la charge");
  assert.equal(lvl(5, 2, 2), 1);
  assert.equal(lvl(8, 5, 2), 2);
  assert.equal(lvl(5, null, 2), 2, "matin manquant : le dernier bilan compte");
  assert.equal(lvl(0, 2), 1);
  // La séance, elle, suit la note du jour.
  assert.equal(painState([day({ dos: 5 }, d(1)), day({ dos: 2 })], T0).levels.dos, 1);
});

test("dose : deux soins sans hausse, un cran ; +2 points le lendemain, le cran d'avant ; note manquante, rien", () => {
  const dose = (notes, soins) => {
    const s = painState(notes.map((n, i) => (n == null ? null : day({ dos: n }, d(notes.length - 1 - i)))).filter(Boolean), T0);
    return careDose(s, "dos", "Bird dog", soins.map((n) => soinDone(d(n), "Bird dog", "dos")));
  };
  assert.equal(dose([4, 4, 4, 4], [3]).cran, 0);
  assert.equal(dose([4, 4, 4, 4], [3, 2]).cran, 1);
  assert.equal(dose([4, 4, 4, 4, 4, 4, 4, 4, 4], [8, 7, 6, 5, 4, 3, 2, 1]).cran, 2, "deux crans au plus");
  assert.equal(dose([4, 4, 4, 6], [3, 2, 1]).cran, 0);
  assert.equal(dose([4, 4, 4, 5], [3, 1]).cran, 0, "un point de plus : pas un soin sans hausse");
  assert.equal(dose([4, null, 4, 4], [3, 2]).cran, 0);
  const avant = [d(3), d(2), d(1)].map((x) => day({ dos: 4 }, x));
  const training = [3, 2].flatMap((n) => [{ ...soinDone(d(n), "Bird dog", "dos"), exercices: ["Bird dog", "Gainage latéral"].map((nom) => ({ nom, soin: "dos", series: [{ poids: 0, val: 10, fait: true }] })) }]);
  const r = open("Upper A", { dos: 4 }, { avant, training });
  assert.ok(care(r).includes("Bird dog 2 × 12") && care(r).includes("Gainage latéral 4 × 25 s"));
  assert.equal(r.exos.find((e) => e.nom === "Gainage latéral").series[0].val, 25, "la série proposée suit la dose, pas la dernière fois");
  assert.ok(care(open("Upper A", { dos: 8 }, { avant, training })).includes("Bird dog 2 × 10"), "7 ou plus : dose de base");
});

test("retour du squat après un jour à 7 ou plus : une série de moins et 80 % de la dernière séance normale", () => {
  const squat = (poids, extra = {}) => ({ nom: "Squat sur sécurités", mode: "reps", series: Array.from({ length: 4 }, () => ({ poids, val: 5, fait: true })), ...extra });
  const base = [session(d(9), "Lower B", [squat(100)])];
  const avant = [day({ dos: 8 }, d(4)), day({ dos: 3 }, d(3)), day({ dos: 3 }, d(2)), day({ dos: 3 }, d(1))];
  const s1 = open("Lower B", { dos: 3 }, { avant, training: base }).exos.find((e) => e.nom === "Squat sur sécurités");
  assert.deepEqual(s1.series.map((x) => x.poids), [80, 80, 80], "note de 1 à 3 : les deux règles ensemble, une seule série de moins");
  const calme = [day({ dos: 8 }, d(4)), day({}, d(3)), day({}, d(2)), day({}, d(1))];
  const s2 = open("Lower B", {}, { avant: calme, training: base }).exos.find((e) => e.nom === "Squat sur sécurités");
  assert.deepEqual(s2.series.map((x) => x.poids), [80, 80, 80]);
  const repris = [...base, session(d(2), "Lower B", [squat(80, { adapte: ["dos"] })])];
  assert.ok(!open("Lower B", {}, { avant: calme, training: repris }).exos[0].adapte, "pas de hausse le lendemain : charge normale");
  const hausse = [day({ dos: 8 }, d(4)), day({}, d(3)), day({}, d(2)), day({ dos: 3 }, d(1))];
  assert.equal(open("Lower B", {}, { avant: hausse, training: repris }).exos[0].series[0].poids, 80, "hausse : encore en douceur");
});

/* ---- Historique ---- */
test("soin enregistré : marque gardée, réouverture stable, hors tendance et force, charge séparée", () => {
  const r = open("Upper A", { achille: 8 });
  const rec = sessionRecord({ id: "x", date: T0, type: "Upper A", start: "08:00", exos: doAll(r.exos), adaptation: r.adaptation });
  assert.deepEqual(rec.exercices.filter((e) => e.soin).map((e) => [e.nom, e.soin]), [["Iso mollets debout", "achille"], ["Pont fessier", "achille"]]);
  const again = buildSession({ type: "Upper A", training: [rec], hsrWeek: 4, initial: rec, painLog: [day({ achille: 8 })], date: T0 });
  assert.deepEqual(sessionRecord({ id: "x", date: T0, type: "Upper A", start: "08:00", exos: again.exos, adaptation: again.adaptation }), rec);
  assert.equal(sessionLine(rec).exercices.at(-1).soin, "achille");
  assert.ok(!("ajoute" in sessionLine(rec).exercices.at(-1)));

  const abd = (poids, extra) => ({ nom: "Machine à abducteurs (poulie)", mode: "reps", series: [{ poids, val: 10, fait: true }], ...extra });
  const normal = [session(d(9), "Lower B", [abd(80)]), session(d(6), "Lower B", [abd(82)])];
  const avec = [...normal, session(d(2), "Lower B", [abd(30, { soin: "genou" })])];
  assert.deepEqual(exerciseSessions(avec, abd(0).nom), exerciseSessions(normal, abd(0).nom));
  assert.deepEqual(exoProgress(avec), exoProgress(normal));
  assert.deepEqual(e1rmHistory(avec), e1rmHistory(normal));
  assert.equal(lastPerf(avec, abd(0).nom).poids, 82, "la séance normale ne reprend pas la charge du soin");
  assert.equal(lastPerf(avec, abd(0).nom, { soin: true }).poids, 30);
  assert.equal(lastPerf(normal, abd(0).nom, { soin: true }), null, "jamais fait en soin : pas de charge proposée");
});

test("poids montré seulement où il sert, et pas de record à la voix sur un soin", () => {
  const w = (nom) => showsWeight("Upper A", { nom, soin: "dos" });
  assert.deepEqual(["Mollets assis (machine)", "Curl marteau, descente lente", "Machine à abducteurs (poulie)", "Rotation externe épaule poulie basse"].map(w), [true, true, true, true]);
  assert.deepEqual(["Bird dog", "Pont fessier", "Équilibre sur une jambe", "Extension au banc à lombaires", "Mollets debout sur une jambe"].map(w), [false, false, false, false, false]);
  const training = [session(d(5), "Mobilité", [{ nom: "Chat-vache", mode: "reps", series: [{ poids: 0, val: 5, fait: true }] }])];
  const draft = newSessionDraft({ type: "Upper A", training, hsrWeek: 4, date: T0, start: "08:00", painLog: [day({ dos: 5 })] });
  const v = logSet(draft, { exercice: "chat-vache", reps: 10 }, { training, knee: [] });
  assert.ok(v.ok, v.raison);
  assert.equal(v.record, false);
  assert.ok(!v.finExercice);
});

test("escalade : une tenue de soin du coude ne la bloque pas, le curl lent si", () => {
  const t = (nom, mode) => [session(T0, "Lower A", [{ nom, mode, soin: "coude", series: [{ poids: 8, val: 30, fait: true }] }])];
  assert.deepEqual(heavyPullDoneOn(t("Iso flexion coude prise marteau + supination", "temps"), T0), []);
  assert.deepEqual(heavyPullDoneOn(t("Curl marteau, descente lente", "reps"), T0), ["Curl marteau, descente lente"]);
});

/* ---- Mobilité ---- */
test("Mobilité, toutes combinaisons : 30 min pour la douleur, 44 à 50 en tout, iso genou toujours là", () => {
  const N = [0, 2, 5, 8];
  for (const dos of N) for (const achille of N) for (const coude of N) for (const genou of N) for (const basket of [false, true]) for (const hier of [null, "Lower A"]) {
    if (!dos && !achille && !coude && !genou) continue;
    const training = hier ? [session(d(1), hier, [])] : [];
    const s = state({ dos, achille, coude }, { knee: knee(genou), basket, training });
    const p = mobilityPlan(s, { training });
    const m = planMinutes(p);
    const cas = JSON.stringify({ dos, achille, coude, genou, basket, hier });
    const keys = [...p.zone, ...p.autour, ...p.general].map(([k]) => k);
    assert.ok(m.douleur >= 30 && m.douleur < 35, `${cas} douleur ${m.douleur}`);
    assert.ok(m.total >= 44 && m.total <= 50, `${cas} total ${m.total}`);
    assert.equal(new Set(keys).size, keys.length, `doublon ${cas}`);
    const iso = [...p.zone, ...p.autour, ...p.general].find(([k]) => k === "isoGenou");
    assert.equal(iso?.[1], genou ? 5 : 3, cas);
    if (coude >= 5) assert.ok(([...p.zone, ...p.autour, ...p.general].find(([k]) => k === "lateral")?.[1] ?? 0) <= 2, `gainage latéral ${cas}`);
    if (genou) assert.ok(!keys.includes("squatProfond") && !keys.includes("fente"), cas);
    if (dos === 8) assert.ok(!keys.includes("squatProfond") && !keys.includes("charniere"), cas);
    if (achille && (basket || hier || achille === 8)) assert.ok(!keys.includes("molletsAssis") && !keys.includes("molletsUneJambe"), cas);
    const b = carePlan(s, { type: "Upper A", training });
    assert.ok(minutesOf(b.list) > 7 && minutesOf(b.list) < 10.5, `bloc ${cas} ${minutesOf(b.list)}`);
  }
});

test("Mobilité : douleur puis général, refus complet, enregistrement et réouverture dans l'ordre", () => {
  const r = open("Mobilité", { dos: 5 });
  assert.deepEqual(r.exos.map((e) => e.zone).filter((z, i, l) => z !== l[i - 1]), ["douleur", "autour", "general"]);
  assert.deepEqual(care(r).slice(0, 5), ["Chat-vache 3 × 10", "Levée de jambe tendue, allongé 4 × 8", "Bird dog 3 × 10", "Gainage latéral 6 × 20 s", "Pont fessier 3 × 12"]);
  assert.equal(adaptationChanges(r.exos, r.adaptation).map(changeWords).join(), "30 minutes pour le dos, puis de la mobilité générale");
  const ref = buildExercises({ type: "Mobilité", training: [], hsrWeek: 4 });
  assert.deepEqual(restoreAll(r.exos, r.adaptation), { exos: ref, adaptation: null });
  const rec = sessionRecord({ id: "m", date: T0, type: "Mobilité", start: "08:00", exos: doAll(r.exos), adaptation: r.adaptation });
  assert.deepEqual(rec.adapte, { zones: ["dos"], retires: [], refaite: 16 });
  const again = buildSession({ type: "Mobilité", training: [rec], hsrWeek: 4, initial: rec, painLog: [day({ dos: 5 })], date: T0 });
  assert.deepEqual(again.exos.map((e) => e.nom), r.exos.map((e) => e.nom), "le gabarit ne revient pas");
  assert.deepEqual(sessionRecord({ id: "m", date: T0, type: "Mobilité", start: "08:00", exos: again.exos, adaptation: again.adaptation }), rec);
  assert.deepEqual(sessionLine(rec).exercices_faits, "16/16");
  assert.ok(!("ajoutes" in sessionLine(rec)));
  assert.deepEqual(care(open("Upper A", { dos: 5 }, { training: [rec] })), [], "soins faits le matin en Mobilité : pas de deuxième bloc");
  // Commencée puis « séance normale » : ce qui est fait reste, sans doublon.
  const started = r.exos.map((e, i) => (i ? e : doAll([e])[0]));
  const back = restoreAll(started, r.adaptation).exos.map((e) => e.nom);
  assert.equal(new Set(back).size, back.length);
  assert.equal(back[0], "Chat-vache");
});

test("ancienne Mobilité (gabarit de 20) : comptée entière, rien n'est dit « ajouté »", () => {
  const noms = [...TEMPLATES["Mobilité"].exos.map((e) => e.n).filter((n) => n !== "Mollets debout sur une jambe"), "Bascule vers les talons", "Essuie-glaces de hanches", "Pont fessier", "Charnière de hanche", "Grands cercles de bras"];
  const line = sessionLine(session(d(20), "Mobilité", noms.map((nom) => ({ nom, mode: "reps", series: [{ poids: 0, val: 10, fait: true }] }))));
  assert.equal(line.exercices_faits, "20/20");
  assert.ok(!line.ajoutes);
});

test("prochaine séance : le genou seul annonce ses soins, sans toucher aux types ni aux raisons", () => {
  const base = { training: [], knee: kneeOk().map((k) => ({ ...k, pain: 0 })), sleep: [], targets: {} };
  const now = new Date(2026, 9, 4, 8);
  const ref = nextSessions({ now, base });
  assert.ok(ref.today.suggestions.every((s) => !s.adaptation));
  const r = nextSessions({ now, base: { ...base, knee: knee(2) } });
  const up = r.today.suggestions.find((s) => /^Upper/.test(s.type));
  assert.match(up.adaptation.resume, /^Séance adaptée \(Genou 2\/10\) : environ 10 minutes de soin pour le genou en fin de séance\.$/);
  assert.ok(!r.today.douleurs, "le genou garde son propre signal");
});

test("tous les exercices de soin existent dans l'app, avec une consigne", () => {
  const b = careBlock(state({ dos: 9 }), { type: "Upper A" });
  for (const e of b.exos) assert.ok(catalogEntry(e.nom) && e.consigne, e.nom);
});

test("remplacer un soin : la marque, les séries et la consigne restent, l'historique normal n'est pas mêlé", () => {
  const variante = "Iso leg extension @60° (poulie)";
  const lib = catalogEntry(variante)?.ex;
  assert.ok(lib, variante);
  const set = (poids) => Array.from({ length: 3 }, () => ({ poids, val: 45, fait: true }));
  const normal = [session(d(5), "Lower A", [{ nom: variante, mode: "temps", series: set(40) }])];
  for (const type of ["Upper A", "Mobilité"]) {
    const r = buildSession({ type, training: normal, hsrWeek: 4, knee: knee(3), date: T0 });
    const ei = r.exos.findIndex((e) => e.soin === "genou" && e.nom.startsWith("Iso leg"));
    const before = r.exos[ei];
    const after = substituteExercise(r.exos, ei, lib, { training: normal, hsrWeek: 4 })[ei];
    assert.deepEqual([after.nom, after.soin, after.zone, after.conseil, after.series.length], [variante, "genou", before.zone, before.conseil, 5]);
    assert.ok(after.series.every((s) => s.poids === "" && s.val === 45), `${type} : pas la charge de la séance normale`);
    const rec = sessionRecord({ id: "r", date: T0, type, start: "08:00", exos: doAll(r.exos.map((e, i) => (i === ei ? after : e))), adaptation: r.adaptation });
    const saved = rec.exercices.find((e) => e.nom === variante);
    assert.deepEqual([saved.soin, saved.origine, saved.series.length], ["genou", before.nom, 5]);
    assert.equal(lastPerf([...normal, rec], variante).poids, 40, "la séance normale garde sa charge");
    const again = buildSession({ type, training: [rec], hsrWeek: 4, initial: rec, date: T0 });
    assert.deepEqual(sessionRecord({ id: "r", date: T0, type, start: "08:00", exos: again.exos, adaptation: again.adaptation }), rec);
    assert.equal(again.exos.find((e) => e.nom === variante).scheme.split(" ")[0], "5", "la prescription affichée suit ce qui a été fait");
  }
});

test("ancienne Mobilité rouverte puis enregistrée : identique, sans exercice en plus", () => {
  const noms = ["Iso leg extension unilatérale @60° (genou)", "Chat-vache", "Bascule vers les talons", "Pont fessier", "Charnière de hanche", "Core — Planche"];
  const rec = sessionRecord({ id: "a", date: d(20), type: "Mobilité", start: "08:00", exos: noms.map((nom) => ({ nom, mode: "reps", perLeg: false, series: [{ poids: 0, val: 10, fait: true, leg: null }] })) });
  const again = buildSession({ type: "Mobilité", training: [rec], hsrWeek: 4, initial: rec, date: d(20) });
  assert.deepEqual(sessionRecord({ id: "a", date: d(20), type: "Mobilité", start: "08:00", exos: again.exos, adaptation: again.adaptation }), rec);
  assert.ok(again.exos.every((e) => !e.added));
});
