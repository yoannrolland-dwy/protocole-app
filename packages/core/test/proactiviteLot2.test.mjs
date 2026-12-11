// Lot 2 de la proactivité de Jeffrey (11/12/2026) : signal de santé du genou et rythme des
// protéines (contrat docs/suivi-jeffrey/2026-12-11-proactivite-sante-rythme.md). Données fictives.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { kneeHealthSignal, changedKneeEntry } from "../src/coach/santeSignal.js";
import { proteinRhythm, checkHour, sessionDoneBy } from "../src/coach/bridgeRhythm.js";
import { buildReading, BRIDGE_SUBJECTS, BRIDGE_CAPACITES } from "../src/coach/bridge.js";
import { nextSessions } from "../src/nextSession.js";
import { DEFAULT_TARGETS } from "../src/targets.js";
import { fixClock, T0, d, NOW, BS, planFor, at } from "./_helpers.mjs";

before(() => fixClock());

// --- Signal de santé du genou -----------------------------------------------------------------

const stubNs = () => ({
  today: { avoid: [{ type: "Lower A / B / C", reason: "Genou : douleur 7/10." }] },
  tomorrow: { date: d(-1), avoid: [{ type: "Lower A / B / C", reason: "Genou : douleur 7/10." }, { type: "Basket", reason: "Genou." }] },
});

test("santé : douleur qui fait passer le genou au rouge → signal complet", () => {
  const s = kneeHealthSignal({ before: [{ date: d(1), pain: 2, baseline: true }], after: [{ date: d(1), pain: 2, baseline: true }, { date: T0, pain: 7, baseline: true }], today: T0, heure: "15:00", nextSession: stubNs });
  assert.deepEqual(s, {
    date: T0, heure: "15:00", zone: "genou", douleur: 7, base_ok: true,
    douleur_precedente_du_jour: null, base_ok_precedente_du_jour: null,
    etat: "rouge", raison: "douleur 7/10",
    consequence: {
      aujourdhui: { date: T0, a_eviter: [{ type: "Lower A / B / C", raison: "Genou : douleur 7/10." }] },
      demain: { date: d(-1), a_eviter: [{ type: "Lower A / B / C", raison: "Genou : douleur 7/10." }, { type: "Basket", raison: "Genou." }] },
    },
  });
});

test("santé : brief_du_jour seulement quand cette note lance le brief du matin (S37)", () => {
  const args = { before: [], after: [{ date: T0, pain: 7, baseline: true }], today: T0, heure: "07:30", nextSession: stubNs };
  assert.equal(kneeHealthSignal({ ...args, brief: () => "a_faire" }).brief_du_jour, "a_faire");
  assert.ok(!("brief_du_jour" in kneeHealthSignal({ ...args, brief: () => null })));
  assert.ok(!("brief_du_jour" in kneeHealthSignal(args)));
});

test("santé : aggravation dans la journée → la note remplacée est donnée", () => {
  const s = kneeHealthSignal({ before: [{ date: T0, pain: 6, baseline: true }], after: [{ date: T0, pain: 8, baseline: true }], today: T0, heure: "16:00", nextSession: stubNs });
  assert.equal(s.douleur, 8);
  assert.equal(s.douleur_precedente_du_jour, 6);
  assert.equal(s.base_ok_precedente_du_jour, true);
});

test("santé : pas revenu à la base → rouge même à 4/10", () => {
  const s = kneeHealthSignal({ before: [], after: [{ date: T0, pain: 4, baseline: false }], today: T0, heure: "08:00", nextSession: stubNs });
  assert.equal(s.base_ok, false);
  assert.equal(s.raison, "pas revenu à la base sous 24 h");
});

