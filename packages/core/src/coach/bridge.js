// Pont privé PROTOCOLE → JEFFREY (étape G1, lecture seule, 05/11/2026). Cadrage :
// jeffrey-app/docs/cadrage/ETAPE_G_PONT_PROTOCOLE.md (§3, §5, §6 : contrat v1).
// Extension compatible du 12/11/2026 (op `agir`, gestes de séance) : la relecture d'un geste rend un
// `jeton` lié à l'action, aux paramètres et à la cible ; une écriture qui porte un `jeton` n'est faite
// que s'il est valable et la cible inchangée (apps/perso/src/lib/sessionGestures.js). Sans jeton :
// geste immédiat, inchangé.
// Principe inchangé : PROTOCOLE calcule les faits, Jeffrey (ici l'appli JEFFREY) les juge et parle.
// Ce module ne fait que METTRE EN FORME des faits déjà calculés ailleurs (buildCoachPrompt,
// nextSessions, computeEnergyScore, buildBilanPrompt) : aucune règle métier nouvelle. La
// personnalité n'y est pas : JEFFREY porte la sienne.

import { JEFFREY_RULES, BRIEF_ORDER, allowedSessions } from "./jeffrey.js";
import { NO_MEDICAL_DISCLAIMER } from "./prompt.js";
import { computeSleepScore, scoreLabel } from "../energy.js";
import { mealsDetail, dayFacts, periodFacts, checkDay, checkPeriod } from "./bridgeHistory.js";
import { shiftDateKey, daysBetween } from "../dateUtils.js";
import { CONTEXT_MAX_CHARS, contextPhrases } from "./coachContext.js";

export const BRIDGE_VERSION = 1;
// `jour` ({ date }) et `periode` ({ du, au }) : ajout du 23/11/2026 (bridgeHistory.js).
// `contexte` et `carnet` : ajout du 28/11/2026 (coachContext.js ; contrat
// docs/suivi-jeffrey/2026-11-28-pont-contexte-carnet.md). Additif : `pont` reste 1.
export const BRIDGE_SUBJECTS = ["sport_du_jour", "macros", "forme", "brief", "point", "bilan", "jour", "periode", "contexte", "carnet"];
/** Ce que ce PROTOCOLE sait faire en plus du contrat v1 (réponse de `version`). */
export const BRIDGE_CAPACITES = ["jour", "periode", "notes_7j", "contexte", "carnet", "modifier_contexte", "contexte_a_revoir", "contexte_vu", "verser"];

// Notes des 7 derniers jours dans les lectures de tous les jours (lot 1, 28/11/2026). Plafonnées :
// les lectures gardées par JEFFREY tiennent en 16 000 caractères.
export const NOTES_DAYS = 7;
export const NOTE_MAX_CHARS = 400;
export const NOTES_MAX_CHARS = 1500;
const clipText = (t, n) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

/** Notes de Monsieur des 7 derniers jours, aujourd'hui compris, de la plus ancienne à la plus
 *  récente → [{ date, texte }] ; les plus anciennes tombent au-delà de NOTES_MAX_CHARS. */
export function recentNotes(notes, today) {
  const list = (notes || [])
    .filter((n) => n?.date && typeof n.text === "string" && n.text.trim())
    .filter((n) => { const k = daysBetween(n.date, today); return k >= 0 && k < NOTES_DAYS; })
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .map((n) => ({ date: n.date, texte: clipText(n.text.trim(), NOTE_MAX_CHARS) }));
  let total = list.reduce((s, n) => s + n.texte.length, 0);
  while (list.length && total > NOTES_MAX_CHARS) total -= list.shift().texte.length;
  return list;
}

