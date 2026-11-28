// Contexte permanent, notes et carnet de bord dans le pont JEFFREY (28/11/2026, cadrage
// jeffrey-app/docs/cadrage/PROTOCOLE_COACH.md). Règles pures ; données synthétiques, horloge figée
// (dimanche 4 octobre 2026). Le stockage est testé dans apps/perso/test/coachContextStore.test.mjs.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { buildCoachPrompt, SEED_COACH_PROFILE, CARNET_HARD_LIMIT, splitCarnet, CARNET_MARK } from "../src/coach/prompt.js";
import { buildReading, recentNotes, NOTES_MAX_CHARS, NOTE_MAX_CHARS } from "../src/coach/bridge.js";
import { PERIOD_NOTE_MAX } from "../src/coach/bridgeHistory.js";
import {
  contextPhrases, normPhrase, editContext, CONTEXT_MAX_CHARS, contextSnapshot, snapshotPrint, contextChanges,
  contextReview, checkVerse, markVerse, buildVerseRequest, readVerseReply, localStamp, showStamp, VERSE_MAX_CHARS,
} from "../src/coach/coachContext.js";
import { DEFAULT_TARGETS } from "../src/targets.js";
import { shiftDateKey } from "../src/dateUtils.js";
import { fixClock, T0, d, BS, planFor } from "./_helpers.mjs";

before(() => fixClock());

const ESCALADE = "Escalade : pas de jour attitré.";
const PROFIL = `Recomposition depuis le 02/10/2026, sans poids cible. Objectif : garder la force.\n\n${ESCALADE} À privilégier les jours Lower ou off, jamais un jour Upper.\n\nTenir compte des pas quotidiens dans l'analyse de tendance.`;

function reading(sujet, extra = {}, data = {}) {
  const notes = data.notes || [];
  const coach = buildCoachPrompt({
    weight: [], sleep: [], training: [], knee: [], macros: [], notes, steps: [], targets: DEFAULT_TARGETS, phase: "recomposition",
    foodLog: [], foodOverrides: {}, profile: PROFIL, journal: "Carnet : genou stable, HSR semaine 6.", basketSchedule: BS, weeklyPlan: [],
  }, "");
  return buildReading(sujet, { date: T0, heure: "18:00", coach, nextSession: null, energy: null, napMinutes: null, missing: [], reminders: [], data: { notes }, planFor, demande: {}, ...extra });
}

// --- Phrases et modification du contexte ---------------------------------------------------------

test("phrases : le contexte d'origine se découpe aux fins de phrase et de ligne, jamais dans « 96-97,5 kg »", () => {
  const p = contextPhrases(SEED_COACH_PROFILE).map((x) => x.texte);
  assert.ok(p.includes("Sèche avant vacances, départ le 18/08/2026."));
  assert.ok(p.includes("Point de départ 101 kg le 27/07."), "« 27/07. Projection » coupe");
  assert.ok(p.some((x) => x.startsWith("Projection réaliste : 96-97,5 kg au 18/08")), "« 96-97,5 kg » reste entier");
  assert.ok(p.includes(ESCALADE));
  assert.ok(p.includes("Tenir compte des pas quotidiens dans l'analyse de tendance."));
  for (const x of contextPhrases(SEED_COACH_PROFILE)) assert.equal(SEED_COACH_PROFILE.slice(x.debut, x.fin), x.texte, "positions exactes");
});

test("scénario 5 : « retire la phrase sur l'escalade » — relue telle quelle, puis retirée proprement", () => {
  const r = editContext(PROFIL, { mode: "retirer", phrase: "escalade : pas de jour attitré" });
  assert.equal(r.ok, true);
  assert.equal(r.avant, ESCALADE);
  assert.equal(r.apres, null);
  assert.equal(r.resume, `Retirer du contexte du coach : « ${ESCALADE} »`);
  assert.ok(!r.texte.includes("attitré"));
  assert.ok(r.texte.includes("À privilégier les jours Lower ou off"), "le reste du paragraphe reste");
  assert.ok(!/ {2}|\n{3}/.test(r.texte), "ni double espace ni ligne vide en trop");
});

