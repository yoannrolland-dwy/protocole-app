// Score de sommeil (0-100) et score d'énergie façon Samsung Health.
//
// Samsung Health calcule ses deux scores avec des formules qu'il ne publie pas et ne les écrit
// pas dans Health Connect. Ce module les RECONSTRUIT à partir de ce que Health Connect donne
// (phases de sommeil, FC pendant la nuit, pas). Version du 07/12/2026, réglée sur 15 jours de
// vrais scores Samsung de Yoann et sur les facteurs que Samsung affiche
// (écrans « Facteurs du score ») ; elle remplace la grille maison du 05/09/2026. Les chiffres
// de réglage sont hors du dépôt (données de santé).
//
// Limites connues, mesurées sur ces 15 jours :
// - sommeil : Samsung compte aussi la latence d'endormissement, que Health Connect ne transmet
//   pas (ses phases commencent toutes par un peu de sommeil léger) ; une nuit à latence longue
//   reste invisible ici (c'est le plus gros écart observé) ;
// - énergie : Samsung compte aussi la variabilité cardiaque (VFC) et la température de la peau,
//   absentes de Health Connect ; la FC de nuit, qui varie avec la VFC, sert de substitut.
// - Hors de la plage observée (nuits d'à peu près 6 h à 8 h, veilles d'au moins 10 000 pas), les
//   courbes sont des hypothèses : elles sont signalées comme telles là où elles s'appliquent.
//
// Purs, testables en Node, aucune dépendance React/DOM.

import { shiftDateKey, fmtHM } from "./dateUtils.js";

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// ---------- Score de sommeil (0-100) ----------
//
// Facteurs Samsung : durée réelle, sommeil profond, paradoxal, éveil, latence (absente ici).
// Sur les 15 nuits, la durée réelle explique l'essentiel : environ +4 points par heure, 82 à
// 6 h (Samsung passe de « Correct » à « Bon » vers 6 h 30-6 h 45).
// HYPOTHÈSE sous 6 h (presque aucune nuit observée en dessous) : pente de 12 points par heure, pour
// qu'une nuit de 4 h ne passe jamais pour une nuit correcte.
function sleepDurationPoints(hours) {
  const h = Math.min(hours, 9);
  return h >= 6 ? 82 + 4 * (h - 6) : 82 - 12 * (6 - h);
}

// Retraits pour les phases, seulement quand elles sortent de la norme (une nuit ordinaire n'en
// subit aucun). Ancrés sur les libellés Samsung : paradoxal vers 15 % du sommeil « Correct », vers
// 25 % « Bon » ; éveil d'une vingtaine de minutes « Excellent », d'une cinquantaine « Bon ».
function sleepStagePenalty(night) {
  const asleep = night.hours * 60;
  if (!(asleep > 0) || night.rem == null) return 0;
  const remShare = night.rem / asleep;
  const deepShare = (night.deep ?? 0) / asleep;
  return clamp((0.20 - remShare) / 0.05, 0, 1) * 4      // paradoxal sous 20 %
    + clamp(((night.awake ?? 0) - 35) / 30, 0, 1) * 4    // éveil au-delà de 35 min
    + clamp((0.08 - deepShare) / 0.04, 0, 1) * 4;        // profond sous 8 % (hypothèse)
}

/**
 * @param night entrée de `sleepLog` pour LA nuit à noter : `{ hours, deep?, rem?, awake? }`
 *              (`hours` = sommeil réel ; les phases en minutes, quand Health Connect les donne).
 * @returns un score 0-100, ou `null` si aucune durée connue pour cette nuit. Sans le détail des
 *          phases (saisie manuelle, nuit ancienne), le score ne repose que sur la durée.
 */
export function computeSleepScore(night) {
  if (!night || night.hours == null) return null;
  return Math.round(clamp(sleepDurationPoints(night.hours) - sleepStagePenalty(night), 0, 100));
}