const COMPETENCES = `Ces règles viennent de PROTOCOLE, l'application de suivi de Monsieur (Yoann) : sport, nutrition, récupération. Derrière le majordome : coach sportif, kinésithérapeute, nutritionniste et coach de vie. ${NO_MEDICAL_DISCLAIMER}`;
const DONNEES = "DONNÉES : les faits sont calculés par PROTOCOLE, ne les recalculez pas. Une donnée absente (null, ou listée dans « manque ») se dit absente, ne l'inventez jamais. « heure » est l'heure du calcul : un total du jour en cours n'est jamais jugé contre une cible de journée complète.";
const SEANCES = "SÉANCES : ne proposez qu'une séance de « seances_autorisees » (aujourd'hui ou demain). Vous pouvez nuancer le choix du recommandeur selon ce que Monsieur vous dit (fatigue ressentie, temps disponible, envie) ; une séance « a_eviter » reste écartée.";
const ALERTES = "ALERTES D'ABORD : une douleur hors base, une séance écartée pour la sécurité ou une donnée du jour qui manque se disent en premier, en une phrase nette.";
const MACROS = "MACROS : « reste » = cible du jour moins consommé ; une valeur négative est un dépassement.";
// 23/11/2026 : ajoutées seulement aux sujets qui portent des repas ou des dates (macros, jour, periode).
const REPAS = "REPAS : Monsieur saisit ses repas à l'avance et les corrige dans la journée ; un repas saisi n'est pas forcément mangé. « par_repas » donne chaque repas avec son « moment » : « fait » (jour passé), « prevu » (jour futur), et aujourd'hui « passe », « en_cours » ou « a_venir » d'après ses horaires habituels, ou « sans_horaire » (pré-training, post-training, Extra : demandez si besoin). « total_passe_ou_en_cours » additionne les repas passés ou en cours. Dites « saisi » ou « prévu » pour le reste, jamais « mangé ».";
const HISTORIQUE = "HISTORIQUE : « statut_jour » (ou « statut ») dit si le jour est passé, aujourd'hui ou futur. Un jour futur ne porte que du prévu (repas saisis, basket du calendrier, planning idéal qui n'est qu'un repère). Les totaux et moyennes d'une période sont calculés sur ses jours passés seulement ; « jours » = nombre de jours où la mesure existe. Une mesure absente se dit absente.";
// 28/11/2026 (lot 1) : sujets qui portent les notes de Monsieur.
const NOTES = "NOTES : « notes_7j » (ou « note » d'un jour) sont les notes écrites par Monsieur (nuit, douleur, alcool, fatigue, déplacement…). Tenez-en compte activement dans le conseil, surtout pour la séance et la forme ; ne les relisez pas mot pour mot sans qu'il le demande.";
// 28/11/2026 (lot 2) : lire le contexte permanent ou le carnet.
const CONTEXTE_CARNET = "CONTEXTE ET CARNET : résumez en deux ou trois phrases ; le texte entier seulement si Monsieur le demande. Le contexte du coach ne change qu'avec l'action modifier_contexte, relue à Monsieur, après son « oui ». Le carnet est réécrit par PROTOCOLE ; il ne se modifie pas à la voix.";
// 28/11/2026 : seulement quand le signal est présent.
const REVUE = "CONTEXTE À REVOIR : « contexte_a_revoir » dit ce qui a changé dans PROTOCOLE depuis la dernière revue du contexte du coach, ou depuis combien de temps il n'a pas été revu. Proposez au plus une fois par conversation, en une phrase, la correction du contexte (action modifier_contexte, un seul « oui ») ; jamais pendant une séance en cours. Après un « non » : opération contexte_vu avec son « empreinte ».";

/**
 * Règles de coach de PROTOCOLE pour JEFFREY (sans la personnalité). `coachSystem` : le
 * contexte permanent du coach (`facts.system` de buildCoachPrompt : phase, tendinopathie,
 * contexte écrit par Yoann). Le brief ajoute l'ordre du brief de PROTOCOLE.
 */
