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
import { volumeForBridge } from "../volume.js";
import { weekSessions, skippedLast7, weekCalendar, shortReco, basketPreviousSunday, capWeek } from "./bridgeWeek.js";
import { proteinRhythm, checkHour } from "./bridgeRhythm.js";
import { painZones } from "./bridgePains.js";

export const BRIDGE_VERSION = 1;
// `jour` ({ date }) et `periode` ({ du, au }) : ajout du 23/11/2026 (bridgeHistory.js).
// `contexte` et `carnet` : ajout du 28/11/2026 (coachContext.js ; contrat
// docs/suivi-jeffrey/2026-11-28-pont-contexte-carnet.md). Additif : `pont` reste 1.
// `semaine` : ajout du 10/12/2026 (bridgeWeek.js ; contrat
// docs/suivi-jeffrey/2026-12-10-semaine-et-reperes-muscles.md). Additif : `pont` reste 1.
// `rythme` ({ heure? }) : ajout du 11/12/2026 (bridgeRhythm.js ; contrat
// docs/suivi-jeffrey/2026-12-11-proactivite-sante-rythme.md). Additif : `pont` reste 1.
export const BRIDGE_SUBJECTS = ["sport_du_jour", "macros", "forme", "brief", "point", "bilan", "jour", "periode", "contexte", "carnet", "semaine", "rythme"];
/** Ce que ce PROTOCOLE sait faire en plus du contrat v1 (réponse de `version`). `signal_sante`
 *  (11/12/2026) : ce PROTOCOLE envoie la diffusion PROTOCOLE_SANTE (genou au rouge). Les quatre douleurs
 *  (24/12/2026, contrat docs/suivi-jeffrey/2026-12-24-quatre-douleurs-voix.md) : `douleurs_voix` (actions
 *  noter_douleurs et corriger_douleur), `douleurs_zones` (lecture), `signal_sante_zones` (alerte par zone). */
