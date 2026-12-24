// Pont PROTOCOLE → JEFFREY : la semaine d'entraînement (10/12/2026, bridgeWeek.js). Contrat :
// docs/suivi-jeffrey/2026-12-10-semaine-et-reperes-muscles.md. Données synthétiques, horloge figée
// (dimanche 04/10/2026, jour de match dans BS).
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { buildCoachPrompt } from "../src/coach/prompt.js";
import { buildReading, BRIDGE_CAPACITES } from "../src/coach/bridge.js";
import { skippedExercises, sessionLine, weekSessions, weekCalendar, basketPreviousSunday, capWeek, mondayOf, bestSet, WEEK_MAX_CHARS } from "../src/coach/bridgeWeek.js";
import { TEMPLATES, exoSeriesCount } from "../src/session/templates.js";
import { nextSessions } from "../src/nextSession.js";
import { DEFAULT_TARGETS } from "../src/targets.js";
import { allowedSessions } from "../src/coach/jeffrey.js";
import { shiftDateKey } from "../src/dateUtils.js";
import { fixClock, T0, d, NOW, BS, planFor, planForWith, dow } from "./_helpers.mjs";

before(() => fixClock());

const sets = (n, fait = true, poids = 20, val = 10) => Array.from({ length: n }, () => ({ poids, val, fait }));
/** Séance complète d'un gabarit, sauf les exercices de `skip` (absents) et `unchecked` (non cochés). */
const full = (date, type, { skip = [], unchecked = [] } = {}) => ({
  date, type,
  exercices: TEMPLATES[type].exos.filter((x) => !skip.includes(x.n)).map((x) => ({
    nom: x.n, mode: x.mode, series: sets(exoSeriesCount(TEMPLATES[type], x, 4), !unchecked.includes(x.n)),
  })),
});
const planForText = (k) => ({ ...planFor(k), texte: `planning du ${k}` });

test("exercices sautés : Upper B sans le tirage (absent) ni le curl (non coché) → les deux, rien d'autre", () => {
  const t = full(T0, "Upper B", { skip: ["Tirage vertical prise neutre"], unchecked: ["Curl marteau (prise neutre)"] });
  assert.deepEqual(skippedExercises(t), ["Tirage vertical prise neutre", "Curl marteau (prise neutre)"]);
  assert.deepEqual(skippedExercises(full(T0, "Upper B")), []);
});

test("exercices sautés : pas l'exercice en secondes « si genou raide », pas un exercice remplacé, pas un muscle fait par un exercice hors gabarit", () => {
  assert.deepEqual(skippedExercises(full(T0, "Lower A", { skip: ["Iso leg extension @60° (si genou raide)"] })), []);
  const subst = full(T0, "Upper A");
  subst.exercices = subst.exercices.map((e) => (e.nom === "Rowing barre ou machine" ? { ...e, nom: "Rowing poulie basse", origine: "Rowing barre ou machine" } : e));
  assert.deepEqual(skippedExercises(subst), []);
  // Gabarit changé dans la fenêtre (06/12/2026) : l'ancienne extension triceps, plus de dips.
  const old = full(T0, "Upper A", { skip: ["Dips assis machine (poulie)"] });
  old.exercices.push({ nom: "Extension triceps poulie haute", mode: "reps", series: sets(3) });
  assert.deepEqual(skippedExercises(old), []);
  assert.deepEqual(skippedExercises({ date: T0, type: "Basket", exercices: [] }), [], "pas de carnet de musculation");
});