test("santé : rien à envoyer (pas rouge, rien de changé, suppression, jour passé masqué)", () => {
  let called = 0;
  const ns = () => { called++; return stubNs(); };
  assert.equal(kneeHealthSignal({ before: [], after: [{ date: T0, pain: 5, baseline: true }], today: T0, nextSession: ns }), null, "ambre seulement");
  assert.equal(called, 0, "le recommandeur n'est pas calculé pour rien");
  const red = [{ date: T0, pain: 7, baseline: true }];
  assert.equal(kneeHealthSignal({ before: red, after: red.map((e) => ({ ...e })), today: T0, nextSession: ns }), null, "même note redite");
  assert.equal(kneeHealthSignal({ before: red, after: [], today: T0, nextSession: ns }), null, "suppression");
  // Correction d'hier à 7 alors qu'aujourd'hui est déjà noté à 2 : l'état du genou ne vient pas d'elle.
  assert.equal(kneeHealthSignal({ before: [{ date: d(1), pain: 2, baseline: true }, { date: T0, pain: 2, baseline: true }], after: [{ date: d(1), pain: 7, baseline: true }, { date: T0, pain: 2, baseline: true }], today: T0, nextSession: ns }), null);
  // Hier noté à 7 sans note d'aujourd'hui : c'est l'état du genou, le signal part avec la date d'hier.
  assert.equal(kneeHealthSignal({ before: [], after: [{ date: d(1), pain: 7, baseline: true }], today: T0, nextSession: ns }).date, d(1));
});

test("santé : changedKneeEntry prend la ligne ajoutée ou changée la plus récente", () => {
  assert.equal(changedKneeEntry([{ date: T0, pain: 3, baseline: true }], [{ date: T0, pain: 3, baseline: false }]).baseline, false);
  assert.equal(changedKneeEntry([{ date: T0, pain: 3 }], [{ date: T0, pain: 3, baseline: true }]), null, "baseline absent = revenu à la base");
});

test("santé : conséquence tirée du vrai recommandeur (bas du corps écarté)", () => {
  const knee = [{ date: T0, pain: 7, baseline: true }];
  const ns = () => nextSessions({ now: NOW, base: { training: [], knee, sleep: [], targets: DEFAULT_TARGETS, basketSchedule: BS, energy: null }, planFor });
  const s = kneeHealthSignal({ before: [], after: knee, today: T0, heure: "10:00", nextSession: ns });
  const types = s.consequence.aujourdhui.a_eviter.map((a) => a.type).join(" ");
  assert.match(types, /Lower/);
  assert.ok(s.consequence.aujourdhui.a_eviter.every((a) => typeof a.raison === "string" && a.raison));
  assert.equal(s.consequence.demain.date, d(-1));
});

// --- Rythme des protéines ---------------------------------------------------------------------

const P = { kcal: 0, prot: 100, gluc: 0, lip: 0, fib: 0 }; // q grammes = q g de protéines
const f = (date, meal, q, extra = {}) => ({ date, meal, ref: `custom:${meal}`, name: meal, q, per100: P, ...extra });
const usual = (date) => [f(date, "petitdej", 30), f(date, "dejeuner", 50), f(date, "gouter", 20), f(date, "diner", 50)]; // 80 sur 150 à 15:30
const iso = (k, h) => at(k, h).toISOString();

const foodLog = [
  ...usual(d(1)), f(d(1), "posttraining", 20), // séance finie à 12:00 → comptée : 100/170
  ...usual(d(2)), f(d(2), "autre", 10, { at: iso(d(2), 18) }), // Extra saisi à 18 h → pas compté : 80/160
  ...usual(d(3)), f(d(3), "autre", 10, { at: iso(d(3), 9) }), // Extra saisi à 9 h → compté : 90/160
  ...usual(d(4)), f(d(4), "posttraining", 20), // basket 19:00-20:30 → pas compté : 80/170
  // d(5) : rien de saisi
  ...usual(d(6)), ...usual(d(7)),
  ...usual(d(8)).map((e) => ({ ...e, q: 300 })), // hors des 7 jours
  // Aujourd'hui : 40 + 30 passés, goûter à venir, pré-training (séance pas encore enregistrée), Extra 5.
  f(T0, "petitdej", 40), f(T0, "dejeuner", 30), f(T0, "gouter", 20), f(T0, "pretraining", 15), f(T0, "autre", 5),
];
const training = [
  { date: d(1), type: "Upper A", start: "11:00", exercices: [] },
  { date: d(4), type: "Basket", start: "19:00", duration: 90, exercices: [] },
];

test("rythme : mangé selon les horaires, habitude des 7 jours, écart et retard", () => {
  const r = proteinRhythm({ foodLog, overrides: {}, training }, { today: T0, heure: "15:30", cible: 200 });
  assert.deepEqual(r.jours.map((j) => j.part), [0.59, 0.5, 0.56, 0.47, null, 0.53, 0.53]);
  assert.equal(r.jours_avec_repas, 6);
  assert.equal(r.part_habituelle, 0.53);
  assert.equal(r.proteines_mangees, 75, "petit-déjeuner, déjeuner, Extra ; pré-training sans séance enregistrée");
  assert.deepEqual(r.repas_comptes, ["Petit-déjeuner", "Déjeuner", "Extra"]);
  assert.equal(r.cible_proteines, 200);
  assert.equal(r.proteines_attendues, 106);
  assert.equal(r.ecart, -31);
  assert.equal(r.retard, 31);
  assert.deepEqual(r.repas_a_venir, ["Goûter", "Dîner"]);
});