export function bridgeRules(coachSystem, sujet, { revue = false } = {}) {
  const parts = [COMPETENCES, `CONTEXTE DU COACH (contraintes permanentes) : ${coachSystem}`, JEFFREY_RULES, DONNEES, SEANCES, ALERTES, MACROS];
  if (sujet === "macros" || sujet === "jour" || sujet === "periode") parts.push(REPAS);
  if (sujet === "jour" || sujet === "periode") parts.push(HISTORIQUE);
  if (["sport_du_jour", "forme", "brief", "jour", "periode"].includes(sujet)) parts.push(NOTES);
  if (sujet === "contexte" || sujet === "carnet") parts.push(CONTEXTE_CARNET);
  if (revue) parts.push(REVUE);
  // Mêmes consignes de forme que le brief de PROTOCOLE (jeffreyAsk « brief ») : ordre, 150 mots,
  // texte simple, première phrase courte, donnée absente dite et jamais inventée (G2, 05/11/2026).
  if (sujet === "brief") parts.push(`BRIEF DU MATIN : dans cet ordre, 150 mots au plus, texte simple (pas de titres, de gras ni de listes) : ${BRIEF_ORDER}. La première phrase est courte : c'est elle qu'on voit ou qu'on entend d'abord. S'il manque la nuit, la pesée ou le genou (« manque »), dites-le en une phrase et n'inventez jamais la valeur absente. Les rappels sont dans « rappels ». PROTOCOLE ne fournit pas la météo : sans météo de votre côté, n'en dites rien.`);
  return parts.join("\n\n");
}

const sessionsOf = (list) => (list || []).map((s) => ({ type: s.type, raison: s.reason }));

/** Une journée de `nextSessions` (aujourd'hui ou demain), sans les scores. */
function dayOf(day, { isToday }) {
  if (!day) return null;
  const out = {};
  if (isToday) out.statut = day.status === "closed" ? "terminée" : "ouverte";
  else out.date = day.date;
  if (day.note) out.note = day.note;
  out.propositions = sessionsOf(day.suggestions);
  out.a_eviter = sessionsOf(day.avoid);
  // « Pourquoi pas les autres ? » de la carte du Bord, sans redire ce qui est déjà à éviter.
  const avoided = new Set((day.avoid || []).map((a) => a.type));
  out.pas_proposees = (day.notProposed || []).filter((n) => !avoided.has(n.type)).map((n) => ({ type: n.type, raison: n.reason }));
  if (!isToday && day.caveat) out.reserve = day.caveat;
  return out;
}

const round1 = (x) => (x == null ? null : Math.round(x * 10) / 10);

/** Consommé du jour (0 si rien n'est saisi) et reste = cible − consommé. */
function macrosOf(realtime, cible) {
  const m = realtime?.macros_aujourdhui_en_cours;
  const consomme = {
    kcal: m?.kcal ?? 0, proteines: round1(m?.proteines ?? 0), glucides: round1(m?.glucides ?? 0),
    lipides: round1(m?.lipides ?? 0), fibres: round1(m?.fibres ?? 0), eau_ml: m?.eau_ml ?? 0,
    ...(m?.alcool_g ? { alcool_g: m.alcool_g } : {}),
  };
  const reste = {};
  for (const k of ["kcal", "proteines", "glucides", "lipides", "fibres", "eau_ml"]) {
    reste[k] = cible?.[k] == null ? null : round1(cible[k] - consomme[k]);
  }
  return { consomme, reste };
}

function sportOf({ facts, nextSession }) {
  const r = facts.realtime || {};
  return {
    aujourdhui: dayOf(nextSession?.today, { isToday: true }),
    demain: dayOf(nextSession?.tomorrow, { isToday: false }),
    seances_autorisees: allowedSessions(nextSession),
    seances_faites: { aujourdhui: r.seances_aujourdhui || [], hier: r.seances_hier || [] },
    genou: { aujourdhui: r.douleur_genou_aujourdhui ?? null, hier: r.douleur_genou_hier ?? null, resume: facts.summary?.genou ?? null },
    seances_7j: facts.summary?.seances_7j ?? null,
    volume_hebdo_series: facts.summary?.volume_hebdo_series ?? null,
  };
}

function energyOf(energy) {
  if (!energy) return null;
  return {
    statut: energy.status === "ok" ? "ok" : "incomplet",
    total: energy.total ?? null, libelle: scoreLabel(energy.total ?? null),
    modules: (energy.modules || []).map((m) => ({ nom: m.label, points: m.points, max: m.max, raison: m.reason ?? null })),
  };
}