export const BRIDGE_CAPACITES = ["jour", "periode", "notes_7j", "contexte", "carnet", "modifier_contexte", "contexte_a_revoir", "contexte_vu", "verser", "semaine", "volume_7j", "rythme", "signal_sante", "douleurs_voix", "douleurs_zones", "signal_sante_zones"];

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
// 10/12/2026 : au-delà de demain, un agencement indicatif sur demande (cadrage
// docs/suivi-jeffrey/2026-12-10-semaine-et-reperes-muscles.md, validé par Yoann).
const SEANCES = "SÉANCES : pour aujourd'hui et demain, ne proposez qu'une séance de « seances_autorisees ». Vous pouvez nuancer le choix du recommandeur selon ce que Monsieur vous dit (fatigue ressentie, temps disponible, envie). Une séance « a_eviter » reste écartée, sans exception, même si un muscle est à travailler. Au-delà de demain, ce n'est jamais une séance autorisée : seulement un agencement indicatif, sur demande de Monsieur.";
// 10/12/2026 : sujets qui portent le volume par muscle (sport_du_jour, brief, semaine, point).
const CHOIX = "CHOIX DE LA SÉANCE, dans cet ordre : 1. la sécurité (« a_eviter », douleur hors base) ; 2. ce que Monsieur dit (fatigue ressentie, temps, envie) ; 3. un muscle prioritaire (pecs, épaules) « pas_assez » dans « volume_7j » (dans le brief : « a_travailler ») : conseillez une séance autorisée qui le travaille, au besoin en retirant un exercice, mais pas s'il a déjà été travaillé la veille (« travaille_hier ») ; 4. le choix du recommandeur et sa raison (enchaînement avec la veille) ; 5. le planning idéal. Quand vous vous écartez du recommandeur, dites ce qu'il proposait et pourquoi. « pas_assez » sur 7 jours glissants veut dire « à travailler », pas « en retard » : le matin d'une séance prévue, la séance d'il y a 7 jours vient de sortir du compte ; ne le présentez jamais comme un reproche. Après une mauvaise nuit, la récupération passe avant le rattrapage. Un muscle non prioritaire « pas_assez » ou des exercices « sautes » se signalent et s'intègrent à la suite, sans renverser ce choix ; ne poussez pas le tirage si une note ou une douleur du coude l'explique.";
// 10/12/2026 : sujet `semaine` seulement.
const SEMAINE = "SEMAINE : discutez la semaine quand Monsieur le demande : ce qui est fait (« seances_7j », exercices « sautes »), « volume_7j » face aux zones, le planning idéal (« semaine_calendrier »). Vous pouvez proposer un autre agencement des jours après demain (inverser haut et bas du corps, ajouter escalade, basket ou mobilité, dire comment s'enchaîne la suite selon la séance du jour) : c'est indicatif, PROTOCOLE revérifie chaque jour (genou, sommeil, charge), dites-le. L'escalade charge le coude et le tirage : jamais le même jour qu'un haut du corps. Jamais deux séances du bas du corps (Lower A, B, C ou Full Body) deux jours de suite, dimanche-lundi compris : le tendon quadricipital a besoin d'environ 48 h entre deux charges lourdes ; le basket n'est pas concerné. Si Monsieur propose un agencement qui en met deux de suite (par exemple inverser samedi et dimanche met Lower B le dimanche puis Lower A le lundi), dites-le-lui et proposez un autre ordre. En semaine de match (« semaine_avec_match », ou basket le dimanche précédent : « basket_dimanche_precedent »), les jambes sont réduites exprès : un « pas_assez » de quadriceps, mollets ou ischios / fessiers y est attendu. « beaucoup » est une information, pas une alerte. Après une pause, ne poussez pas à tout rattraper d'un coup. Pendant une séance en cours, pas de réagencement que Monsieur n'a pas demandé.";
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
// 11/12/2026 : sujet `rythme` seulement.
const RYTHME = "RYTHME DES PROTÉINES : « proteines_mangees » ne compte que le mangé d'après les horaires (repas dont l'horaire est fini, pré et post-training une fois la séance du jour enregistrée, Extra dès qu'il est saisi). « proteines_attendues » = « part_habituelle » (part des protéines de la journée mangée à cette heure, en moyenne sur les « jours_avec_repas » des 7 derniers jours) × « cible_proteines ». « ecart » = mangées − attendues : négatif, Monsieur est en retard de « retard » grammes. Une valeur null se dit absente.";
// 24/12/2026 : sujets qui portent les douleurs ou une séance adaptée. Courte : `semaine` frôle déjà ce que JEFFREY garde.
const DOULEURS = "DOULEURS : « douleurs_zones » = notes de 0 à 10 du dos, du tendon d'Achille et du coude ; le genou est dans « genou ». null = pas noté, jamais zéro ; « mot » = ancien matin sans chiffre, à ne pas convertir. Le texte « douleurs » peut reprendre la veille : ne le dites pas du jour. « adaptation » : à dire ou résumer, sans en inventer. « adaptee_douleur » : un exercice de « retires » n'est pas sauté. « adapte » : ni baisse, ni tendance, ni plateau ; un record compte. « soin » : soin de la zone, sans objectif de charge. Pour ces trois zones, « a_eviter » = déconseillé, Monsieur décide. Pas de diagnostic ; « a_consulter » : une fois par jour. Sinon, pour elles, ni médecin, ni urgences, ni 15 sous 9 sur 10 ; à 9 ou 10, genou compris : voir un médecin aujourd'hui.";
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
  if (["sport_du_jour", "brief", "semaine", "point"].includes(sujet)) parts.push(CHOIX);
  if (sujet === "semaine") parts.push(SEMAINE);
  if (["sport_du_jour", "forme", "brief", "jour", "periode", "semaine"].includes(sujet)) parts.push(NOTES);
  if (["sport_du_jour", "forme", "brief", "point", "jour", "periode", "semaine"].includes(sujet)) parts.push(DOULEURS);
  if (sujet === "contexte" || sujet === "carnet") parts.push(CONTEXTE_CARNET);
  if (sujet === "rythme") parts.push(RYTHME);
  if (revue) parts.push(REVUE);
  // Mêmes consignes de forme que le brief de PROTOCOLE (jeffreyAsk « brief ») : ordre, 150 mots,
  // texte simple, première phrase courte, donnée absente dite et jamais inventée (G2, 05/11/2026).
  if (sujet === "brief") parts.push(`BRIEF DU MATIN : dans cet ordre, 150 mots au plus, texte simple (pas de titres, de gras ni de listes) : ${BRIEF_ORDER}. La première phrase est courte : c'est elle qu'on voit ou qu'on entend d'abord. S'il manque la nuit, la pesée ou le genou (« manque »), dites-le en une phrase et n'inventez jamais la valeur absente. Dites en une phrase les zones douloureuses du jour, et celles « pas notées » si d'autres le sont. Les rappels sont dans « rappels ». PROTOCOLE ne fournit pas la météo : sans météo de votre côté, n'en dites rien.`);
  return parts.join("\n\n");
}

// `adaptation` (23/12/2026) : ce que les douleurs du matin changent à cette séance, déjà en phrases.
const sessionsOf = (list) => (list || []).map((s) => ({ type: s.type, raison: s.reason, ...(s.adaptation ? { adaptation: s.adaptation.resume } : {}) }));