// ---------- Mauvaise nuit (07/12/2026) ----------
//
// Règle de Yoann du 07/12/2026, qui remplace « short sleeper » (« on oublie short sleeper, ça va
// me pousser à privilégier le sommeil et la récupération ») : une nuit est mauvaise sous 6 h de
// sommeil réel, OU avec une note de qualité de 2/4 ou moins (sommeil haché). Seule source de
// cette règle pour le recommandeur et le Coach.
export const POOR_NIGHT_HOURS = 6;
export const isPoorNight = (n) => !!n && n.hours != null
  && (n.hours < POOR_NIGHT_HOURS || (n.quality != null && n.quality <= 2));

// Libellé par palier de score (0-100) : les mêmes que Samsung Health (85 « Excellent », 75 « Bon »,
// vérifiés sur ses captures), pour le sommeil comme pour l'énergie.
const SCORE_LABEL_BANDS = [[85, "Excellent"], [75, "Bon"], [60, "Correct"], [0, "Risque"]];
export function scoreLabel(v) {
  if (v == null) return null;
  return SCORE_LABEL_BANDS.find(([min]) => v >= min)?.[1] ?? "Risque";
}

// Étoiles de qualité d'une nuit (09/12/2026, choix de Yoann) : elles suivent le score de sommeil,
// mêmes paliers que les libellés (4 « Excellent », 3 « Bon », 2 « Correct », 1 « Risque »).
// Remplace l'ancienne grille durée + efficacité calculée côté Android, restée sur « short
// sleeper » (4 étoiles dès 6 h). Limite connue : la latence d'endormissement, que Samsung compte,
// n'est pas dans Health Connect ; une nuit à longue latence garde donc une note trop haute.
export function qualityFromScore(v) {
  if (v == null) return null;
  return 4 - Math.min(3, SCORE_LABEL_BANDS.findIndex(([min]) => v >= min));
}

// ---------- Score d'énergie (4 modules sur 90 pts, + sieste) ----------
//
// Facteurs Samsung : FC au repos, VFC au repos (absente), activité de la veille, régularité de
// l'activité, durée moyenne du sommeil, régularité de sa durée, régularité des horaires,
// chronométrage, température de la peau (absente). Un jour où tout est « Excellent » vaut 90 chez
// Samsung (07/12/2026) : c'est le total quand aucun module ne perd de point. La sieste ajoute
// jusqu'à 5 points (plafond 100).

const MODULE_MAX = { rhr: 30, steps: 25, sleep: 25, regularity: 10, nap: 5 };

// Valeurs d'un champ sur les `days` jours précédant (mais JAMAIS incluant) `t0` : comparer une
// valeur à une moyenne qui la contient déjà biaiserait la comparaison vers « dans la norme ».
function trailingValues(log, key, t0, days = 7) {
  const vals = [];
  for (let k = 1; k <= days; k++) {
    const e = (log || []).find((x) => x.date === shiftDateKey(t0, -k));
    if (e && e[key] != null) vals.push(e[key]);
  }
  return vals;
}
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((v) => (v - m) ** 2))); };
const round1 = (x) => Math.round(x * 10) / 10;

// FC pendant la nuit comparée à la moyenne des 7 nuits précédentes. Samsung marque « Attention »
// dès +3 bpm environ, avec une baisse qui plafonne quand l'écart grandit.
// Retrait : 2,5 points par bpm entre +0,5 et +3,3, puis 1,2 par bpm au-delà.
function scoreRhrModule(rhrLog, t0) {
  const base = { key: "rhr", label: "FC pendant la nuit", max: MODULE_MAX.rhr };
  const today = (rhrLog || []).find((e) => e.date === t0);
  if (!today || today.bpm == null) return { ...base, points: null, reason: "FC de la nuit indisponible." };
  const prev = trailingValues(rhrLog, "bpm", t0);
  if (prev.length < 3) return { ...base, points: null, reason: "Pas assez d'historique de FC (7 j) pour une moyenne fiable." };
  const avg7 = mean(prev);
  const diff = today.bpm - avg7;
  const pen = 2.5 * clamp(diff - 0.5, 0, 2.8) + 1.2 * Math.max(0, diff - 3.3);
  const d = Math.round(diff * 10) / 10;
  return { ...base, points: Math.round(clamp(MODULE_MAX.rhr - pen, 0, MODULE_MAX.rhr)), bpm: today.bpm, avg7: round1(avg7),
    reason: `${today.bpm} bpm contre ${round1(avg7)} en moyenne sur 7 j (${d >= 0 ? "+" : ""}${d}).` };
}