function formeOf({ facts, energy, napMinutes }) {
  const r = facts.realtime || {};
  const s = facts.summary || {};
  const nuit = r.sommeil_nuit_derniere;
  const rhr = (energy?.modules || []).find((m) => m.key === "rhr");
  return {
    // Score déjà calculé sur la nuit complète (phases comprises) dans `buildCoachPrompt` ; repli
    // sur la seule durée pour des faits d'avant le 07/12/2026.
    nuit: nuit ? { ...nuit, score: nuit.score ?? computeSleepScore({ hours: nuit.heures, quality: nuit.qualite }) } : null,
    sommeil_7j: s.sommeil ?? null,
    sieste_min: napMinutes ?? null,
    poids: { ...(r.poids || {}), ...(s.poids ? { moy_7j: s.poids.moy_7j, moy_7j_precedents: s.poids.moy_7j_precedents, tendance_kg_sur_semaine: s.poids.tendance_kg_sur_semaine } : {}), phase: s.phase ?? null, poids_cible: s.poids_cible ?? null },
    genou: { aujourdhui: r.douleur_genou_aujourdhui ?? null, hier: r.douleur_genou_hier ?? null, resume: s.genou ?? null },
    fc_repos: rhr?.bpm != null ? { aujourdhui: rhr.bpm, moy_7j: rhr.avg7 ?? null } : null,
    energie: energyOf(energy),
    pas: { hier: r.pas_hier ?? null, aujourdhui: r.pas_aujourdhui ?? null, moy_7j: s.pas_moy_7j ?? null },
  };
}

/**
 * Réponse de l'opération `lire` → { date, regles, faits, manque }.
 * `ctx` = {
 *   date, heure,
 *   coach : buildCoachPrompt(...) (on lit `facts`),
 *   nextSession : nextSessions(...) (même verdict que la carte du Bord),
 *   energy : computeEnergyScore(...), napMinutes : sieste du jour (min) ou null,
 *   missing : briefMissing(...) (« nuit », « pesée », « genou »),
 *   reminders : rappels calculés par l'app (sauvegarde en retard…),
 *   bilan : buildBilanPrompt(...) (sujet « bilan » seulement),
 *   data : loadData() + foodLog/overrides lus frais (macros, jour, periode ; 23/11/2026),
 *   planFor : (date) => { weeklyPlan, … } (planning idéal, jour et periode),
 *   demande : paramètres de la question ({ date } pour jour, { du, au } pour periode),
 * }.
 */
