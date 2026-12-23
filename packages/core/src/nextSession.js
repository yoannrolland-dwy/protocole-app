// Recommandeur TEMPOREL (chantier S, S1, 04/10/2026) — module PUR, testable en Node.
//
// Constat de Yoann (dimanche 21h10, après un match) : « Prochaine séance » proposait encore
// Lower C alors que le lendemain serait un Full Body. `recommendSessions` ne connaît que la
// date, jamais l'heure. Ce module répond à deux questions à la fois :
//   - AUJOURD'HUI : qu'est-ce qui reste faisable, compte tenu de l'heure et de ce qui est déjà
//     loggé ? (créneaux tirés des habitudes de Yoann, décision 1 de la spec)
//   - DEMAIN : qu'est-ce qui est prévu ? (prévision — sommeil/énergie de demain inconnus)
// Les deux appellent `recommendSessions` (une seule logique de score), `asOf` changeant la
// date de référence. Le planning idéal vit côté app : l'appelant fournit `planFor(dateKey)`.
import { localDateKey, shiftDateKey } from "./dateUtils.js";
import { recommendSessions } from "./recommender.js";
import { painState, painWords } from "./douleurs.js";
import { previewAdaptation } from "./session/adaptation.js";
import { TEMPLATES } from "./session/templates.js";

// « Pourquoi pas les autres ? » (04/10/2026, demande de Yoann) : chaque type de séance NON
// proposé reçoit une phrase explicative, aujourd'hui comme demain — plus jamais une séance qui
// disparaît sans raison. Mobilité exclue (jamais une contrainte, toujours possible).
// Mobilité incluse depuis le 07/10/2026 : elle a désormais un créneau (matin) et un état « déjà
// faite », donc une raison à donner quand elle n'est pas proposée.
const EXPLAIN_TYPES = Object.keys(TEMPLATES);

/** Un libellé d'`avoid` couvre-t-il ce type ? "Upper A / B" couvre Upper A et Upper B. */
function covers(label, type) {
  if (label === type) return true;
  if (!label.includes("/")) return false;
  const prefix = label.split(" ")[0];
  return label.slice(prefix.length).split("/").map((x) => x.trim()).some((l) => `${prefix} ${l}` === type);
}

/** Raison d'un type que le recommandeur n'a ni suggéré ni écarté (variante non retenue). */
function variantReason(type, produced, plan) {
  const other = (fam) => produced.find((t) => t !== type && t.startsWith(fam) && !t.includes("/"));
  if (type === "Full Body") return "Seulement le lendemain d'un match.";
  if (type === "Lower C") return plan.postMatch ? "Lendemain de match : le Full Body remplace le Lower." : "Seulement les semaines avec match (Lower unique de la semaine).";
  if (type.startsWith("Lower")) {
    if (plan.postMatch) return "Lendemain de match : le Full Body remplace le Lower.";
    if (plan.matchWeek) return "Semaine avec match : Lower C remplace Lower A/B.";
    const o = other("Lower");
    return o ? `Alternance : ${o} est la moins récente.` : "Pas proposé par le recommandeur.";
  }
  if (type.startsWith("Upper")) {
    const o = other("Upper");
    return o ? `Alternance : ${o} est la moins récente.` : "Pas proposé par le recommandeur.";
  }
  return "Pas proposé par le recommandeur.";
}

/**
 * Une entrée par type non affiché : `kind` = closed (journée fermée par un match) | avoid
 * (sécurité / déjà fait — raison du recommandeur) | slot (créneau, planning) | priority
 * (moins bien classé) | variant (autre variante retenue).
 */