// Pas de la veille. Samsung marque « Attention » le lendemain d'une très grosse journée (beaucoup
// de pas et plusieurs séances) : l'excès d'activité coûte, à partir de 14 000 pas, jusqu'à 8 points.
// HYPOTHÈSE (aucune journée observée sous 10 000 pas) : une veille très peu active coûte aussi,
// jusqu'à 6 points à 0 pas, à partir de 6 000.
function scoreStepsModule(stepsLog, t0) {
  const base = { key: "steps", label: "Activité de la veille", max: MODULE_MAX.steps };
  const entry = (stepsLog || []).find((e) => e.date === shiftDateKey(t0, -1));
  if (!entry || entry.count == null) return { ...base, points: null, reason: "Pas de la veille non renseignés." };
  const c = entry.count;
  const pen = clamp((c - 14000) / 2500, 0, 1) * 8 + clamp((6000 - c) / 6000, 0, 1) * 6;
  const note = c > 14000 ? " : grosse journée, récupération à surveiller" : c < 6000 ? " : journée peu active" : "";
  return { ...base, points: Math.round(MODULE_MAX.steps - pen), count: c, reason: `${c.toLocaleString("fr-FR")} pas hier${note}.` };
}

// Nuits des 7 derniers jours, nuit de `t0` comprise (au moins 3, dont celle de `t0`).
function recentNights(sleepLog, t0) {
  const nights = [];
  for (let k = 0; k < 7; k++) {
    const e = (sleepLog || []).find((x) => x.date === shiftDateKey(t0, -k));
    if (e && e.hours != null) nights.push(e);
  }
  return nights;
}

// Sommeil : la nuit précédente, la durée moyenne sur 7 nuits et la régularité de cette durée.
// - Nuit précédente : sur les 15 jours de réglage, l'énergie Samsung suit le score de la nuit ;
//   retrait de 0,8 point par point sous 86, 10 au plus.
// - HYPOTHÈSES (toutes les semaines observées sont « Excellent ») : retrait de
//   8 points par heure sous 6 h 30 de moyenne, et jusqu'à 5 points quand les durées varient de
//   plus d'une heure. Le module ne descend jamais sous 0.
function scoreSleepModule(sleepLog, t0) {
  const base = { key: "sleep", label: "Sommeil", max: MODULE_MAX.sleep };
  const nights = recentNights(sleepLog, t0);
  const last = nights.find((n) => n.date === t0);
  if (!last) return { ...base, points: null, reason: "Nuit précédente non renseignée." };
  if (nights.length < 3) return { ...base, points: null, reason: "Pas assez de nuits sur 7 j pour une moyenne fiable." };
  const hours = nights.map((n) => n.hours);
  const avg = mean(hours), spread = sd(hours);
  const lastScore = computeSleepScore(last);
  const pen = clamp((86 - lastScore) * 0.8, 0, 10) + clamp((6.5 - avg) * 8, 0, 20) + clamp((spread - 1) * 4, 0, 5);
  return { ...base, points: Math.round(clamp(MODULE_MAX.sleep - pen, 0, MODULE_MAX.sleep)), avgHours: round1(avg), lastScore,
    reason: `Nuit à ${lastScore}/100 ; ${fmtHM(avg)} en moyenne sur ${nights.length} nuits, à ±${Math.round(spread * 60)} min près.` };
}

