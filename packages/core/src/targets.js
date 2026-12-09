// Cibles macro / fenêtre d'objectif temporaire / dépense énergétique adaptative. Extrait de
// src/App.jsx (apps/perso) le 05/08/2026, chantier RawCare Phase 0. `isCutWindow` est arrivé
// au jalon 5 (le recommandeur en avait besoin) ; le reste arrive au jalon 6. Pur, contenu
// inchangé.

import { today, daysBetween, round } from "./dateUtils.js";
import { resolveLog, totals, entriesFor } from "./nutrition/foodStore.js";
import { computeTDEE, mergeKcalSeries, tdeeOverWindow, recompReading } from "./tdee.js";

// `cut` = fenêtre d'objectif temporaire (sèche avant vacances). Rangée DANS `targets`
// plutôt que dans une constante de module, pour deux raisons : elle devient éditable dans
// les Réglages (avant, changer une date imposait un rebuild), et elle voyage avec la prop
// `targets` déjà passée partout — aucune nouvelle prop à faire circuler.
// `enabled: false` la neutralise sans perdre les valeurs, pour la réactiver plus tard.
export const DEFAULT_TARGETS = {
  protein: 215, carbs: 205, fat: 80, fiber: 35, water: 2000, weightMaintenance: 96,
  cut: { enabled: true, start: "2026-07-27", end: "2026-08-18", protein: 220, carbs: 185, fat: 65, fiber: 35 },
};

// Bonus d'eau d'un jour où une séance Basket est loggée, ajouté à la cible de base. +1 L
// jusqu'au 09/12/2026, ramené à +0,5 L à la demande de Yoann (à 3 L, il urinait beaucoup
// trop) : 2,5 L avec la base de 2 L. Seule source de cette règle : tous les écrans, la
// montre, le Coach et le pont JEFFREY passent par `waterTargetFor`.
export const BASKET_WATER_BONUS = 500;
export const waterTargetFor = (base, basket) => base + (basket ? BASKET_WATER_BONUS : 0);

export const PHASES = {
  seche:       { label: "Sèche",       target: 93, msg: "Déficit modéré. Protéines hautes (≥ 2,2 g/kg) pour préserver le muscle en descendant vers 93 kg." },
  maintenance: { label: "Maintenance", target: null, msg: "Équilibre calorique. Protéines hautes maintenues. Poids cible éditable." },
  prise:       { label: "Prise",       target: 95, msg: "Léger surplus (~+10 %). Protéines hautes. Gain propre vers 95 kg (plafond de phase)." },
  // Recomposition (chantier R, 02/10/2026) : perte de gras lente + prise de muscle. Phase
  // AJOUTÉE, pas un renommage de Maintenance (apps/public lit PHASES, un compte stocké en
  // "maintenance" planterait). `noTarget` : aucun poids cible, et surtout PAS de repli sur
  // `weightMaintenance` — le pilotage se fait sur la moyenne glissante 7 j (voir
  // `weightTrend7`), jamais sur un chiffre à atteindre.
  recomposition: {
    label: "Recomposition", target: null, noTarget: true,
    msg: "Perte de gras lente + prise de muscle. Pas de poids cible : pilotage par la moyenne 7 j et le palier de la semaine.",
    // Règles de coaching attachées à la phase (chantier R, R4, 02/10/2026) : injectées dans le
    // `system` du Coach IA (quotidien + bilan) tant que la phase est active, disparaissent en
    // changeant de phase — comme le bloc sèche. Partage code/profil décidé par Yoann : ici le
    // STRUCTUREL (ce que l'app sait), les chiffres personnels (kg/sem, taille des paliers)
    // vivent dans le moteur `palier.js`, le texte d'objectif dans son contexte permanent.
    // Contenu propre à Yoann (HSR genou, règle de mauvaise nuit) : la phase est masquée du picker
    // apps/public (voir Onboarding.jsx), ce texte ne peut donc pas atteindre un bêta-testeur.
    coach: "Recomposition corporelle : juge la tendance sur la moyenne glissante 7 j comparée aux semaines précédentes, jamais sur un poids isolé ; un poids stable n'est JAMAIS un échec (le corps change sans que la balance bouge). Déficit visé 100-300 kcal/j RÉELS (apports loggés − dépense) ; vers 500 kcal/j de déficit les gains de masse maigre sont bloqués (Murphy & Koehler 2022), et une progression en force seule ne prouve pas une prise de muscle. Après chaque hausse de kcal, ignore une petite hausse de poids pendant 14 jours (eau/glycogène). Surcharge progressive : juge surtout le haut du corps ; la leg extension suit le protocole HSR, volontairement plafonnée par la rééduc du genou — une stagnation là-dessus n'est pas un problème à signaler. Protéines : juge la moyenne hebdomadaire contre la cible de l'app, un dépassement ponctuel sans dépassement calorique n'est pas un problème. Sommeil : levier de récupération prioritaire en recomposition. Une nuit de moins de 6 h de sommeil réel, ou de qualité 2/4 ou moins, est une mauvaise nuit : le signaler et privilégier la récupération.",
  },
};
export const phaseTarget = (phase, targets) =>
  PHASES[phase].target != null ? PHASES[phase].target
    : PHASES[phase].noTarget ? null
    : (targets.weightMaintenance ?? 96);

