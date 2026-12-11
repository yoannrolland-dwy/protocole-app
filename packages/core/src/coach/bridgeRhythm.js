// Pont PROTOCOLE → JEFFREY : rythme des protéines (11/12/2026, lot 2 de la proactivité de Jeffrey,
// cadrage jeffrey-app/docs/cadrage/PROACTIVITE.md, D13, D32 à D34, S40 à S45, §5 ter). Contrat :
// docs/suivi-jeffrey/2026-12-11-proactivite-sante-rythme.md. Sujet `rythme` du pont, lecture seule.
//
// PROTOCOLE calcule, Jeffrey dit (D13) : ici, seulement les chiffres. Le seuil de 30 g (D34) et la
// règle « moins de 4 jours avec repas sur 7 = pas de rythme » (S45) sont appliqués par Jeffrey.
//
// « Mangé » (D32, décision de Yoann « Par les horaires ») : rien à cocher, faux si Monsieur saute un
// repas saisi.
// - Repas à horaire (MEAL_WINDOWS : petit-déjeuner, déjeuner, goûter, dîner) : mangé quand la fin de
//   son horaire est passée (à 14:00 le déjeuner compte ; pendant 12:00-14:00, pas encore).
// - Pré-training et post-training : mangés une fois la séance du jour enregistrée (S44).
// - Extra : mangé dès qu'il est saisi.
// Rythme attendu (D33, « Tes habitudes ») : sur les 7 jours d'avant (aujourd'hui exclu), la part des
// protéines de la journée déjà mangée à la même heure, mêmes règles appliquées à chaque jour :
// - séance « enregistrée » à cette heure = finie à cette heure (début + durée ; sans durée connue,
//   une heure, durée par défaut du carnet ; sans heure de début, jamais comptée avant la fin du jour) ;
// - Extra « saisi » à cette heure = saisi avant cette heure ce jour-là (`at`, heure locale ; sans
//   `at`, compté).
// Un jour sans protéines saisies n'entre ni dans la part ni dans le compte des jours.

import { MEALS, MEAL_WINDOWS, entriesFor, totals, resolveLog } from "../nutrition/foodStore.js";
import { shiftDateKey } from "../dateUtils.js";

/** Nombre de jours regardés pour le rythme habituel (D33). */
export const RYTHME_DAYS = 7;
/** Durée prise pour une séance sans durée enregistrée (muscu : seule l'heure de début est notée). */
export const DEFAULT_SESSION_MIN = 60;

const HOUR_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const bad = () => Object.assign(new Error("heure invalide"), { code: "inconnu" });
const toMin = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
const round1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
const LABEL = Object.fromEntries(MEALS.map((m) => [m.key, m.label]));

/** Heure « HH:MM » demandée, sinon `fallback` (heure du calcul). Une heure mal écrite → « inconnu ». */
export function checkHour(h, fallback) {
  if (h == null || h === "") return fallback;
  if (typeof h !== "string" || !HOUR_RE.test(h)) throw bad();
  return h;
}

/** Séance du jour `date` « enregistrée » à `heure` : aujourd'hui, présente dans le journal ; un jour
 *  passé, finie à cette heure (voir l'en-tête). */
export function sessionDoneBy(training, date, heure, isToday) {
  const rows = (training || []).filter((t) => t?.date === date);
  if (isToday) return rows.length > 0;
  return rows.some((t) => {
    if (typeof t.start !== "string" || !/^\d{2}:\d{2}$/.test(t.start)) return false;
    const dur = Number(t.duration) > 0 ? Number(t.duration) : DEFAULT_SESSION_MIN;
    return toMin(t.start) + dur <= toMin(heure);
  });
}

/** Extra saisi le jour `date` avant `heure` (heure locale du téléphone) ; sans `at`, compté. */
function savedBy(entry, date, heure) {
  if (!entry.at) return true;
  const t = new Date(entry.at);
  if (Number.isNaN(t.getTime())) return true;
  const [y, m, d] = date.split("-").map(Number);
  return t.getTime() <= new Date(y, m - 1, d, Number(heure.slice(0, 2)), Number(heure.slice(3, 5))).getTime();
}

/** Une ligne du journal compte-t-elle comme mangée à `heure` ? (règles D32, voir l'en-tête.) */
export function eatenAt(entry, { date, heure, isToday, sessionDone }) {
  const w = MEAL_WINDOWS[entry.meal];
  if (w) return toMin(heure) >= toMin(w.fin);
  if (entry.meal === "pretraining" || entry.meal === "posttraining") return sessionDone;
  if (entry.meal === "autre") return isToday ? true : savedBy(entry, date, heure);
  return false;
}

/** Protéines d'un jour : total saisi et part mangée à `heure`. */
function dayProteins(food, training, date, heure, isToday) {
  const all = entriesFor(food, date);
  const sessionDone = sessionDoneBy(training, date, heure, isToday);
  const eaten = all.filter((e) => eatenAt(e, { date, heure, isToday, sessionDone }));
  const te = totals(eaten);
  return { total: totals(all).prot, mange: te.prot, incomplet: te.missing.prot > 0, comptes: new Set(eaten.map((e) => e.meal)) };
}

/**
 * Faits du sujet `rythme` (chiffres en grammes, arrondis à 0,1 ; parts entre 0 et 1, à 0,01).
 * `data` : { foodLog, overrides, training } ; `today` : « AAAA-MM-JJ » ; `heure` : « HH:MM » ;
 * `cible` : protéines du jour (g) ou null.
 */
export function proteinRhythm({ foodLog, overrides, training } = {}, { today, heure, cible }) {
  const food = resolveLog(foodLog || [], overrides);
  const t = dayProteins(food, training, today, heure, true);
  const jours = [];
  for (let i = 1; i <= RYTHME_DAYS; i++) {
    const date = shiftDateKey(today, -i);
    const p = dayProteins(food, training, date, heure, false);
    jours.push({ date, part: p.total > 0 ? Math.round((p.mange / p.total) * 100) / 100 : null });
  }
  const parts = jours.map((j) => j.part).filter((p) => p != null);
  const part = parts.length ? Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100) / 100 : null;
  const attendu = part != null && cible != null ? round1(part * cible) : null;
  const mange = round1(t.mange);
  const ecart = attendu != null ? round1(mange - attendu) : null;
  return {
    heure,
    cible_proteines: cible ?? null,
    proteines_mangees: mange,
    ...(t.incomplet ? { mangees_incompletes: true } : {}),
    repas_comptes: MEALS.filter((m) => t.comptes.has(m.key)).map((m) => m.label),
    part_habituelle: part,
    proteines_attendues: attendu,
    ecart,
    retard: ecart != null ? Math.max(0, round1(-ecart)) : null,
    jours_avec_repas: parts.length,
    jours,
    // Repas à horaire pas encore passés à cette heure (saisis ou non) : « il vous reste… » (S40).
    repas_a_venir: Object.keys(MEAL_WINDOWS).filter((k) => toMin(heure) < toMin(MEAL_WINDOWS[k].fin)).map((k) => LABEL[k]),
  };
}