// Régularité des heures de coucher sur 7 nuits (champ `bed`, "HH:MM", lu depuis le 07/12/2026).
// Écart moyen à l'heure de coucher médiane : une seule nuit hors norme ne fait pas tout basculer
// (Samsung garde « Excellent » une semaine avec un coucher très tardif, et une énergie haute pour
// des couchers à plus d'une heure de l'heure habituelle). HYPOTHÈSE : rien ne se perd sous
// 1 h 30 d'écart moyen, jusqu'à 10 points à 2 h 30.
const minutesFromNoon = (hm) => { const [h, m] = hm.split(":").map(Number); const v = h * 60 + m; return v < 720 ? v + 1440 : v; };
const median = (a) => { const s = [...a].sort((x, y) => x - y); const k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
function scoreRegularityModule(sleepLog, t0) {
  const base = { key: "regularity", label: "Régularité des couchers", max: MODULE_MAX.regularity };
  const beds = recentNights(sleepLog, t0).filter((n) => typeof n.bed === "string").map((n) => minutesFromNoon(n.bed));
  if (beds.length < 3) return { ...base, points: null, reason: "Heures de coucher pas encore connues sur 3 nuits." };
  const mid = median(beds);
  const spread = mean(beds.map((b) => Math.abs(b - mid)));
  const pen = clamp((spread - 90) / 60, 0, 1) * MODULE_MAX.regularity;
  return { ...base, points: Math.round(MODULE_MAX.regularity - pen), reason: `Couchers à ${Math.round(spread)} min en moyenne de l'heure habituelle, sur ${beds.length} nuits.` };
}

// Bonus sieste (23/09/2026) : une sieste courte redonne un vrai regain de vigilance. Module à
// part, additif et plafonné bas (5 pts). Plein effet dès 20 min ; au-delà de 90 min, pas plus.
// Jamais `null` (l'absence de sieste est un fait connu) : ce module ne bloque jamais le total.
function scoreNapModule(napLog, t0) {
  const nap = (napLog || []).find((e) => e.date === t0);
  if (!nap || !nap.minutes) return { key: "nap", label: "Sieste", max: MODULE_MAX.nap, points: 0, reason: "Pas de sieste aujourd'hui." };
  const points = nap.minutes > 90 ? MODULE_MAX.nap : Math.round(Math.min(1, nap.minutes / 20) * MODULE_MAX.nap);
  return { key: "nap", label: "Sieste", max: MODULE_MAX.nap, points, minutes: nap.minutes,
    reason: `${fmtHM(nap.minutes / 60)} de sieste aujourd'hui — regain de vigilance.` };
}

/**
 * @param t0       date (yyyy-MM-dd) du matin noté — "hier" pour les pas, "cette nuit" pour
 *                 le sommeil, sont dérivés de `t0`.
 * @param rhrLog   journal FC de nuit `{ date, bpm }` (Health Connect, natif seulement).
 * @param sleepLog journal sommeil `{ date, hours, quality?, bed?, … }`.
 * @param stepsLog journal pas `{ date, count }`.
 * @param napLog   journal siestes `{ date, minutes }` (Health Connect, natif seulement).
 * @returns `{ status: "ok", total, modules }` ou `{ status: "insufficient", modules }` —
 *          jamais un total inventé si un module manque de donnée.
 */
export function computeEnergyScore(t0, { rhrLog, sleepLog, stepsLog, napLog } = {}) {
  const modules = [
    scoreRhrModule(rhrLog, t0),
    scoreSleepModule(sleepLog, t0),
    scoreStepsModule(stepsLog, t0),
    scoreRegularityModule(sleepLog, t0),
    scoreNapModule(napLog, t0),
  ];
  const allOk = modules.every((m) => m.points != null);
  if (!allOk) return { status: "insufficient", modules };
  return { status: "ok", total: Math.min(100, modules.reduce((a, m) => a + m.points, 0)), modules };
}