// Tendance de poids sur moyenne glissante 7 j (chantier R, 02/10/2026) : en Recomposition,
// ces chiffres remplacent le poids cible partout (tuile Dashboard, onglet Poids, Coach IA).
// Même calcul que `summary.poids` du Coach IA, qui l'utilise désormais — jamais deux
// moyennes différentes pour la même réalité. Fenêtres en jours calendaires depuis `t0`
// (0-6, 7-13, 14-20), moyenne des pesées présentes, `null` si aucune pesée dans la fenêtre.
// `deltaWeek`/`deltaWeekPrev` = variation en kg d'une semaine à la suivante (positif = prise).
export const weightTrend7 = (weight, t0 = today()) => {
  const avg = (a, b) => {
    const v = weight.filter((e) => { const d = daysBetween(e.date, t0); return d >= a && d <= b; }).map((e) => e.kg).filter((x) => x != null);
    return v.length ? round(v.reduce((s, x) => s + x, 0) / v.length) : null;
  };
  const avg7 = avg(0, 6), avg7prev = avg(7, 13), avg7prev2 = avg(14, 20);
  return {
    avg7, avg7prev, avg7prev2,
    deltaWeek: avg7 != null && avg7prev != null ? round(avg7 - avg7prev, 2) : null,
    deltaWeekPrev: avg7prev != null && avg7prev2 != null ? round(avg7prev - avg7prev2, 2) : null,
  };
};

// Fenêtre d'objectif temporaire : les cibles macro basculent automatiquement dedans, et
// reviennent seules aux cibles de base une fois la date de fin passée. Lit `base.cut`, donc
// les dates comme les cibles sont modifiables depuis les Réglages sans rebuild.
export const isCutWindow = (d, base) => {
  const c = base?.cut;
  return !!c && c.enabled !== false && !!c.start && !!c.end && d >= c.start && d <= c.end;
};
// eau non concernée : la base + le bonus dynamique basket restent inchangés
export const targetsForDate = (d, base) => {
  if (!isCutWindow(d, base)) return base;
  const { protein, carbs, fat, fiber } = base.cut;
  return { ...base, protein, carbs, fat, fiber };
};