/** Une journée de `nextSessions` (aujourd'hui ou demain), sans les scores. */
function dayOf(day, { isToday }) {
  if (!day) return null;
  const out = {};
  if (isToday) out.statut = day.status === "closed" ? "terminée" : "ouverte";
  else out.date = day.date;
  if (day.note) out.note = day.note;
  if (day.douleurs) out.douleurs = day.douleurs;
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

function sportOf({ facts, nextSession, training, date, pains }) {
  const r = facts.realtime || {};
  return {
    aujourdhui: dayOf(nextSession?.today, { isToday: true }),
    demain: dayOf(nextSession?.tomorrow, { isToday: false }),
    seances_autorisees: allowedSessions(nextSession),
    seances_faites: { aujourdhui: r.seances_aujourdhui || [], hier: r.seances_hier || [] },
    genou: { aujourdhui: r.douleur_genou_aujourdhui ?? null, hier: r.douleur_genou_hier ?? null, resume: facts.summary?.genou ?? null },
    douleurs_zones: pains,
    seances_7j: facts.summary?.seances_7j ?? null,
    volume_hebdo_series: facts.summary?.volume_hebdo_series ?? null,
    // 10/12/2026 : séries par muscle face aux zones, et exercices sautés des 7 derniers jours.
    volume_7j: volumeForBridge(training, { asOf: date }),
    sautes_7j: skippedLast7(training, date),
  };
}

/** Muscles prioritaires « pas_assez » (brief, 10/12/2026). */
const toWork = (v) => v.muscles.filter((m) => m.prioritaire && m.etat === "pas_assez").map((m) => ({ muscle: m.muscle, series: m.series, min: m.zone.min, travaille_hier: m.travaille_hier }));

function energyOf(energy) {
  if (!energy) return null;
  return {
    statut: energy.status === "ok" ? "ok" : "incomplet",
    total: energy.total ?? null, libelle: scoreLabel(energy.total ?? null),
    modules: (energy.modules || []).map((m) => ({ nom: m.label, points: m.points, max: m.max, raison: m.reason ?? null })),
  };
}

function formeOf({ facts, energy, napMinutes, pains }) {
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
    douleurs_zones: pains,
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
  const training = ctx.data?.training || [];
  const pains = () => painZones(ctx.data?.painLog, ctx.date);
  const sport = () => sportOf({ facts, nextSession: ctx.nextSession, training, date: ctx.date, pains: pains() });
  let faits;
  if (sujet === "sport_du_jour") {
    faits = { heure: ctx.heure, ...sport(), notes_7j: notes7() };
  } else if (sujet === "semaine") {
    // 10/12/2026 : la semaine d'entraînement (bridgeWeek.js), plafonnée à WEEK_MAX_CHARS.
    // `sp`, pas `s` : `s` est le résumé 14 jours (facts.summary) dans tout buildReading.
    const sp = sport();
    const data = ctx.data || {};
    faits = capWeek({
      heure: ctx.heure,
      fenetre: { du: sp.volume_7j.du, au: sp.volume_7j.au },
      semaine_avec_match: !!ctx.planFor?.(ctx.date)?.matchWeek,
      basket_dimanche_precedent: basketPreviousSunday(data, ctx.date),
      semaine_calendrier: weekCalendar(data, ctx.date, ctx.planFor),
      seances_7j: weekSessions(training, ctx.date),
      volume_7j: sp.volume_7j,
      recommandeur: shortReco(ctx.nextSession),
      seances_autorisees: sp.seances_autorisees,
      genou: sp.genou,
      douleurs_zones: sp.douleurs_zones,
      notes_7j: notes7(),
    });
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
    faits = { heure: ctx.heure, ...formeOf({ facts, energy: ctx.energy, napMinutes: ctx.napMinutes, pains: pains() }), notes_7j: notes7() };
  } else if (sujet === "brief") {
    const sp = sport();
    faits = {
      heure: ctx.heure, ...formeOf({ facts, energy: ctx.energy, napMinutes: ctx.napMinutes, pains: sp.douleurs_zones }),
      // `a_travailler` (10/12/2026) : pecs ou épaules « pas_assez » sur 7 jours, une phrase au plus.
      seance: { aujourdhui: sp.aujourdhui, demain: sp.demain, seances_autorisees: sp.seances_autorisees, a_travailler: toWork(sp.volume_7j) },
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
      volume_7j: volumeForBridge(training, { asOf: ctx.date }),
      douleurs_zones: pains(),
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
  } else if (sujet === "rythme") {
    // 11/12/2026 : rythme des protéines à l'heure demandée ({ heure? }, défaut l'heure du calcul).
    const heure = checkHour(ctx.demande?.heure, ctx.heure);
    faits = proteinRhythm(ctx.data || {}, { today: ctx.date, heure, cible: facts.cibles_du_jour?.proteines ?? null });
    return done(faits, []);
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