function explain({ all, shown, avoid, slotReason, plan, closedReason }) {
  const shownSet = new Set(shown.map((x) => x.type));
  const produced = [...all, ...avoid].map((x) => x.type);
  const out = [];
  for (const type of EXPLAIN_TYPES) {
    if (shownSet.has(type)) continue;
    if (closedReason) { out.push({ type, kind: "closed", reason: closedReason }); continue; }
    const a = avoid.find((x) => covers(x.type, type));
    const r = slotReason ? slotReason(type) : null;
    // Créneau passé ou séance déjà faite (05/10/2026) : c'est la raison LISIBLE, même si le
    // recommandeur écartait aussi ce type pour une raison de sécurité — celle-ci est ajoutée en
    // complément. Un type n'est « à éviter » (rouge) que si son créneau est encore ouvert :
    // rouge = « tu pourrais encore le faire maintenant, ne le fais pas ».
    if (r) { out.push({ type, kind: "slot", reason: a ? `${r} De toute façon : ${a.reason}` : r }); continue; }
    if (a) { out.push({ type, kind: "avoid", reason: a.reason }); continue; }
    const sg = all.find((x) => x.type === type);
    if (sg) { out.push({ type, kind: "priority", reason: `Moins prioritaire (score ${sg.score}).` }); continue; }
    out.push({ type, kind: "variant", reason: variantReason(type, produced, plan) });
  }
  return out;
}

// Créneaux (décision 1 — habitudes, pas des règles : rien n'est bloqué à la saisie, seule la
// suggestion affichée change). Heures locales.
export const SLOTS = { MORNING_END: 12, MIDDAY_END: 14 };

const isMuscuType = (type) => /^(Upper|Lower|Full Body)/.test(type);
const isRestType = (type) => type === "Mobilité";
const dowOf = (dateKey) => { const [y, m, d] = dateKey.split("-").map(Number); return new Date(y, m - 1, d).getDay(); };

/** Basket prévu ce jour-là (jour hebdo fixe ou date de match) — même règle que le recommandeur. */
export const isBasketPlanned = (basketSchedule, dateKey) =>
  !!(basketSchedule?.matchDates?.includes(dateKey) || basketSchedule?.weekly?.includes(dowOf(dateKey)));

/** Un match loggé aujourd'hui = une séance Basket à une date du calendrier de matchs. */
export const matchLogged = (training, basketSchedule, dateKey) =>
  !!basketSchedule?.matchDates?.includes(dateKey) && training.some((t) => t.date === dateKey && t.type === "Basket");

/**
 * Le type est-il encore faisable aujourd'hui à l'heure `hour`, sachant si une séance (hors
 * mobilité) a déjà été loggée aujourd'hui ? Décisions 1 et 3 de la spec :
 *   - repos/mobilité : toujours (la mobilité n'est jamais une contrainte) ;
 *   - musculation : le matin, et seulement si rien n'est encore loggé (pas de 2e muscu) ;
 *   - escalade : jusqu'à 14h (matin ou midi), y compris en 2e séance ;
 *   - basket : seulement s'il est planifié (jour fixe ou match), toute la journée tant qu'il
 *     n'est pas loggé ; jamais proposé hors planning.
 *   - autres sports (catalogue public) : comme l'escalade.
 */
export function slotOpen(type, { hour, sessionDone, basketPlanned, mobiliteDone }) {
  // Mobilité (07/10/2026, retour de Yoann) : le matin seulement, et une seule fois par jour —
  // elle n'est plus « toujours possible ».
  if (isRestType(type)) return hour < SLOTS.MORNING_END && !mobiliteDone;
  if (isMuscuType(type)) return hour < SLOTS.MORNING_END && !sessionDone;
  if (type === "Basket") return basketPlanned; // décision 1 : basket seulement s'il est au planning
  return hour < SLOTS.MIDDAY_END;
}

/**
 * @param now        Date (injectable pour les tests et l'aperçu)
 * @param base       les entrées habituelles de `recommendSessions` (training, knee, sleep,
 *                   targets, basketSchedule, energy, zones…) — SANS weeklyPlan/
 *                   matchWeek/postMatch/asOf, que ce module calcule par date.
 * @param planFor    (dateKey) => { weeklyPlan, matchWeek, postMatch } — fourni par l'app.
 * @param draft      (10/12/2026, optionnel) brouillon du carnet en cours `{ type, date }` : un
 *                   Lower ou Full Body ouvert aujourd'hui écarte le bas du corps DEMAIN, comme
 *                   s'il était déjà fait (règle « jamais deux jours de suite »).
 * @returns { today: { date, status: "open"|"closed", suggestions, avoid, note, notProposed },
 *            tomorrow: { date, suggestions, avoid, caveat, notProposed } }
 * `notProposed` : [{ type, kind, reason }] — une phrase pour chaque type de séance non affiché.
 */