test("ligne de séance : exercices avec muscle, séries cochées/notées, meilleure série, remplacé, ajouté ; Mobilité et Basket en court", () => {
  const t = full(T0, "Upper A");
  t.exercices[0].series = [{ poids: 24, val: 10, fait: true }, { poids: 26, val: 8, fait: true }, { poids: 26, val: 9, fait: true }, { poids: 26, val: 9, fait: false }];
  t.exercices.push({ nom: "Curl marteau (prise neutre)", mode: "reps", series: sets(2) });
  t.start = "07:40";
  const l = sessionLine(t);
  assert.deepEqual(l.exercices[0], { nom: "Développé incliné haltères", muscle: "pecs", series: "3/4", meilleure: "26 kg × 9" });
  assert.equal(l.exercices.at(-1).ajoute, true);
  assert.equal(l.debut, "07:40");
  assert.deepEqual(l.sautes, []);
  const mob = sessionLine({ date: T0, type: "Mobilité", exercices: [{ nom: "Chat-vache", mode: "reps", series: sets(1) }, { nom: "Anges au mur", mode: "reps", series: sets(1, false) }] });
  assert.deepEqual(mob, { date: T0, jour: "dimanche", type: "Mobilité", exercices_faits: `1/${TEMPLATES.Mobilité.exos.length}` });
  assert.deepEqual(sessionLine({ date: T0, type: "Basket", duration: 90, rpe: 7, exercices: [] }), { date: T0, jour: "dimanche", type: "Basket", duree_min: 90, rpe: 7 });
  assert.equal(bestSet({ mode: "temps", series: [{ poids: 0, val: 45, fait: true }] }), "45 s");
  assert.equal(bestSet({ mode: "reps", perLeg: true, series: [{ poids: 12.5, val: 10, fait: true }] }), "12,5 kg × 10 par jambe");
  assert.equal(bestSet({ mode: "reps", series: [{ poids: 0, val: 12, fait: true }] }), "12 reps");
});

test("séances des 7 jours : fenêtre glissante, la plus récente d'abord", () => {
  const training = [full(d(7), "Upper A"), full(d(6), "Lower A"), full(T0, "Upper B"), { date: d(2), type: "Escalade", duration: 60, rpe: 6 }];
  assert.deepEqual(weekSessions(training, T0).map((s) => `${s.date} ${s.type}`), [`${T0} Upper B`, `${d(2)} Escalade`, `${d(6)} Lower A`]);
});

test("calendrier : du lundi jusqu'à aujourd'hui + 6 jours ; le dimanche, la semaine suivante est là", () => {
  assert.equal(mondayOf(T0), "2026-09-28");
  assert.equal(mondayOf("2026-09-28"), "2026-09-28");
  const cal = weekCalendar({ basketSchedule: BS, training: [full(d(1), "Upper B")] }, T0, planForText);
  assert.equal(cal[0].date, "2026-09-28");
  assert.equal(cal.at(-1).date, "2026-10-10");
  assert.equal(cal.length, 13);
  const sun = cal.find((c) => c.date === T0);
  assert.deepEqual(sun, { date: T0, jour: "dimanche", statut: "aujourdhui", planning_ideal: `planning du ${T0}`, basket: "match", seances_faites: [] });
  assert.deepEqual(cal.find((c) => c.date === d(1)).seances_faites, ["Upper B"]);
  const wed = cal.find((c) => c.date === "2026-10-07");
  assert.equal(wed.basket, "entrainement");
  assert.equal(wed.statut, "futur");
  assert.ok(!("seances_faites" in wed), "jour futur : rien de fait");
  // Un mercredi : 7 + 2 jours (lundi, mardi déjà passés).
  assert.equal(weekCalendar({ basketSchedule: BS, training: [] }, "2026-09-30", planForText).length, 9);
});

test("basket le dimanche précédent : match au calendrier, ou séance Basket notée (le calendrier efface les dates passées)", () => {
  assert.equal(basketPreviousSunday({ basketSchedule: { matchDates: [T0] }, training: [] }, "2026-10-05"), true);
  assert.equal(basketPreviousSunday({ basketSchedule: { matchDates: [] }, training: [{ date: T0, type: "Basket" }] }, "2026-10-07"), true);
  assert.equal(basketPreviousSunday({ basketSchedule: { matchDates: [] }, training: [] }, "2026-10-07"), false);
  assert.equal(basketPreviousSunday({ basketSchedule: { matchDates: [T0] }, training: [] }, T0), false, "le dimanche même : c'est la semaine en cours");
});