test("retirer / remplacer : apostrophes et guillemets typographiques, casse et point final ignorés ; une seule phrase visée", () => {
  assert.equal(normPhrase("Tenir compte des pas quotidiens dans l’analyse de tendance"), normPhrase("tenir compte des pas quotidiens dans l'analyse de tendance."));
  const r = editContext(PROFIL, { mode: "remplacer", ancienne: "Tenir compte des pas quotidiens dans l’analyse de tendance", nouvelle: "Les pas comptent dans la tendance." });
  assert.equal(r.ok, true);
  assert.equal(r.avant, "Tenir compte des pas quotidiens dans l'analyse de tendance.");
  assert.ok(r.texte.endsWith("Les pas comptent dans la tendance."));
  const absent = editContext(PROFIL, { mode: "retirer", phrase: "phrase qui n'existe pas du tout" });
  assert.equal(absent.ok, false);
  assert.ok(absent.choix.includes(ESCALADE), "« choix » liste les phrases du contexte");
  const ambigu = editContext("Genou : HSR lourd le lundi. Genou : HSR lourd le samedi.", { mode: "retirer", phrase: "Genou : HSR lourd le" });
  assert.equal(ambigu.ok, false);
  assert.equal(ambigu.choix.length, 2);
});

test("ajouter et réécrire : avant/après, refus d'un doublon, d'un texte vide ou d'un mode inconnu", () => {
  const a = editContext(PROFIL, { mode: "ajouter", phrase: "  Objectif de mars : 92 kg.  " });
  assert.equal(a.ok, true);
  assert.equal(a.avant, null);
  assert.equal(a.apres, "Objectif de mars : 92 kg.");
  assert.ok(a.texte.endsWith("\n\nObjectif de mars : 92 kg."));
  assert.equal(editContext(PROFIL, { mode: "ajouter", phrase: ESCALADE.toUpperCase() }).ok, false, "doublon");
  const w = editContext(PROFIL, { mode: "reecrire", texte: "Recomposition, 2 400 kcal." });
  assert.equal(w.ok, true);
  assert.equal(w.avant, PROFIL);
  assert.match(w.resume, /\(\d+ → 26 caractères\)/);
  assert.equal(editContext(PROFIL, { mode: "reecrire", texte: "  " }).ok, false);
  assert.equal(editContext(PROFIL, { mode: "effacer" }).ok, false);
  assert.equal(editContext(PROFIL, { mode: "remplacer", ancienne: ESCALADE, nouvelle: ESCALADE }).ok, false, "rien ne change");
  assert.equal(editContext("", { mode: "ajouter", phrase: "Première phrase." }).texte, "Première phrase.");
});

test("limite de 1 500 caractères : refus en grandissant, un texte déjà trop long peut raccourcir", () => {
  const long = "x".repeat(CONTEXT_MAX_CHARS - 10);
  const r = editContext(long, { mode: "ajouter", phrase: "Une phrase de plus qui dépasse." });
  assert.equal(r.ok, false);
  assert.match(r.raison, /1500 au plus/);
  const trop = `${"Phrase longue. ".repeat(110)}Fin.`;
  assert.ok(trop.length > CONTEXT_MAX_CHARS);
  assert.equal(editContext(trop, { mode: "retirer", phrase: "Fin." }).ok, true);
  assert.equal(editContext("court", { mode: "reecrire", texte: "y".repeat(CONTEXT_MAX_CHARS + 1) }).ok, false);
});

// --- Signal « contexte à revoir » -----------------------------------------------------------------

const snap = (over = {}, at = "2026-09-20T09:00") => contextSnapshot({
  at, phase: "recomposition", targets: DEFAULT_TARGETS, basketSchedule: { weekly: [3, 5], matchDates: ["2026-10-11"] }, programme: "p1", ...over,
});