test("rythme : la séance du jour enregistrée fait compter le pré-training (S44)", () => {
  const r = proteinRhythm({ foodLog, training: [...training, { date: T0, type: "Lower A", start: "14:00", exercices: [] }] }, { today: T0, heure: "15:30", cible: 200 });
  assert.equal(r.proteines_mangees, 90);
  assert.equal(r.ecart, -16);
  assert.equal(r.retard, 16, "16 g : sous le seuil de 30 g, que Jeffrey applique");
});

test("rythme : un repas en cours n'est pas encore mangé ; à 14:00 le déjeuner compte", () => {
  assert.equal(proteinRhythm({ foodLog, training }, { today: T0, heure: "13:00", cible: 200 }).proteines_mangees, 45);
  assert.equal(proteinRhythm({ foodLog, training }, { today: T0, heure: "14:00", cible: 200 }).proteines_mangees, 75);
  assert.deepEqual(proteinRhythm({ foodLog, training }, { today: T0, heure: "13:00", cible: 200 }).repas_a_venir, ["Déjeuner", "Goûter", "Dîner"]);
});

test("rythme : sans historique ni cible, des null, jamais un chiffre inventé", () => {
  const r = proteinRhythm({ foodLog: [f(T0, "petitdej", 40)] }, { today: T0, heure: "15:30", cible: null });
  assert.equal(r.jours_avec_repas, 0);
  assert.equal(r.part_habituelle, null);
  assert.equal(r.proteines_attendues, null);
  assert.equal(r.ecart, null);
  assert.equal(r.retard, null);
  assert.equal(r.proteines_mangees, 40);
});

test("rythme : séance d'un jour passé sans heure de début → jamais comptée avant la fin du jour", () => {
  assert.equal(sessionDoneBy([{ date: d(1), type: "Basket" }], d(1), "23:59", false), false);
  assert.equal(sessionDoneBy([{ date: d(1), type: "Upper A", start: "10:00" }], d(1), "11:00", false), true, "une heure par défaut");
  assert.equal(sessionDoneBy([{ date: d(1), type: "Upper A", start: "10:00" }], d(1), "10:59", false), false);
});

test("rythme : heure demandée vérifiée", () => {
  assert.equal(checkHour(undefined, "10:00"), "10:00");
  assert.equal(checkHour("18:30", "10:00"), "18:30");
  for (const h of ["8:30", "24:00", "18h30", 1830]) assert.throws(() => checkHour(h, "10:00"), (e) => e.code === "inconnu");
});

test("pont : sujet rythme, règle dédiée, capacités ; les autres sujets n'ont pas la règle", () => {
  assert.equal(BRIDGE_SUBJECTS.at(-1), "rythme");
  assert.ok(BRIDGE_CAPACITES.includes("rythme") && BRIDGE_CAPACITES.includes("signal_sante"));
  const ctx = {
    date: T0, heure: "10:00", coach: { facts: { system: "Contexte.", cibles_du_jour: { proteines: 200 } } },
    data: { foodLog, overrides: {}, training }, demande: { heure: "15:30" },
  };
  const r = buildReading("rythme", ctx);
  assert.deepEqual(Object.keys(r), ["date", "regles", "faits", "manque"]);
  assert.deepEqual(r.manque, []);
  assert.equal(r.faits.heure, "15:30");
  assert.equal(r.faits.retard, 31);
  assert.ok(r.regles.includes("RYTHME DES PROTÉINES"));
  assert.equal(buildReading("rythme", { ...ctx, demande: {} }).faits.heure, "10:00", "sans heure : l'heure du calcul");
  assert.throws(() => buildReading("rythme", { ...ctx, demande: { heure: "midi" } }), (e) => e.code === "inconnu");
  assert.ok(!buildReading("macros", { ...ctx, coach: { facts: { system: "Contexte.", realtime: {}, summary: {} } } }).regles.includes("RYTHME DES PROTÉINES"));
});