test("plafond : pire cas (deux séances de musculation par jour pendant 7 jours) sous 11 000 caractères, les plus anciennes perdent leur détail", () => {
  const training = [];
  for (let i = 0; i < 7; i += 1) training.push(full(d(i), "Upper A"), full(d(i), "Upper B"));
  const faits = { notes_7j: [{ date: T0, texte: "x".repeat(1500) }], seances_7j: weekSessions(training, T0) };
  assert.ok(JSON.stringify(faits).length > WEEK_MAX_CHARS, "le pire cas dépasse bien avant le plafond");
  capWeek(faits);
  assert.ok(JSON.stringify(faits).length <= WEEK_MAX_CHARS);
  assert.ok(faits.seances_7j[0].exercices, "la plus récente garde son détail");
  const last = faits.seances_7j.at(-1);
  assert.equal(last.exercices, undefined);
  assert.equal(last.detail_retire, true);
  assert.deepEqual(last.sautes, [], "les exercices sautés restent");
});

// ---- Lectures du pont ----

const data = {
  weight: [{ date: T0, kg: 94 }], sleep: [{ date: T0, hours: 7, quality: 3 }], knee: [{ date: T0, pain: 1, baseline: true }],
  macros: [], steps: [], rhr: [], naps: [], notes: [{ date: d(1), text: "coude un peu sensible" }],
  basketSchedule: BS,
  training: [full(d(3), "Lower A"), full(d(1), "Upper B", { skip: ["Tirage vertical prise neutre"], unchecked: ["Curl marteau (prise neutre)"] }), { date: d(2), type: "Escalade", duration: 60, rpe: 6 }],
};
function ctx(extra = {}) {
  const targets = DEFAULT_TARGETS;
  const ns = nextSessions({ now: NOW, base: { training: data.training, knee: data.knee, sleep: data.sleep, targets, basketSchedule: BS }, planFor });
  const coach = buildCoachPrompt({ ...data, targets, phase: "recomposition", foodLog: [], foodOverrides: {}, profile: "", journal: "", weeklyPlan: [], nextSession: ns, energy: null }, "");
  return { date: T0, heure: "10:00", coach, nextSession: ns, energy: null, napMinutes: null, missing: [], reminders: [], data, planFor: planForText, ...extra };
}

test("sujet semaine : forme des faits, règles CHOIX et SEMAINE, capacités annoncées", () => {
  const r = buildReading("semaine", ctx());
  assert.deepEqual(Object.keys(r), ["date", "regles", "faits", "manque"]);
  assert.deepEqual(Object.keys(r.faits), ["heure", "fenetre", "semaine_avec_match", "basket_dimanche_precedent", "semaine_calendrier", "seances_7j", "volume_7j", "recommandeur", "seances_autorisees", "genou", "douleurs_zones", "notes_7j"]);
  assert.deepEqual(r.faits.fenetre, { du: d(6), au: T0 });
  assert.equal(r.faits.semaine_avec_match, true);
  assert.equal(r.faits.semaine_calendrier[0].planning_ideal, "planning du 2026-09-28");
  const upper = r.faits.seances_7j.find((s) => s.type === "Upper B");
  assert.deepEqual(upper.sautes, ["Tirage vertical prise neutre", "Curl marteau (prise neutre)"]);
  assert.equal(r.faits.volume_7j.escalade_seances, 1);
  assert.deepEqual(Object.keys(r.faits.recommandeur.aujourdhui), ["statut", "propositions", "a_eviter"]);
  assert.equal(r.faits.notes_7j[0].texte, "coude un peu sensible");
  assert.ok(r.regles.includes("CHOIX DE LA SÉANCE") && r.regles.includes("SEMAINE :") && r.regles.includes("NOTES :"));
  assert.ok(r.regles.includes("pas « en retard »"));
  // 10/12/2026 : jamais deux séances du bas du corps deux jours de suite dans un agencement.
  assert.ok(r.regles.includes("Jamais deux séances du bas du corps") && r.regles.includes("inverser samedi et dimanche"));
  assert.ok(JSON.stringify(r.faits).length <= WEEK_MAX_CHARS);
  assert.ok(BRIDGE_CAPACITES.includes("semaine") && BRIDGE_CAPACITES.includes("volume_7j"));
});