// Calories dérivées des macros (P/G/L en 4/4/9, fibres à 2 kcal/g — règlement UE 1169/2011,
// même coefficient que la table CIQUAL et la saisie libre de l'onglet Repas). Sert de repli
// pour une cible (jamais de kcal réelle) ou un jour sans détail per-aliment.
export const kcalFromMacros = (p, c, f, fib = 0) => (p ?? 0) * 4 + (c ?? 0) * 4 + (f ?? 0) * 9 + (fib ?? 0) * 2;
// Calories réelles d'un jour de macroLog quand elles existent (bascule M6, jour alimenté par
// foodLog) — sinon repli sur l'estimation ci-dessus. Ne jamais recalculer en 4/4/9 un jour qui
// a déjà sa vraie valeur mesurée : Repas et Macros doivent toujours afficher le même chiffre.
export const kcalOfEntry = (m) => m?.kcal ?? kcalFromMacros(m?.protein, m?.carbs, m?.fat, m?.fiber);
// Un jour de macroLog porte-t-il un apport ? Une ligne d'eau seule (`{ date, water }`) n'en porte
// pas : la compter pour 0 kcal tirait une moyenne vers le bas (audit du 10/11/2026, point 15).
export const hasIntake = (m) => !!m && (m.kcal != null || m.protein != null || m.carbs != null || m.fat != null);

/**
 * Cible kcal EN VIGUEUR un jour donné (audit du 10/11/2026, point 9). Juger un jour passé contre
 * la cible d'aujourd'hui faisait paraître hors cible tous les jours d'avant un palier.
 * `targetHistory` note chaque changement de kcal : `{ date, kcal, prevKcal }`, `prevKcal` = cible
 * au DÉBUT de ce jour-là. La cible d'un jour est donc le `prevKcal` du premier changement
 * strictement postérieur (repli : le `kcal` du changement précédent) ; sans changement postérieur,
 * c'est la cible actuelle. Un changement vaut pour son jour entier. La fenêtre de sèche garde sa
 * règle (`targetsForDate`). Sans historique : la cible actuelle, comme avant.
 */
export function kcalTargetOn(date, targets, targetHistory) {
  const current = () => { const t = targetsForDate(date, targets); return Math.round(kcalFromMacros(t.protein, t.carbs, t.fat, t.fiber)); };
  if (isCutWindow(date, targets)) return current();
  const hist = (targetHistory || []).filter((h) => h?.date && Number.isFinite(h.kcal)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const i = hist.findIndex((h) => h.date > date);
  if (i < 0) return current();
  if (Number.isFinite(hist[i].prevKcal)) return hist[i].prevKcal;
  return i > 0 ? hist[i - 1].kcal : current();
}

// Semaine ancrée sur le lundi, arithmétique locale pure (mêmes `new Date(y, m-1, d)` que
// `shiftDateKey`/`localDateKey`), jamais un aller-retour par un instant UTC. Un jour sans
// apport connu est ignoré plutôt que compté à 0 — la moyenne porte sur les jours réellement
// loggés (`days`), pour rester honnête sur une semaine partiellement saisie. Factorisé
// (13/09/2026) : `weeklyWeekdayKcalTrend` (lun-ven, historique) et `weeklyKcalTrend` (7 jours,
// voir plus bas) ne diffèrent que par le nombre de jours échantillonnés par semaine.
const dateKeyOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
function weeklyKcalAverages(macros, { weeks = 8, endDate, sampleDays = 7 } = {}) {
  const end = endDate || today();
  const [ey, em, ed] = end.split("-").map(Number);
  const endObj = new Date(ey, em - 1, ed);
  const mondayOffset = (endObj.getDay() + 6) % 7; // lundi=0 ... dimanche=6
  const thisMonday = new Date(endObj);
  thisMonday.setDate(endObj.getDate() - mondayOffset);

  // Jusqu'à `end` compris : un repas planifié pour un jour à venir n'est pas encore mangé (audit du
  // 10/11/2026, point 7). Aujourd'hui reste compté (règle du 13/09/2026). Eau seule : pas un apport.
  const endKey = dateKeyOf(endObj);
  const kcalByDate = new Map(macros.filter((m) => hasIntake(m) && m.date <= endKey).map((m) => [m.date, kcalOfEntry(m)]));
  const dateKey = dateKeyOf;

  const out = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const monday = new Date(thisMonday);
    monday.setDate(thisMonday.getDate() - w * 7);
    let sum = 0, days = 0;
    for (let i = 0; i < sampleDays; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const key = dateKey(d);
      if (kcalByDate.has(key)) { sum += kcalByDate.get(key); days++; }
    }
    out.push({ weekStart: dateKey(monday), avgKcal: days ? Math.round(sum / days) : null, days });
  }
  return out;
}