export function nextSessions({ now = new Date(), base, planFor, draft }) {
  const todayKey = localDateKey(now);
  const tomorrowKey = shiftDateKey(todayKey, 1);
  const hour = now.getHours();
  const training = base.training || [];
  const plan = (d) => (planFor ? planFor(d) : {}) || {};
  // Douleurs du matin (23/12/2026) : chaque séance proposée dit ce qui y change, dans un champ à part
  // (`adaptation`) ; `type` et `reason` ne bougent pas. Demain : les douleurs d'aujourd'hui comptent un
  // jour de plus (painState). Sans `base.painLog`, la sortie est identique à avant.
  const withPain = (day) => {
    if (!base.painLog?.length) return day;
    const state = painState(base.painLog, day.date, { training });
    const mots = painWords(state);
    return { ...day, ...(mots ? { douleurs: mots } : {}), suggestions: day.suggestions.map((s) => {
      const a = previewAdaptation(s.type, state, { training, hsrWeek: base.hsrWeek ?? 1 });
      return a ? { ...s, adaptation: a } : s;
    }) };
  };

  // ---- Aujourd'hui ----
  // `limit: Infinity` : le filtrage par créneau doit voir TOUTES les suggestions, sinon une
  // option 4e au score (ex. l'escalade du midi après une muscu du matin) serait coupée avant
  // même d'être évaluée. On recoupe à 3 après filtrage.
  const recoToday = recommendSessions({ ...base, ...plan(todayKey), asOf: todayKey, limit: Infinity });
  const doneToday = training.filter((t) => t.date === todayKey && t.type !== "Mobilité");
  const ctx = {
    hour,
    sessionDone: doneToday.length > 0,
    basketPlanned: isBasketPlanned(base.basketSchedule, todayKey) && !doneToday.some((t) => t.type === "Basket"),
    mobiliteDone: training.some((t) => t.date === todayKey && t.type === "Mobilité"),
  };
  // Jours « Mobilité » du planning (mardi via la famille Repos, mercredi/vendredi) : elle passe en
  // PREMIÈRE position tant qu'elle est faisable, même devant un basket planifié le soir — c'est la
  // séance du matin, le basket vient après (07/10/2026).
  const mobilitePlanned = (families) => (families || []).some((f) => f === "Repos" || f === "Mobilité");
  const mobiliteFirst = (list, planned) => {
    const i = planned ? list.findIndex((x) => isRestType(x.type)) : -1;
    return i > 0 ? [list[i], ...list.slice(0, i), ...list.slice(i + 1)] : list;
  };
  const slotReason = (type) => {
    if (slotOpen(type, ctx)) return null;
    if (isRestType(type)) return ctx.mobiliteDone ? "Mobilité déjà faite aujourd'hui." : "Créneau passé — la mobilité se fait le matin (avant 12h).";
    if (isMuscuType(type)) return ctx.sessionDone ? "Une séance est déjà faite aujourd'hui — pas de deuxième musculation." : "Créneau passé — la musculation se fait le matin (avant 12h).";
    if (type === "Basket") return doneToday.some((t) => t.type === "Basket") ? "Basket déjà fait aujourd'hui." : "Pas au planning aujourd'hui — le basket n'est proposé que les jours prévus.";
    return "Créneau passé — escalade le matin ou le midi (avant 14h).";
  };
  // « À éviter » (rouge) ne garde que les types dont le créneau est encore ouvert : écarter ce
  // qu'on ne peut de toute façon plus faire n'est que du bruit (retour de Yoann, 05/10/2026).
  const avoidOpen = recoToday.avoid.filter((a) => EXPLAIN_TYPES.some((t) => covers(a.type, t) && slotOpen(t, ctx)));
  const planToday = plan(todayKey);
  let today;
  if (matchLogged(training, base.basketSchedule, todayKey)) {
    // Décision 4 : un match loggé ferme la journée — seule la mobilité reste possible.
    const closedReason = "Match joué aujourd'hui : journée terminée.";
    today = { date: todayKey, status: "closed", suggestions: [], avoid: [], note: "Match joué aujourd'hui : journée terminée — mobilité possible.",
      notProposed: explain({ all: [], shown: [], avoid: [], plan: planToday, closedReason }) };
  } else {
    const open = mobiliteFirst(recoToday.suggestions.filter((s) => slotOpen(s.type, ctx)), mobilitePlanned(planToday.weeklyPlan)).slice(0, 3);
    const trainable = open.filter((s) => !isRestType(s.type));
    const explained = explain({ all: recoToday.suggestions, shown: trainable.length ? open : [], avoid: recoToday.avoid, slotReason, plan: planToday });
    // Journée terminée mais mobilité encore possible (la note le dit) : elle n'est pas « moins
    // prioritaire », surtout un jour où elle est au planning (audit du 10/11/2026, point 15). Seule
    // la phrase change ; le `kind` reste « priority » (Jeffrey et le pont s'en servent).
    const restOpen = !trainable.length && slotOpen("Mobilité", ctx);
    const notProposed = !restOpen ? explained : explained.map((x) => (isRestType(x.type) && x.kind === "priority"
      ? { ...x, reason: mobilitePlanned(planToday.weeklyPlan) ? "Prévue au planning aujourd'hui — encore possible ce matin." : "Encore possible ce matin." }
      : x));
    today = trainable.length
      ? { date: todayKey, status: "open", suggestions: open, avoid: avoidOpen, note: null, notProposed }
      // `avoid` conservé même journée fermée (05/10/2026, bug vu sur les vraies données de
      // Yoann) : un Full Body avec rowing coché fermait la journée (plus de créneau muscu) ET
      // vidait « À éviter » — l'escalade, écartée pour le tirage du jour, disparaissait des deux
      // listes (« Pourquoi pas les autres ? » masque les motifs « avoid », censés être affichés
      // au-dessus). La raison d'une exclusion doit rester visible, journée ouverte ou non.
      : { date: todayKey, status: "closed", suggestions: [], avoid: avoidOpen, note: `${ctx.sessionDone ? "Séance du jour faite : journée terminée" : "Plus de créneau d'entraînement aujourd'hui"}${slotOpen("Mobilité", ctx) ? " — mobilité possible." : "."}`, notProposed };
  }

  // ---- Demain ---- (décision 6 : prévision — sommeil et énergie de demain inconnus, donc
  // non appliqués ; la douleur genou d'aujourd'hui compte comme relevé frais à J−1)
  const planTomorrow = plan(tomorrowKey);
  // Séance du bas du corps ouverte aujourd'hui, pas encore enregistrée (10/12/2026) : Monsieur l'a
  // choisie, demain la suit donc comme si elle était faite. Une séance déjà enregistrée aujourd'hui
  // est vue sans aide : pour demain, aujourd'hui est la veille.
  const inProgress = draft?.type && draft.date === todayKey ? { date: todayKey, type: draft.type } : undefined;
  const recoTomorrow = recommendSessions({ ...base, ...planTomorrow, sleep: [], energy: undefined, asOf: tomorrowKey, inProgress, limit: Infinity });
  // Même règle qu'aujourd'hui (décision 1) : un basket hors planning n'est jamais proposé —
  // ni suggéré demain, ni expliqué par un simple « moins prioritaire ».
  const basketPlannedTomorrow = isBasketPlanned(base.basketSchedule, tomorrowKey);
  const tomorrowSlot = (type) => (type === "Basket" && !basketPlannedTomorrow ? "Pas au planning ce jour-là — le basket n'est proposé que les jours prévus." : null);
  const shownTomorrow = mobiliteFirst(recoTomorrow.suggestions.filter((x) => !tomorrowSlot(x.type)), mobilitePlanned(planTomorrow.weeklyPlan)).slice(0, 3);
  const tomorrow = {
    date: tomorrowKey, suggestions: shownTomorrow, avoid: recoTomorrow.avoid,
    caveat: "Prévision — sous réserve de ton genou et de ta nuit.",
    notProposed: explain({ all: recoTomorrow.suggestions, shown: shownTomorrow, avoid: recoTomorrow.avoid, slotReason: tomorrowSlot, plan: planTomorrow }),
  };
  return { today: withPain(today), tomorrow: withPain(tomorrow) };
}