test("sport_du_jour : volume_7j et exercices sautés des 7 jours, volume_hebdo_series inchangé ; règle CHOIX sans SEMAINE", () => {
  const r = buildReading("sport_du_jour", ctx());
  assert.equal(r.faits.volume_7j.muscles[0].muscle, "pecs");
  assert.deepEqual(r.faits.sautes_7j, [{ date: d(1), type: "Upper B", sautes: ["Tirage vertical prise neutre", "Curl marteau (prise neutre)"] }]);
  assert.ok("volume_hebdo_series" in r.faits);
  assert.ok(r.regles.includes("CHOIX DE LA SÉANCE") && !r.regles.includes("SEMAINE :"));
});

test("brief : a_travailler = pecs / épaules « pas_assez » seulement ; point : volume_7j ; macros et forme sans CHOIX ni SEMAINE", () => {
  const b = buildReading("brief", ctx());
  assert.deepEqual(b.faits.seance.a_travailler.map((m) => m.muscle), ["pecs", "epaules"]);
  assert.deepEqual(Object.keys(b.faits.seance.a_travailler[0]), ["muscle", "series", "min", "travaille_hier"]);
  assert.equal(b.faits.seance.a_travailler[0].travaille_hier, true, "Upper B fait hier : pecs travaillés la veille");
  assert.ok(b.regles.includes("CHOIX DE LA SÉANCE"));
  assert.ok(buildReading("point", ctx()).faits.volume_7j);
  for (const s of ["macros", "forme"]) {
    const regles = buildReading(s, ctx()).regles;
    assert.ok(!regles.includes("CHOIX DE LA SÉANCE") && !regles.includes("SEMAINE :"), s);
    assert.ok(regles.includes("Au-delà de demain, ce n'est jamais une séance autorisée"), `${s} : SÉANCES pour tous`);
  }
});

test("sans données (ancien appelant) : les lectures restent valides, volume à zéro", () => {
  const r = buildReading("sport_du_jour", ctx({ data: undefined }));
  assert.deepEqual(r.faits.sautes_7j, []);
  assert.ok(r.faits.volume_7j.muscles.every((m) => m.series === 0));
});

test("brief : palier_semaine vient toujours du résumé 14 jours (pas du volume)", () => {
  const c = ctx();
  c.coach = { ...c.coach, facts: { ...c.coach.facts, summary: { ...c.coach.facts.summary, palier_semaine: { statut: "propose" } } } };
  assert.deepEqual(buildReading("brief", c).faits.palier_semaine, { statut: "propose" });
});

test("scénario 1 : un jeudi matin d'une semaine idéale, un haut du corps est autorisé à côté de Lower B", () => {
  const plan = { 1: ["Lower A"], 2: ["Mobilité"], 3: ["Mobilité"], 4: ["Upper A"], 5: ["Mobilité"], 6: ["Lower B"], 0: ["Upper B"] };
  const thursday = "2026-10-08";
  const training = [];
  for (let k = "2026-09-21"; k < thursday; k = shiftDateKey(k, 1)) for (const type of plan[dow(k)]) training.push(full(k, type));
  const bs = { weekly: [3, 5], matchDates: [] };
  const ns = nextSessions({ now: new Date(2026, 9, 8, 8, 0), base: { training, knee: [], sleep: [], targets: DEFAULT_TARGETS, basketSchedule: bs }, planFor: planForWith(bs) });
  const allowed = allowedSessions(ns).aujourdhui;
  assert.ok(allowed.includes("Lower B"), JSON.stringify(allowed));
  assert.ok(allowed.some((t) => t.startsWith("Upper")), JSON.stringify(allowed));
});

test("ligne Mobilité : un exercice ajouté est nommé à part et ne gonfle pas le « faits »", () => {
  const tpl = TEMPLATES.Mobilité.exos;
  const t = { date: T0, type: "Mobilité", exercices: [...tpl.map((x) => ({ nom: x.n, mode: x.mode, series: sets(1) })), { nom: "Tirage vertical prise neutre", mode: "reps", series: sets(3, true, 50, 10) }] };
  const l = sessionLine(t);
  assert.equal(l.exercices_faits, `${tpl.length}/${tpl.length}`);
  assert.deepEqual(l.ajoutes, [{ nom: "Tirage vertical prise neutre", muscle: "dos", series: "3/3", meilleure: "50 kg × 10" }]);
});