/**
 * Moyenne des calories du lundi au vendredi, semaine par semaine (onglet Performance,
 * chantier "révision Macro/Performance" du 01/09/2026). Week-ends exclus volontairement —
 * l'objectif était de suivre la semaine de travail sans que les cheat days du week-end ne la
 * lissent. **Gardée telle quelle pour `apps/public`** (même fonction, même comportement) —
 * `apps/perso` est passé à `weeklyKcalTrend` (7 jours) le 13/09/2026, voir plus bas : les
 * cheat meals de Yoann ne suivent pas un jour fixe, donc exclure spécifiquement le week-end
 * n'avait plus de sens pour lui personnellement.
 */
export function weeklyWeekdayKcalTrend(macros, opts = {}) {
  return weeklyKcalAverages(macros, { ...opts, sampleDays: 5 });
}

/**
 * Moyenne des calories sur les 7 jours de la semaine, semaine par semaine (13/09/2026,
 * `apps/perso` uniquement) : une vraie moyenne glissante absorbe un écart ponctuel quel que
 * soit le jour où il tombe, sans avoir à deviner quels jours exclure — contrairement à
 * `weeklyWeekdayKcalTrend`, pensée pour un profil avec des cheat days systématiquement le
 * week-end (pas le cas de Yoann).
 */
export function weeklyKcalTrend(macros, opts = {}) {
  return weeklyKcalAverages(macros, { ...opts, sampleDays: 7 });
}

/**
 * Moyenne de protéines (g/j) par semaine lundi-dimanche, mêmes semaines que `weeklyKcalTrend`
 * (09/10/2026, courbe superposée au graphique de l'onglet Performance). **Les jours TERMINÉS
 * seulement** : aujourd'hui est exclu (journée incomplète, tirerait la moyenne vers le bas, même
 * raison que le correctif TDEE du 13/09/2026). Un jour sans protéines connues est ignoré, jamais
 * compté à 0. `[{ weekStart, avgProtein, days }]`, `avgProtein` null sans aucun jour.
 */
export function weeklyProteinTrend(macros, { weeks = 8, endDate } = {}) {
  const end = endDate || today();
  const [ey, em, ed] = end.split("-").map(Number);
  const endObj = new Date(ey, em - 1, ed);
  const thisMonday = new Date(endObj);
  thisMonday.setDate(endObj.getDate() - ((endObj.getDay() + 6) % 7));
  const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  // Jours TERMINÉS seulement : ni aujourd'hui, ni un jour à venir déjà planifié (point 7).
  const byDate = new Map((macros || []).filter((m) => m.protein != null && m.date < end).map((m) => [m.date, m.protein]));
  const out = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const monday = new Date(thisMonday);
    monday.setDate(thisMonday.getDate() - w * 7);
    let sum = 0, days = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday); d.setDate(monday.getDate() + i);
      const k = key(d);
      if (byDate.has(k)) { sum += byDate.get(k); days++; }
    }
    out.push({ weekStart: key(monday), avgProtein: days ? Math.round(sum / days) : null, days });
  }
  return out;
}

/**
 * Dépense énergétique adaptative (V7) — calculée "maintenant", factorisée pour que l'écran
 * Macros et le Coach IA appellent EXACTEMENT le même calcul (jamais deux chiffres
 * différents pour la même réalité). `foodLog`/`overrides` doivent être lus fraîchement par
 * l'appelant (getSync), jamais mis en cache, pour ne jamais rater une correction ou un
 * repas ajouté entre deux appels — même principe que `buildPrompt`.
 */