test("signal : jamais revu (aucune date) → « jamais_date », avec une empreinte", () => {
  const r = contextReview({ current: snap(), today: T0 });
  assert.deepEqual(r.raisons, ["jamais_date"]);
  assert.equal(r.modifie_le, null);
  assert.equal(r.empreinte, snapshotPrint(snap()));
  assert.match(r.phrase, /jamais été revu/);
});

test("scénario 2 : palier du samedi appliqué après la dernière revue → signalé avec sa date ; rien quand tout est à jour", () => {
  const base = snap({}, "2026-09-28T09:00");
  assert.equal(contextReview({ profileAt: "2026-09-28T09:00", base, current: snap(), today: T0 }), null, "à jour, moins de 30 jours");
  const targets = { ...DEFAULT_TARGETS, carbs: DEFAULT_TARGETS.carbs + 25 };
  const now = snap({ targets });
  const hist = [{ date: "2026-10-03", kcal: now.cibles.kcal, prevKcal: base.cibles.kcal, source: "palier" }];
  const r = contextReview({ profileAt: "2026-09-28T09:00", base, current: now, targetHistory: hist, today: T0 });
  assert.deepEqual(r.raisons, ["changements"]);
  assert.deepEqual(r.changements.map((c) => c.quoi), ["palier", "cibles"]);
  assert.equal(r.changements[0].phrase, `Palier du samedi appliqué le 2026-10-03 : ${base.cibles.kcal} kcal → ${now.cibles.kcal} kcal`);
  assert.match(r.changements[1].phrase, /G 205 → 230 g/);
  assert.equal(r.phrase, "2 changements dans PROTOCOLE depuis la dernière revue du contexte du coach (2026-09-28) : voir « changements ».");
});

test("changements : phase, poids cible, jours et matchs de basket, programme ; un changement annulé ne compte plus", () => {
  const base = snap();
  const now = snap({ phase: "seche", basketSchedule: { weekly: [3, 4], matchDates: ["2026-10-11", "2026-10-25"] }, programme: "p2" });
  const c = contextChanges(base, now, []);
  assert.deepEqual(c.map((x) => x.quoi), ["phase", "objectif", "basket", "basket", "programme"]);
  assert.equal(c[0].phrase, "Phase : Recomposition → Sèche");
  assert.equal(c[1].phrase, `Poids cible : aucun → 93 kg`);
  assert.equal(c[2].phrase, "Jours de basket : mercredi, vendredi → mercredi, jeudi");
  assert.equal(c[3].phrase, "Match de basket ajouté : 2026-10-25");
  // Cibles montées puis redescendues : la photo est le seul juge.
  assert.deepEqual(contextChanges(base, snap(), [{ date: "2026-10-01", kcal: 3000, prevKcal: 2800, source: "manual" }]), []);
});

test("30 jours sans revue → « 30_jours » ; la revue la plus récente (modification ou « non ») compte", () => {
  const old = snap({}, "2026-09-01T10:00");
  const r = contextReview({ profileAt: "2026-08-20T10:00", base: old, current: snap(), today: T0 });
  assert.deepEqual(r.raisons, ["30_jours"]);
  assert.equal(r.revu_le, "2026-09-01 10:00");
  assert.equal(r.modifie_le, "2026-08-20 10:00");
  assert.match(r.phrase, /pas été revu depuis 33 jours/);
  assert.equal(contextReview({ profileAt: "2026-08-20T10:00", base: snap({}, "2026-10-01T08:00"), current: snap(), today: T0 }), null);
});

test("horodatage local et affichage", () => {
  assert.equal(localStamp(new Date(2026, 10, 28, 7, 5).getTime()), "2026-11-28T07:05");
  assert.equal(showStamp("2026-11-28T07:05"), "2026-11-28 07:05");
  assert.equal(showStamp(null), null);
});

// --- Lectures : notes, contexte, carnet, signal ---------------------------------------------------