export function buildReading(sujet, ctx) {
  if (!BRIDGE_SUBJECTS.includes(sujet)) throw Object.assign(new Error("sujet inconnu"), { code: "inconnu" });
  const facts = ctx.coach.facts;
  const r = facts.realtime || {};
  const s = facts.summary || {};
  // 28/11/2026 : signal « contexte à revoir » (coachContext.js, contextReview), en tête de chaque
  // lecture tant qu'il y a lieu ; absent sinon. Règle REVUE ajoutée seulement dans ce cas.
  const revue = ctx.revue || null;
  const done = (faits, manque) => ({
    date: ctx.date, regles: bridgeRules(facts.system, sujet, { revue: !!revue }), faits, manque,
    ...(revue ? { contexte_a_revoir: revue } : {}),
  });
  const notes7 = () => recentNotes(ctx.data?.notes, ctx.date);
  let faits;
  if (sujet === "sport_du_jour") {
    faits = { heure: ctx.heure, ...sportOf({ facts, nextSession: ctx.nextSession }), notes_7j: notes7() };
  } else if (sujet === "macros") {
    const cible = facts.cibles_du_jour || null;
    faits = {
      heure: ctx.heure, phase: s.phase ?? null, cible, ...macrosOf(r, cible),
      repas_aujourdhui: r.repas_aujourdhui ?? null,
      // 23/11/2026 : chiffres et repère de chaque repas (bridgeHistory.js), en plus du total.
      ...mealsDetail({ foodLog: ctx.data?.foodLog, overrides: ctx.data?.overrides, date: ctx.date, statut: "aujourdhui", heure: ctx.heure }),
      moyenne_7j: s.macros_moy_7j ?? null,
      depense_estimee: s.depense_estimee ?? null,
      palier_semaine: s.palier_semaine ?? null,
    };
  } else if (sujet === "forme") {
    faits = { heure: ctx.heure, ...formeOf({ facts, energy: ctx.energy, napMinutes: ctx.napMinutes }), notes_7j: notes7() };
  } else if (sujet === "brief") {
    const sport = sportOf({ facts, nextSession: ctx.nextSession });
    faits = {
      heure: ctx.heure, ...formeOf({ facts, energy: ctx.energy, napMinutes: ctx.napMinutes }),
      seance: { aujourdhui: sport.aujourdhui, demain: sport.demain, seances_autorisees: sport.seances_autorisees },
      palier_semaine: s.palier_semaine ?? null,
      rappels: ctx.reminders || [],
      notes_7j: notes7(),
    };
  } else if (sujet === "contexte") {
    // 28/11/2026 (lot 2) : le contexte permanent tel qu'il part dans les règles, découpé en phrases
    // (ce que `modifier_contexte` sait désigner), avec ses dates.
    const c = ctx.contexte || {};
    const texte = typeof c.texte === "string" ? c.texte : "";
    faits = {
      texte, caracteres: texte.length, limite: CONTEXT_MAX_CHARS,
      phrases: contextPhrases(texte).map((p) => p.texte),
      modifie_le: c.modifie_le ?? null, revu_le: c.revu_le ?? null,
    };
    return done(faits, []);
  } else if (sujet === "carnet") {
    // 28/11/2026 (lot 4) : le carnet de bord, et les derniers jours versés par JEFFREY.
    const texte = (facts.journal || "").trim();
    const v = ctx.verse || {};
    faits = { texte, caracteres: texte.length, derniers_versements: Object.keys(v.dates || {}).sort().slice(-7) };
    return done(faits, []);
  } else if (sujet === "point") {
    // Complet : les mêmes faits que la conversation de Jeffrey dans PROTOCOLE (jeffreyDataBlock).
    faits = {
      heure: ctx.heure, temps_reel: r, resume_14j: s, progression_14j: facts.exoProgress ?? null,
      seances_sans_series: facts.autresSeances ?? [], notes_14j: facts.notesTxt || null,
      seances_autorisees: allowedSessions(ctx.nextSession), carnet: facts.journal || null,
      cibles_du_jour: facts.cibles_du_jour ?? null,
    };
  } else if (sujet === "jour") {
    // 23/11/2026 : un jour passé, aujourd'hui ou futur ({ date }, défaut aujourd'hui).
    const date = checkDay(ctx.demande?.date, ctx.date);
    const ns = ctx.nextSession;
    const recommandeur = date === ctx.date ? dayOf(ns?.today, { isToday: true })
      : date === shiftDateKey(ctx.date, 1) ? dayOf(ns?.tomorrow, { isToday: false }) : null;
    faits = dayFacts(date, ctx.data || {}, { today: ctx.date, heure: ctx.heure, planFor: ctx.planFor, recommandeur });
    // « manque » ne parle que d'aujourd'hui (nuit, pesée, genou du jour).
    return done(faits, date === ctx.date ? ctx.missing || [] : []);
  } else if (sujet === "periode") {
    // 23/11/2026 : une période ({ du, au }, bornes comprises, un an au plus).
    const [du, au] = checkPeriod(ctx.demande?.du, ctx.demande?.au);
    faits = periodFacts(du, au, ctx.data || {}, { today: ctx.date, planFor: ctx.planFor });
    return done(faits, []);
  } else {
    faits = { ...(ctx.bilan?.faits || {}), notes: ctx.bilan?.notes || null, carnet: facts.journal || null };
  }
  return done(faits, ctx.missing || []);
}

/** Codes d'erreur courts du pont (jamais de texte technique ni de donnée privée). */
// Contrat v1 confirmé par la session JEFFREY (05/11/2026). `trop_long` : réponse au-delà de
// 200 000 caractères (limite Binder), posé par le service Android.
// `restauration` (11/11/2026) : une restauration est en cours dans PROTOCOLE, rien n'a été fait,
// réessayer dans quelques secondes.
export const BRIDGE_ERRORS = ["occupe", "inconnu", "delai", "ia_absente", "ia_echec", "interne", "trop_long", "restauration"];