/**
 * Kcal réelles par date, fusionnées avec le repli 4/4/9 (voir `mergeKcalSeries`) — extrait de
 * `tdeeNow` (13/09/2026) pour être réutilisé par `tdeeTrend` (onglet TDEE, historique semaine
 * par semaine) sans dupliquer la logique de résolution CIQUAL/OFF/corrections V6.
 *
 * `today`, si fourni, retire du résultat l'entrée de CETTE date (13/09/2026, demande
 * explicite) : une journée en cours n'a jamais un total de kcal complet (repas pas encore
 * pris), donc l'inclure fausserait toute moyenne vers le bas. `computeTDEE`/`meanKcal` sont
 * déjà tolérants aux jours absents (un jour non loggé ne compte simplement pas dans la
 * moyenne) — retirer `today` du résultat suffit, aucun mécanisme supplémentaire nécessaire.
 * Sans effet sur les points passés de `tdeeTrend` (leur fenêtre ne s'étend jamais jusqu'à
 * `today` réel), seul le point du jour même en bénéficie.
 */
export function buildKcalByDate({ foodLog, overrides, macros, today: todayKey }) {
  const resolved = resolveLog(foodLog, overrides);
  const foodKcalByDate = {};
  for (const d of new Set(resolved.map((e) => e.date))) {
    // Un jour où AUCUNE entrée n'a de kcal connue reste absent (repli 4/4/9 le cas échéant)
    // plutôt que faussement compté à 0 — `totals()` sinon renverrait 0 pour une journée
    // entièrement inconnue, ce qui biaiserait la moyenne vers le bas.
    const t = totals(entriesFor(resolved, d));
    if (t.missing.kcal === 0) foodKcalByDate[d] = t.kcal;
  }
  // Totaux dérivés du journal restés sans aucune ligne de journal (jour vidé, audit du 10/11/2026,
  // point 6) : jamais relus en 4/4/9, ce jour n'a plus d'apport connu.
  const foodDates = new Set(resolved.map((e) => e.date));
  const usable = (macros || []).filter((m) => m.source !== "foodlog" || foodDates.has(m.date));
  const merged = mergeKcalSeries(foodKcalByDate, usable);
  if (todayKey != null) delete merged[todayKey];
  return merged;
}

export function tdeeNow({ foodLog, overrides, macros, weight, targets }) {
  const t0 = today();
  const kcalByDate = buildKcalByDate({ foodLog, overrides, macros, today: t0 });
  const cutStart = targets.cut?.enabled !== false && targets.cut?.start ? targets.cut.start : null;
  return computeTDEE({ weightLog: weight, kcalByDate, today: t0, cutStart });
}

/**
 * Zone de recomposition sur 14 j ET 21 j (chantier R, R2, 02/10/2026) — jamais le 7 j, trop
 * bruité. Mêmes entrées que `tdeeNow` (kcal réelles fusionnées, corrections V6, journée en
 * cours exclue), même `tdeeOverWindow` que la comparaison des fenêtres de l'onglet TDEE.
 * UNE fonction partagée par la carte TDEE et le Coach IA — jamais deux chiffres différents
 * pour la même réalité. Chaque fenêtre porte sa `reading` (`recompReading`, tdee.js) ou
 * `null` si la fenêtre n'a pas assez de données.
 */
export function recompWindows({ foodLog, overrides, macros, weight, targets }) {
  const t0 = today();
  const kcalByDate = buildKcalByDate({ foodLog, overrides, macros, today: t0 });
  const cutStart = targets.cut?.enabled !== false && targets.cut?.start ? targets.cut.start : null;
  const mk = (days) => {
    const r = tdeeOverWindow({ weightLog: weight, kcalByDate, today: t0, days, cutStart });
    return { ...r, reading: recompReading(r) };
  };
  return { j14: mk(14), j21: mk(21) };
}