test("scénario 1 : la note du matin est dans sport_du_jour, forme et brief, avec la règle NOTES", () => {
  const notes = [{ date: T0, text: "Mal dormi, le genou tire un peu." }, { date: d(3), text: "deux verres hier" }, { date: d(7), text: "trop vieille" }, { date: shiftDateKey(T0, 1), text: "demain" }];
  for (const s of ["sport_du_jour", "forme", "brief"]) {
    const r = reading(s, {}, { notes });
    assert.deepEqual(r.faits.notes_7j, [{ date: d(3), texte: "deux verres hier" }, { date: T0, texte: "Mal dormi, le genou tire un peu." }], s);
    assert.ok(r.regles.includes("NOTES : "), s);
  }
  assert.ok(!reading("macros", {}, { notes }).regles.includes("NOTES : "), "macros inchangé");
  assert.ok(!("notes_7j" in reading("macros", {}, { notes }).faits));
});

test("notes plafonnées : 400 caractères par note, 1 500 au total (les plus anciennes tombent)", () => {
  const notes = Array.from({ length: 7 }, (_, i) => ({ date: d(6 - i), text: `${i}`.repeat(500) }));
  const r = recentNotes(notes, T0);
  assert.ok(r.every((n) => n.texte.length === NOTE_MAX_CHARS && n.texte.endsWith("…")));
  assert.ok(r.reduce((s, n) => s + n.texte.length, 0) <= NOTES_MAX_CHARS);
  assert.equal(r.at(-1).date, T0, "la plus récente reste");
});

test("periode : colonne « note » (200 caractères au plus) sur les jours passés et aujourd'hui", () => {
  const notes = [{ date: d(1), text: "n".repeat(300) }, { date: T0, text: "ok" }];
  const f = reading("periode", { demande: { du: d(2), au: T0 } }, { notes }).faits;
  assert.equal(f.jours[0].note, undefined);
  assert.equal(f.jours[1].note.length, PERIOD_NOTE_MAX);
  assert.equal(f.jours[2].note, "ok");
});

test("scénario 4 : lire le contexte — texte, phrases, taille, dates, règle « résumez »", () => {
  const r = reading("contexte", { contexte: { texte: PROFIL, modifie_le: "2026-10-01 08:00", revu_le: "2026-10-01 08:00" } });
  assert.equal(r.faits.texte, PROFIL);
  assert.equal(r.faits.caracteres, PROFIL.length);
  assert.equal(r.faits.limite, 1500);
  assert.ok(r.faits.phrases.includes(ESCALADE));
  assert.equal(r.faits.modifie_le, "2026-10-01 08:00");
  assert.deepEqual(r.manque, []);
  assert.ok(r.regles.includes("CONTEXTE ET CARNET : résumez"));
});

test("scénario 7 : lire le carnet — texte et derniers jours versés", () => {
  const r = reading("carnet", { verse: { derniere: d(1), dates: { [d(2)]: "x", [d(1)]: "y" } } });
  assert.equal(r.faits.texte, "Carnet : genou stable, HSR semaine 6.");
  assert.deepEqual(r.faits.derniers_versements, [d(2), d(1)]);
  assert.ok(r.regles.includes("CONTEXTE ET CARNET"));
});

test("scénario 3 : signal en tête de chaque lecture (brief compris) avec la règle REVUE ; absent sans signal", () => {
  const revue = contextReview({ current: snap(), today: T0 });
  for (const s of ["brief", "sport_du_jour", "macros", "contexte", "periode"]) {
    const r = reading(s, { revue, demande: { du: d(1), au: T0 } });
    assert.deepEqual(r.contexte_a_revoir, revue, s);
    assert.ok(r.regles.includes("CONTEXTE À REVOIR"), s);
    assert.ok(r.regles.includes("jamais pendant une séance en cours"), `${s} : scénario 8 dit à JEFFREY`);
  }
  const plain = reading("brief");
  assert.deepEqual(Object.keys(plain), ["date", "regles", "faits", "manque"]);
  assert.ok(!plain.regles.includes("CONTEXTE À REVOIR"));
});

// --- Carnet versé par JEFFREY ---------------------------------------------------------------------

test("scénario 6 : un versement par jour et par date ; refus propres", () => {
  const ok = checkVerse({ date: d(1), echanges: " Monsieur : quelle séance ? " }, { today: T0, verse: {} });
  assert.deepEqual(ok, { ok: true, date: d(1), echanges: "Monsieur : quelle séance ?" });
  const v = markVerse({}, d(1), "2026-10-04T08:00");
  assert.equal(checkVerse({ date: d(1), echanges: "x" }, { today: T0, verse: v }).code, "deja_verse");
  assert.equal(checkVerse({ date: d(2), echanges: "x" }, { today: T0, verse: v }).code, "trop_ancien");
  assert.equal(checkVerse({ date: T0, echanges: "x" }, { today: T0, verse: v }).ok, true, "aujourd'hui permis");
  assert.equal(checkVerse({ date: shiftDateKey(T0, 1), echanges: "x" }, { today: T0, verse: {} }).code, "date_invalide");
  assert.equal(checkVerse({ date: d(7), echanges: "x" }, { today: T0, verse: {} }).code, "date_invalide");
  assert.equal(checkVerse({ date: "2026-02-30", echanges: "x" }, { today: T0, verse: {} }).code, "date_invalide");
  assert.equal(checkVerse({ date: d(1), echanges: "   " }, { today: T0, verse: {} }).code, "texte_vide");
  assert.equal(checkVerse({ date: d(1), echanges: "a".repeat(VERSE_MAX_CHARS + 1) }, { today: T0, verse: {} }).code, "texte_trop_long");
  assert.equal(checkVerse({ date: d(1), echanges: "a".repeat(VERSE_MAX_CHARS) }, { today: T0, verse: {} }).ok, true);
});

test("marqueur des versements : 30 dates gardées, la plus récente retenue", () => {
  let v = {};
  for (let i = 40; i >= 1; i--) v = markVerse(v, d(i), "t");
  assert.equal(Object.keys(v.dates).length, 30);
  assert.equal(v.derniere, d(1));
});

test("requête de versement : faits et carnet actuels, échanges, changements ; pas de réponse à Monsieur", () => {
  const coach = buildCoachPrompt({ weight: [], sleep: [], training: [], knee: [], macros: [], notes: [], steps: [], targets: DEFAULT_TARGETS, phase: "recomposition", foodLog: [], foodOverrides: {}, profile: PROFIL, journal: "Carnet ancien.", basketSchedule: BS, weeklyPlan: [] }, "");
  const req = buildVerseRequest({ facts: coach.facts, allowed: { aujourdhui: [], demain: [] }, date: d(1), echanges: "Monsieur : j'ai mal au genou.", changements: [{ quoi: "palier", phrase: "Palier du samedi appliqué le 2026-10-03 : 2 700 kcal → 2 800 kcal" }] });
  const sys = req.system[0].text;
  assert.ok(sys.includes(PROFIL) && sys.includes("Carnet ancien.") && sys.includes("DONNÉES DU MOMENT"));
  const user = req.messages[0].content[0].text;
  assert.ok(user.includes(`du ${d(1)}`) && user.includes("Monsieur : j'ai mal au genou.") && user.includes("Palier du samedi appliqué"));
  assert.match(user, /Écrivez seulement le nouveau carnet/);
});

test("réponse du versement : marqueur retiré, plafond dur, vide = rien ; splitCarnet inchangé", () => {
  assert.equal(readVerseReply(`${CARNET_MARK}\nGenou 2/10.`), "Genou 2/10.");
  assert.equal(readVerseReply("  Genou 2/10.  "), "Genou 2/10.");
  assert.equal(readVerseReply(" "), null);
  assert.ok(readVerseReply(`${"Ligne de carnet.\n".repeat(200)}`).length <= CARNET_HARD_LIMIT);
  assert.deepEqual(splitCarnet(`Conseil.\n${CARNET_MARK}\nCarnet.`), { advice: "Conseil.", journal: "Carnet." });
  assert.deepEqual(splitCarnet("Sans carnet."), { advice: "Sans carnet.", journal: null });
});
