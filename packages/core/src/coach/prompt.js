// Construction du prompt Coach IA — extrait de src/App.jsx (apps/perso) le 05/08/2026,
// chantier RawCare Phase 0. Contenu inchangé, transformé de fermetures sur le state React
// en fonctions pures prenant un "sac de données" en paramètre. L'app assemble ce sac depuis
// son state + un `getSync("foodLog"/"foodOverrides")` frais (voir apps/perso/src/App.jsx)
// et appelle `buildCoachPrompt`/`buildCoachBriefing`.
//
// Vérifié par capture avant/après (navigateur, jeu de données réel seedé) sur
// `buildCoachPrompt(...).system`, `.user` ET `buildCoachBriefing(...)` — les trois textes
// exacts envoyés au modèle — identiques au caractère près.

import { today, nowHM, byDate, daysBetween, shiftDateKey, round, lastN } from "../dateUtils.js";
import { recommendSessions } from "../recommender.js";
import { isPoorNight, computeSleepScore } from "../energy.js";
import { buildZones, DEFAULT_ZONES } from "../pain.js";
import { exoProgress } from "../training.js";
import { volumeForCoach, zonesText } from "../volume.js";
// Libellé de confiance du TDEE pour le modèle (05/10/2026) : « élevée/moyenne/faible » au lieu
// de « fiable/moyenne/faible » — même mot que l'écran, clés internes inchangées.
const CONFIANCE = { fiable: "élevée", moyenne: "moyenne", faible: "faible" };
import { sessionLoad, sessionGenes, geneZoneLabel } from "../sessionLoad.js";
import { PHASES, phaseTarget, targetsForDate, kcalFromMacros, kcalOfEntry, isCutWindow, tdeeNow, weightTrend7, recompWindows, hasIntake, kcalTargetOn, waterTargetFor } from "../targets.js";
import { realDeficit } from "../tdee.js";
import { isPalierEntry } from "../palier.js";
import { MEALS as FOOD_MEALS, entriesFor as foodEntriesFor, alcoholGramsFor, mealHoursSentence } from "../nutrition/foodStore.js";

// 30/11/2026, décision de Yoann : plus d'avertissement médical de principe (Jeffrey le répétait à
// voix haute). Sans tutoiement ni vouvoiement : sert aux analyses (« tu »), au chat et au pont
// JEFFREY (« vous »). La phrase d'avertissement n'est volontairement pas citée.
export const NO_MEDICAL_DISCLAIMER = "Aucun avertissement médical de principe ni renvoi systématique vers un médecin ; une alerte de sécurité réelle (douleur hors base, séance à écarter) se dit toujours clairement.";

// Amorçage du profil permanent : reprend mot pour mot les règles de coaching qui étaient
// codées en dur dans le prompt jusqu'au 30/07/2026. Écrit une seule fois, à la première
// ouverture, puis c'est Yoann qui l'édite dans les Réglages — donc après les vacances il
// remplace lui-même l'objectif sans qu'un rebuild soit nécessaire.
export const SEED_COACH_PROFILE = `Sèche avant vacances, départ le 18/08/2026. Point de départ 101 kg le 27/07. Projection réaliste : 96-97,5 kg au 18/08 — l'objectif est de s'en rapprocher visuellement, pas de l'atteindre sur la balance. Attendu : environ 3-3,5 kg d'eau et de glycogène perdus sur les 10-14 premiers jours, le reste est de la vraie perte de gras, plus lente.

Lecture du poids : ne pas commenter la tendance avant le 05/08/2026 (avant, les chiffres sont pollués par la perte d'eau). Au-delà, toujours la moyenne glissante 7 jours, jamais un poids isolé.

Volume d'entraînement : ne jamais suggérer d'ajouter une séance ou du cardio à impact par rapport au basket habituel — contre-indication tendineuse (genou et coude) sur cette période.

Escalade : pas de jour attitré. À privilégier les jours Lower ou off, jamais un jour Upper.

Tenir compte des pas quotidiens dans l'analyse de tendance.`;

// Le modèle termine sa réponse par ce marqueur suivi du carnet de bord mis à jour. Choisi
// improbable dans une réponse normale pour éviter une coupure accidentelle. Si le marqueur
// est absent (le modèle n'a pas suivi la consigne), on garde le carnet précédent et on
// affiche la réponse entière : jamais de perte de mémoire silencieuse.
export const CARNET_MARK = "---CARNET---";
export const CARNET_MAX_CHARS = 900;

/**
 * Sépare la réponse affichée du carnet de bord, avec un plafond dur.
 *
 * La consigne demande CARNET_MAX_CHARS au modèle, mais il déborde en pratique (1026 car.
 * mesurés pour 900 demandés le 30/07/2026) : le plafond laisse donc de la marge, et coupe
 * sur une fin de ligne plutôt qu'en plein milieu d'une phrase — un carnet tronqué net
 * corromprait la mémoire relue à l'analyse suivante.
 */
export const CARNET_HARD_LIMIT = CARNET_MAX_CHARS * 2;
/** Plafond dur d'un carnet, coupé sur une fin de ligne ou de phrase (partagé avec le versement du
 *  pont JEFFREY, coachContext.js, 28/11/2026). */
export function capCarnet(journal) {
  if (journal.length <= CARNET_HARD_LIMIT) return journal;
  const cut = journal.slice(0, CARNET_HARD_LIMIT);
  const brk = Math.max(cut.lastIndexOf("\n"), cut.lastIndexOf(". "));
  return (brk > CARNET_HARD_LIMIT * 0.6 ? cut.slice(0, brk + 1) : cut).trim();
}
export function splitCarnet(raw) {
  const i = raw.indexOf(CARNET_MARK);
  if (i < 0) return { advice: raw, journal: null };
  const advice = raw.slice(0, i).trim();
  const journal = capCarnet(raw.slice(i + CARNET_MARK.length).trim());
  // Un carnet vide ou un conseil vide = découpage raté : on préfère tout afficher.
  if (!advice || !journal) return { advice: raw, journal: null };
  return { advice, journal };
}

// Hissé hors de buildCoachPrompt : buildCoachBriefing en a besoin aussi, et le laisser dans
// la portée de buildCoachPrompt provoquait un ReferenceError au clic sur « Copier le
// contexte » (invisible à la compilation, puisque l'erreur n'existe qu'à l'exécution).
// Les 14 derniers jours, aujourd'hui compris, JAMAIS un jour à venir : un repas planifié pour demain
// apparaissait comme passé (audit du 10/11/2026, point 15).
export const last14 = (arr) => arr.filter((e) => { const d = daysBetween(e.date, today()); return d >= 0 && d <= 14; }).sort(byDate);

// Détail des repas (nom + quantité de chaque aliment, par repas) : ce que `macros`
// (agrégats macroLog) ne peut pas montrer. Regroupé ici plutôt que dans `foodStore.js`,
// pour rester au plus près de ce que le Coach IA en fait (labels lisibles, jours vides
// omis) sans imposer cette forme au reste du module Nutrition.
export const mealsFor = (log, date) => {
  const out = {};
  FOOD_MEALS.forEach(({ key, label }) => {
    const items = foodEntriesFor(log, date).filter((e) => e.meal === key)
      .map((e) => `${e.name} ${e.q}g`);
    if (items.length) out[label] = items;
  });
  return out;
};

/**
 * `data` : { weight, sleep, training, knee, macros, notes, steps, targets, phase,
 *            foodLog, foodOverrides, profile, journal, zones, painLogs, identity }
 * `foodLog`/`foodOverrides` doivent être lus fraîchement par l'appelant (getSync), jamais
 * mis en cache, pour ne jamais rater une correction ou un repas ajouté entre deux appels.
 *
 * `elbow` (coude, retiré le 05/09/2026 — plus de douleur depuis le retour de vacances de
 * Yoann) n'est plus lu : `DEFAULT_ZONES` (packages/core/src/pain.js) ne porte plus qu'une
 * zone, genou.
 *
 * `zones`/`painLogs`/`identity` (RawCare, chantier Coach IA public — 06/08/2026) : additifs,
 * optionnels. Absents (apps/perso) → comportement identique bit pour bit à avant : zones
 * reconstruites depuis `DEFAULT_ZONES`/`knee`, identité par défaut "de Yoann, 43 ans,
 * athlète (muscu/basket/escalade)". Fournis (apps/public, zones dynamiques de
 * l'utilisateur — voir packages/core/src/pain.js) : `zones` = résultat déjà construit de
 * `buildZones(zoneDefs, painLogs, t0)`, `identity` = clause d'ouverture du `system`
 * substituée. Les champs douleur passent alors d'un format nommé genou à un tableau
 * générique par zone.
 */
export function buildCoachPrompt(data, note) {
  const { weight, sleep, training, knee, macros, notes, steps, targets, phase,
    foodLog, foodOverrides, profile, journal, zones, painLogs, identity, basketSchedule, weeklyPlan, energy, matchWeek, postMatch, targetHistory, palier, nextSession, painLog } = data;

  // Dépense adaptative (V7) : mêmes données, même calcul que la carte de l'onglet
  // Macros (`tdeeNow`) — jamais deux chiffres différents pour la même réalité.
  const tdeeResult = tdeeNow({ foodLog, overrides: foodOverrides, macros, weight, targets });
  const tgtW = phaseTarget(phase, targets);
  // Recomposition (chantier R, 02/10/2026) : pas de poids cible, le system l'annonce et donne
  // le mode de pilotage à la place. Les 3 autres phases gardent leur phrase à l'identique.
  // R4 : les règles attachées à la phase (`PHASES[phase].coach`, targets.js) suivent la clause,
  // plus le renvoi aux champs du prompt QUOTIDIEN (`palier_semaine`, `depense_estimee.
  // recomposition`) que le bilan n'a pas — d'où la phrase ajoutée ici et pas dans `coach`.
  const phaseClause = tgtW != null
    ? `Phase ${PHASES[phase].label}, poids cible ${tgtW} kg.`
    : `Phase ${PHASES[phase].label} — pas de poids cible, pilotage par la moyenne glissante 7 j (et son delta d'une semaine à l'autre).${PHASES[phase].coach ? ` ${PHASES[phase].coach} Appuie-toi sur \`palier_semaine\` et \`depense_estimee.recomposition\` (déjà calculés) plutôt que de recalculer.` : ""}`;
  const win = (arr, a, b) => arr.filter((e) => { const d = daysBetween(e.date, today()); return d >= a && d <= b; });
  const avgKey = (arr, k) => { const v = arr.map((e) => e[k]).filter((x) => x != null); return v.length ? round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
  // Moyennes 7 j du poids : même fonction que la tuile Dashboard / l'onglet Poids
  // (`weightTrend7`, chantier R) — valeurs identiques à l'ancien calcul local `avgKey`.
  const wt = weightTrend7(weight, today());
  const w7 = wt.avg7, w14 = wt.avg7prev;
  // Recomposition (R2) : déficit RÉEL (apports moyens loggés − dépense) sur 14 et 21 j avec sa
  // zone — même fonction que la carte TDEE (`recompWindows`), jamais deux chiffres. `null`
  // hors recomposition : le prompt des autres phases reste identique au caractère près.
  const recompSummary = PHASES[phase].noTarget ? (() => {
    const rw = recompWindows({ foodLog, overrides: foodOverrides, macros, weight, targets });
    const f = (r) => r.status === "ok" ? { deficit_reel: r.reading.deficit, zone: r.reading.zone, lecture: r.reading.label, confiance: CONFIANCE[r.reliability] ?? r.reliability } : { statut: r.reason };
    return { j14: f(rw.j14), j21: f(rw.j21) };
  })() : null;
  // Historique des paliers de cibles (R2, clé `targetHistory`) : seul moyen pour le coach de
  // savoir QUAND les kcal ont changé — sans ça, "ignorer la hausse de poids 2 semaines après
  // une hausse" est inapplicable. 90 j, du plus ancien au plus récent. Absent/vide → aucun bloc.
  // Seuls les VRAIS paliers (≥ 100 kcal net, ou appliqués depuis la carte) sont montrés au
  // coach — une retouche à total constant n'a pas à déclencher sa règle des 14 j.
  const histSorted = (targetHistory || []).filter((p) => p?.date).sort((a, b) => (a.date < b.date ? -1 : 1));
  const paliers = histSorted
    .filter((p, i) => isPalierEntry(p, histSorted[i - 1]) && daysBetween(p.date, today()) <= 90)
    .map((p) => ({ date: p.date, kcal: p.kcal, P: p.protein, G: p.carbs, L: p.fat, F: p.fiber, source: p.source }));
  // Moyennes 7 j sur les jours TERMINÉS (hier → J−7) : la journée en cours, incomplète, tirait la
  // moyenne vers le bas le matin (audit du 10/11/2026, point 8). Macros : seulement les jours qui
  // portent un apport (une ligne d'eau seule n'en est pas un) ; eau : les jours où elle est notée.
  const m7all = win(macros, 1, 7);
  const m7 = m7all.filter(hasIntake);
  const sessCount = (a, b) => { const o = {}; win(training, a, b).forEach((t) => { o[t.type] = (o[t.type] || 0) + 1; }); return o; };
  // Verdict du recommandeur ("Prochaine séance") : recalculé ici avec les mêmes données,
  // et injecté dans le prompt pour que le coach commente/valide UN seul avis au lieu de
  // produire le sien indépendamment (les deux pouvaient se contredire avant ce couplage).
  // `zones` passé tel quel (undefined pour apps/perso, reconstruit en interne par
  // recommendSessions exactement comme avant — voir recommender.js) : jamais deux verdicts
  // différents entre cette fonction et la carte "Prochaine séance" côté apps/public.
  const reco = recommendSessions({ training, knee, zones, sleep, targets, basketSchedule, weeklyPlan, energy, matchWeek, postMatch, painLog });

  // Phrase "Deux tendinopathies en rééduc : ..." du system prompt, construite en itérant
  // sur les zones (RawCare Phase 1, 06/08/2026) plutôt qu'écrite en dur pour exactement
  // deux zones — chaque zone porte sa propre `coachClause` (packages/core/src/pain.js).
  // Produit un texte identique au caractère près pour les 2 zones actuelles (genou, coude).
  const zonesForCoach = zones ?? buildZones(DEFAULT_ZONES, { knee }, today());
  // Seules les zones avec une clause de rééduc définie alimentent cette phrase — une zone
  // "Autre" côté apps/public (suivi libre, `coachClause: null`) n'a pas de contrainte
  // clinique à énoncer ici, mais reste visible pour le modèle via `summary.douleurs`.
  const zonesWithClause = zonesForCoach.filter((z) => z.coachClause);
  const zoneCount = (n) => (n === 1 ? "Une tendinopathie en rééduc" : n === 2 ? "Deux tendinopathies en rééduc" : `${n} tendinopathies en rééduc`);
  const frenchList = (arr) => (arr.length <= 1 ? (arr[0] || "") : `${arr.slice(0, -1).join(", ")} et ${arr[arr.length - 1]}`);
  const tendinopathiesClause = zonesWithClause.length
    ? `${zoneCount(zonesWithClause.length)} : ${frenchList(zonesWithClause.map((z) => z.coachClause))}. ` : "";

  // --- progression par exercice, calculée plutôt qu'envoyée en brut ---
  // Le dump des séries brutes sur 14 jours était le plus gros poste du prompt (mesuré :
  // il pesait pour l'essentiel des 7 457 tokens d'entrée) pour le signal le plus faible —
  // on demandait au modèle de faire de l'arithmétique dans une réponse de 500 mots, ce
  // qu'il survolait forcément. Le JS sait le faire exactement et gratuitement : on
  // n'envoie plus que la meilleure série par séance et la tendance qui en découle.
  // Le calcul vit dans `src/training.js` depuis V3 : l'écran de progression lit
  // exactement les mêmes fonctions, sur tout l'historique au lieu de 14 jours.
  const exoProgressData = exoProgress(last14(training), { history: training }); // tendance sur tout l'historique (20/12/2026)

  // Séances non-muscu : durée et RPE suffisent, il n'y a pas de séries à analyser. Depuis le
  // 08/10/2026 (fin du suivi des blocs), `charge` = RPE × durée (sessionLoad.js) et `gene`
  // = gêne articulaire notée pendant une escalade, seulement quand elles existent.
  const autresSeances = last14(training).filter((s) => !s.exercices)
    .map((s) => {
      const l = sessionLoad(s), g = sessionGenes(s);
      return { d: s.date.slice(5), t: s.type, ...(s.duration != null ? { min: s.duration } : {}), ...(s.rpe != null ? { rpe: s.rpe } : {}),
        ...(l ? { charge: l.load, niveau: l.level } : {}), ...(g ? { gene: g.map((x) => `${geneZoneLabel(x.zone)} ${x.pain}/10`).join(", ") } : {}) };
    });
  const anyGene = autresSeances.some((s) => s.gene);

  // --- temps réel : hier vs aujourd'hui, avec deltas explicites ---
  const findDay = (arr, d) => arr.find((e) => e.date === d);
  const y = shiftDateKey(today(), -1);
  const alcYest = alcoholGramsFor(foodLog, y), alcToday = alcoholGramsFor(foodLog, today());
  const wToday = findDay(weight, today()), wYest = findDay(weight, y);
  const mToday = findDay(macros, today()), mYest = findDay(macros, y);
  const sToday = findDay(sleep, today()), sYest = findDay(sleep, y);
  const trToday = training.filter((t) => t.date === today());
  const trYest = training.filter((t) => t.date === y);
  const basketTodayFlag = trToday.some((t) => t.type === "Basket");
  const waterTgtToday = waterTargetFor(targets.water, basketTodayFlag);
  const atToday = targetsForDate(today(), targets);
  const sToday_steps = findDay(steps, today()), sYest_steps = findDay(steps, y);
  const steps7 = avgKey(win(steps, 1, 7), "count"); // jours terminés (point 8)

  // Douleur : format nommé genou/coude si `zones` absent (apps/perso, identique bit pour
  // bit à avant), format générique par zone sinon (apps/public, N zones arbitraires — voir
  // le commentaire de `buildCoachPrompt` plus haut sur pourquoi ce n'est pas une option).
  const painRealtime = {};
  const painSummary = {};
  if (!zones) {
    const kToday = findDay(knee, today()), kYest = findDay(knee, y);
    const kLast = lastN(knee, 1)[0] ?? null;
    painRealtime.douleur_genou_hier = kYest ? { pain: kYest.pain, base_ok: kYest.baseline !== false } : null;
    painRealtime.douleur_genou_aujourdhui = kToday ? { pain: kToday.pain, base_ok: kToday.baseline !== false } : null;
    painSummary.genou = {
      derniere_douleur: kLast?.pain ?? null, derniere_date: kLast?.date ?? null,
      base_ok: kLast ? kLast.baseline !== false : null,
      jours_hors_base_14j: win(knee, 0, 13).filter((k) => k.baseline === false).length,
      douleur_moy_7j: avgKey(win(knee, 0, 6), "pain"), douleur_moy_7j_precedents: avgKey(win(knee, 7, 13), "pain"),
    };
    // Le coude (tendon distal du biceps) a été retiré le 05/09/2026 : plus de douleur depuis
    // le retour de vacances de Yoann, confirmé par lui. `summary.coude`/`douleur_coude_*`
    // disparaissent avec lui — `zonesForCoach` (DEFAULT_ZONES, ci-dessus) ne compte plus
    // qu'une zone, donc `tendinopathiesClause` s'ajuste déjà automatiquement à "Une
    // tendinopathie en rééduc : tendon quadricipital (...)".
  } else {
    const logs = painLogs || {};
    painRealtime.douleurs = zonesForCoach.map((z) => {
      const log = logs[z.key] || [];
      const t = findDay(log, today()), yy = findDay(log, y);
      return {
        zone: z.label,
        hier: yy ? { pain: yy.pain, base_ok: yy.baseline !== false } : null,
        aujourdhui: t ? { pain: t.pain, base_ok: t.baseline !== false } : null,
      };
    });
    painSummary.douleurs = zonesForCoach.map((z) => {
      const log = logs[z.key] || [];
      const last = lastN(log, 1)[0] ?? null;
      return {
        zone: z.label,
        derniere_douleur: last?.pain ?? null, derniere_date: last?.date ?? null,
        base_ok: last ? last.baseline !== false : null,
        jours_hors_base_14j: win(log, 0, 13).filter((k) => k.baseline === false).length,
        douleur_moy_7j: avgKey(win(log, 0, 6), "pain"), douleur_moy_7j_precedents: avgKey(win(log, 7, 13), "pain"),
      };
    });
  }

  // Mentions prose de la douleur dans le `user` (phrase courte + phrase longue avec la
  // règle de Silbernagel) : texte legacy verbatim si `zones` absent, sinon construites
  // depuis les libellés des zones réellement suivies — `null` si aucune, filtré à l'usage
  // plutôt que de laisser une mention "douleurs ()" vide.
  const painDomainClause = !zones
    ? "douleur genou (règle de Silbernagel, priorité absolue si elle a flambé — conditionne le Lower et le basket)"
    : zonesForCoach.length
      ? `douleur(s) suivie(s) (${zonesForCoach.map((z) => z.label).join(", ")}) — règle de Silbernagel, priorité absolue si l'une a flambé`
      : null;
  const painMentionShort = !zones ? "genou" : (zonesForCoach.length ? zonesForCoach.map((z) => z.label).join(", ") : null);
  // "Yoann" nommément pour apps/perso (comportement inchangé) ; générique dès qu'une
  // `identity` custom est fournie (apps/public — pas de nom à présumer).
  const authorLabel = identity ? "l'utilisateur" : "Yoann";

  const realtime = {
    hier: y, aujourdhui: today(), heure_analyse: nowHM(),
    poids: { hier: wYest?.kg ?? null, aujourdhui: wToday?.kg ?? null,
      delta: (wYest?.kg != null && wToday?.kg != null) ? round(wToday.kg - wYest.kg) : null },
    sommeil_nuit_derniere: sToday ? { heures: round(sToday.hours, 2), qualite: sToday.quality ?? null, score: computeSleepScore(sToday) } : null,
    sommeil_avant_hier: sYest ? { heures: round(sYest.hours, 2), qualite: sYest.quality ?? null } : null,
    // `alcool_g` (T5, 04/10/2026) : grammes d'alcool loggés via la saisie libre — ajouté
    // seulement si > 0 (prompt identique à avant sinon). Jamais une cible.
    // `kcal` (29/10/2026) : Jeffrey a remarqué qu'il n'avait pas le total du jour. Même calcul que
    // l'onglet Nutrition (`kcalOfEntry` : vraies calories des aliments, 4/4/9 + fibres sinon).
    macros_hier: mYest ? { kcal: Math.round(kcalOfEntry(mYest)), proteines: mYest.protein, glucides: mYest.carbs, lipides: mYest.fat, fibres: mYest.fiber, eau_ml: mYest.water, ...(alcYest > 0 ? { alcool_g: alcYest } : {}) } : null,
    macros_aujourdhui_en_cours: mToday ? { kcal: Math.round(kcalOfEntry(mToday)), cible_kcal: Math.round(kcalFromMacros(atToday.protein, atToday.carbs, atToday.fat, atToday.fiber)), proteines: mToday.protein, glucides: mToday.carbs, lipides: mToday.fat, fibres: mToday.fiber, eau_ml: mToday.water, cible_eau_ml: waterTgtToday, ...(alcToday > 0 ? { alcool_g: alcToday } : {}) } : null,
    repas_hier: mealsFor(foodLog, y),
    repas_aujourdhui: mealsFor(foodLog, today()),
    pas_hier: sYest_steps?.count ?? null, pas_aujourdhui: sToday_steps?.count ?? null,
    seances_hier: trYest.map((t) => t.type),
    seances_aujourdhui: trToday.map((t) => t.type),
    ...painRealtime,
  };

  const volumeRaw = volumeForCoach(training);
  const volumeHebdo = Object.values(volumeRaw).some((n) => n > 0) ? volumeRaw : null;
  const summary = {
    phase: PHASES[phase].label, poids_cible: tgtW,
    poids: { dernier: lastN(weight, 1)[0]?.kg ?? null, moy_7j: w7, moy_7j_precedents: w14, tendance_kg_sur_semaine: (w7 != null && w14 != null) ? round(w7 - w14) : null,
      // 3e semaine seulement en Recomposition (règle "perte > 0,3 kg/sem sur 2 semaines") —
      // ajoutée aux autres phases, elle changerait leur prompt, vérifié identique par hash.
      ...(PHASES[phase].noTarget ? { moy_7j_il_y_a_2_sem: wt.avg7prev2, tendance_kg_sem_precedente: wt.deltaWeekPrev } : {}) },
    macros_moy_7j: { proteines: avgKey(m7, "protein"), glucides: avgKey(m7, "carbs"), lipides: avgKey(m7, "fat"), fibres: avgKey(m7, "fiber"), eau_ml: avgKey(m7all, "water") },
    cibles: { proteines: atToday.protein, glucides: atToday.carbs, lipides: atToday.fat, fibres: atToday.fiber, eau_ml: targets.water },
    // Sommeil et genou : ces agrégats remplacent les tableaux bruts 14 j qui étaient
    // envoyés en plus et n'apportaient rien de plus que ce que le JS calcule ici.
    sommeil: {
      heures_moy_7j: avgKey(win(sleep, 0, 6), "hours"), qualite_moy_7j: avgKey(win(sleep, 0, 6), "quality"),
      // Mauvaises nuits (07/12/2026, fin de la règle « short sleeper ») : moins de 6 h de sommeil
      // réel ou qualité 2/4 ou moins, même règle que le recommandeur (`isPoorNight`).
      mauvaises_nuits_7j: win(sleep, 0, 6).filter(isPoorNight).length,
    },
    pas_moy_7j: steps7 != null ? Math.round(steps7) : null,
    seances_7j: sessCount(0, 6), seances_14j: sessCount(0, 13),
    // Volume hebdo par groupe musculaire (T2, 04/10/2026) : séries COCHÉES des 7 derniers jours
    // (hors gainage/isométries), même calcul que la carte de l'onglet Séances. Omis si aucune
    // série de muscu sur la semaine (le prompt reste alors identique à avant).
    ...(volumeHebdo ? { volume_hebdo_series: volumeHebdo } : {}),
    ...painSummary,
    recommandeur: {
      top: reco.suggestions[0] ? { type: reco.suggestions[0].type, score: reco.suggestions[0].score, motif: reco.suggestions[0].reason } : null,
      alternatives: reco.suggestions.slice(1).map((s) => ({ type: s.type, score: s.score })),
      a_eviter: reco.avoid.map((a) => ({ type: a.type, motif: a.reason })),
      // Recommandeur temporel (chantier S, S2, 04/10/2026) : même verdict que la carte du
      // Dashboard — journée encore ouverte ou terminée (créneaux, match loggé), et la séance
      // prévue demain. Absent (apps/public) → rien d'ajouté, prompt identique à avant.
      ...(nextSession ? {
        ...(nextSession.today.douleurs ? { douleurs_du_matin: nextSession.today.douleurs, seances_adaptees: nextSession.today.suggestions.filter((s) => s.adaptation).map((s) => ({ type: s.type, adaptation: s.adaptation.resume })) } : {}),
        journee: nextSession.today.status === "closed" ? `terminée — ${nextSession.today.note}` : "en cours",
        demain: nextSession.tomorrow.suggestions[0] ? { date: nextSession.tomorrow.date, type: nextSession.tomorrow.suggestions[0].type, motif: nextSession.tomorrow.suggestions[0].reason } : null,
      } : {}),
    },
    // Dépense adaptative (V7) : le JS peut désormais donner un déficit EXACT au lieu
    // que le coach l'estime à la louche à partir du poids et des apports. `null` tant
    // qu'il n'y a pas assez de recul — jamais un chiffre non fiable.
    depense_estimee: tdeeResult.status === "ok" ? {
      kcal_j: tdeeResult.tdee, confiance: CONFIANCE[tdeeResult.reliability] ?? tdeeResult.reliability, fenetre_jours: tdeeResult.days,
      deficit_reel_vs_cible: realDeficit(Math.round(kcalFromMacros(atToday.protein, atToday.carbs, atToday.fat, atToday.fiber)), tdeeResult.tdee),
      chevauche_perte_eau: tdeeResult.overlapsWater,
      ...(recompSummary ? { recomposition: recompSummary } : {}),
    } : { statut: "pas assez de données", ...(recompSummary ? { recomposition: recompSummary } : {}) },
    ...(paliers.length ? { paliers } : {}),
    // "Palier de la semaine" (R3) : verdict figé calculé par le JS (packages/core/src/palier.js),
    // transmis tel quel — même contrat que `recommandeur` : le coach le commente/nuance, il
    // n'en invente pas un autre. Absent hors recomposition → rien n'est ajouté.
    ...(palier?.result ? { palier_semaine: {
      semaine_du: palier.weekOf, action: palier.result.action, delta_kcal: palier.result.deltaKcal,
      cibles_proposees: palier.result.proposed, raisons: palier.result.reasons,
      applique: palier.appliedAt ? `oui (${palier.appliedAt})` : "non",
    } } : {}),
  };
  const palierInstr = palier?.result
    ? ` Le champ \`palier_semaine\` est la proposition de cibles de la semaine, déjà calculée par le JS (observation d'environ 14 j après un palier, décision toujours un samedi, déficit réel 14/21 j, tendance de poids) : commente-la, nuance-la ou signale un désaccord argumenté, mais ne propose JAMAIS un autre palier chiffré de ton côté, et ne pousse pas à l'appliquer si \`applique\` vaut "non" — c'est son choix.`
    : "";
  const recompInstr = recompSummary
    ? ` En Recomposition, \`depense_estimee.recomposition\` donne le déficit RÉEL (apports moyens loggés − dépense, PAS la cible) sur 14 et 21 j avec sa zone (visée 100-300, haut 300-500, trop élevé > 500, surplus = hors objectif) : c'est la lecture de référence, utilise-la telle quelle ; si les deux fenêtres ne tombent pas dans la même zone, dis-le au lieu d'en choisir une.`
    : "";
  const paliersBlock = paliers.length
    ? `\nPALIERS DE CIBLES (90 j, du plus ancien au plus récent) — chaque ligne est une date où les cibles kcal/macros ont changé (clé \`paliers\` du RÉSUMÉ) : ${JSON.stringify(paliers)}\nDans les 14 jours qui suivent une HAUSSE de kcal, une petite hausse de poids est de l'eau/glycogène : ne la commente jamais comme une reprise de gras, et ne propose pas de nouveau palier avant la fin de cette période d'observation.`
    : "";

  const notesTxt = last14(notes).map((n) => `${n.date} : ${n.text}`).join("\n")
    + ((note || "").trim() && !notes.some((n) => n.date === today() && n.text === note.trim())
        ? `${last14(notes).length ? "\n" : ""}${today()} : ${note.trim()}` : "");

  // dataset fusionné jour par jour (pour corrélation poids ↔ macros/eau/fibres/pas) — remplace les tableaux bruts séparés
  const days14 = [...new Set([...last14(weight), ...last14(macros), ...last14(steps)].map((e) => e.date))].sort();
  const merged = days14.map((d) => {
    const w = weight.find((e) => e.date === d);
    const m = macros.find((e) => e.date === d);
    const st = steps.find((e) => e.date === d);
    const kcal = m ? Math.round(kcalOfEntry(m)) : null;
    // Cible en vigueur CE jour-là (historique des paliers), pas celle d'aujourd'hui (point 9).
    const cibleKc = kcalTargetOn(d, targets, targetHistory);
    // Clés courtes et champs nuls omis : sur 14 lignes, les `"proteines":null` répétés
    // pesaient pour rien. Une légende explicite les abréviations dans le prompt.
    const row = { d: d.slice(5), p: w?.kg, kc: kcal, P: m?.protein, G: m?.carbs, L: m?.fat,
      F: m?.fiber, eau: m?.water, pas: st?.count,
      cible_kc: cibleKc };
    Object.keys(row).forEach((k) => { if (row[k] == null) delete row[k]; });
    return row;
  });

  // La fenêtre d'objectif ne produit plus qu'un constat FACTUEL, généré depuis la
  // config éditable (dates + cibles) : plus de dates en dur, et plus de disparition
  // silencieuse du bloc le jour où la fenêtre se termine.
  const cutOn = isCutWindow(today(), targets);
  const daysToEnd = cutOn ? daysBetween(today(), targets.cut.end) : null;
  const tempBlock = cutOn ? `

OBJECTIF EN COURS — fenêtre du ${targets.cut.start} au ${targets.cut.end} (encore ${daysToEnd} j) : cibles macros actives ${atToday.protein}P/${atToday.carbs}G/${atToday.fat}L/${atToday.fiber}fibres (~${Math.round(kcalFromMacros(atToday.protein, atToday.carbs, atToday.fat, atToday.fiber))} kcal).` : "";

  // Les RÈGLES de l'objectif (projection réaliste, quand lire la balance, interdiction
  // d'ajouter du volume à impact…) vivent désormais dans le profil permanent, éditable
  // par Yoann — elles ne sont plus en dur dans ce fichier.
  const profileBlock = (profile || "").trim()
    ? `

CONTEXTE PERMANENT écrit par ${authorLabel} — à traiter comme des contraintes, pas des suggestions :
${profile.trim()}` : "";

  // Découpage system / user : le rôle et les contraintes permanentes ne changent pas
  // d'un appel à l'autre, les données oui. Le champ `system` est rendu avant les
  // messages, donc cette partie stable formera le préfixe — utile si on active le cache
  // un jour, et plus propre en attendant. Les consignes de sortie restent en fin de
  // message utilisateur, là où elles ont fait leurs preuves (l'historique de troncatures
  // de ce module ne justifie pas de les déplacer maintenant).
  // `identity` (RawCare, chantier Coach IA public) : remplace la clause nommée "de Yoann,
  // 43 ans, athlète (...)" — absente pour apps/perso, comportement identique à avant.
  const who = identity ?? "de Yoann, 43 ans, athlète (muscu/basket/escalade)";
  const system = `Tu es le coach personnel tout-en-un ${who} : à la fois coach sportif, kinésithérapeute, nutritionniste et coach de vie. ${phaseClause} ${tendinopathiesClause}Protéines hautes prioritaires. Escalade = volume de tirage : pas le jour où des séries de tirage ou de flexion du coude ont déjà été cochées.${tempBlock}${profileBlock}`;


  const user = `TEMPS RÉEL — hier vs aujourd'hui (regarde d'abord ça, c'est le plus actionnable). "heure_analyse" est l'heure EXACTE de cette analyse : les champs "_aujourdhui"/"_en_cours" (pas, macros, eau) ne couvrent que depuis ce matin jusqu'à cette heure-là, jamais la journée entière — ne les juge JAMAIS insuffisants par rapport à une cible de journée complète (3000 pas ou 600 kcal à 8h du matin, c'est juste tôt, pas un problème). Pour macros/eau spécifiquement, base-toi sur "repas_aujourdhui" (par nom de repas) plutôt que sur le total brut : ${mealHoursSentence()} — "Pré-training", "Post-training" et "Extra" sont des repas flexibles, jamais un repère horaire (les deux premiers sont liés à une séance, pas à l'heure de la journée). Un repas plus tardif déjà rempli n'est pas suspect : ${authorLabel} planifie parfois ses repas à l'avance dans la journée.
${JSON.stringify(realtime)}

RÉSUMÉ 14 JOURS (moyennes fiables, tendance de fond) :
${JSON.stringify(summary)}

JOUR PAR JOUR — pour corréler apports et variations de poids (rétention d'eau via sodium/glucides vs vraie perte de masse grasse). Clés : d=date, p=poids, kc=kcal, P/G/L=protéines/glucides/lipides, F=fibres, eau=ml, pas, cible_kc=cible kcal du jour. Un champ absent = pas de donnée ce jour-là :
${JSON.stringify(merged)}

PROGRESSION PAR EXERCICE (14 j) — déjà calculée, ne refais pas l'arithmétique. "series_max" = meilleure série de chaque séance au format "MM-JJ poidsXreps" (ou "MM-JJ Ns" pour les exercices en gainage, mesurés en secondes) ; "tendance" compare le volume (charge × reps, ou les secondes en gainage) de la dernière séance à la précédente${exoProgressData.some((x) => x.rir) ? ' ; "rir" = reps en réserve déclarées par séance (même ordre, 3 = 3 ou plus, null = non renseigné) — une série identique avec plus de RIR est une progression (effort moindre), pas une stagnation' : ""} :
${JSON.stringify(exoProgressData)}
${autresSeances.length ? `Séances sans séries (basket/escalade) : ${JSON.stringify(autresSeances)}\n"charge" = RPE × minutes (charge-séance de Foster ; légère ≤ 300, grosse ≥ 540 — c'est le proxy de charge de tirage sur le coude pour l'escalade).${anyGene ? ' "gene" = gêne(s) articulaire(s) ressentie(s) PENDANT la séance (zone + intensité /10, plusieurs zones possibles), distincte du journal de douleur quotidien : si elle revient d\'une séance à l\'autre, dis-le explicitement.' : ""}` : ""}${paliersBlock}
${notesTxt ? `\nNOTES DE CONTEXTE écrites par ${authorLabel} (14 j, ex. alcool, insomnie, petite blessure) — à prendre en compte activement dans l'analyse :\n${notesTxt}\n` : ""}
${(journal || "").trim() ? `CARNET DE BORD — état que TU as écrit à la fin de ta dernière analyse. C'est ta mémoire : appuie-toi dessus pour enchaîner (a-t-il appliqué ce que tu avais demandé ? où en est la progression ?) au lieu de repartir de zéro.\n${journal.trim()}\n` : "CARNET DE BORD : vide, c'est ta première analyse. Tu le créeras en fin de réponse.\n"}
Structure ta réponse en deux temps :
1. **Aujourd'hui / les prochaines 24h** : à partir du bloc TEMPS RÉEL, dis-lui concrètement quoi faire (ou éviter) MAINTENANT — ${["séance", "nutrition", "hydratation", "récupération", painMentionShort ? `douleurs (${painMentionShort})` : null].filter(Boolean).join(", ")} — en te basant sur ce qui s'est passé hier et sur les notes de contexte. \`repas_hier\`/\`repas_aujourdhui\` donnent le détail réel des aliments par repas (pas seulement les totaux macros) : commente la COMPOSITION si elle appelle un conseil concret (répartition protéique entre repas, repas trop pauvre/trop riche en fibres, timing autour de l'entraînement) — pas une simple relecture de la liste. Le champ \`recommandeur\` (dans RÉSUMÉ 14 JOURS) donne déjà un verdict calculé sur la séance du jour (score + motif, alternatives, à éviter) : appuie-toi dessus au lieu d'en recalculer un autre de ton côté — commente-le, nuance-le ou signale un désaccord argumenté si tu vois un facteur qu'il ignore, mais ne propose pas une séance différente sans le dire explicitement.${nextSession ? " Si `recommandeur.journee` indique une journée terminée, ne propose AUCUNE séance pour aujourd'hui (au mieux de la mobilité) : parle de `recommandeur.demain`, la séance prévue demain (prévision, à confirmer avec le genou et la nuit)." : ""}
2. **Tendance de fond (14 jours)** : ce qui se dessine sur la durée et ce qu'il faut ajuster pour la semaine à venir, EN CORRÉLANT explicitement poids, kcal, macros, fibres et eau à partir du dataset JOUR PAR JOUR (ex. un pic de poids coïncide-t-il avec un pic de glucides/sodium la veille plutôt qu'un vrai surplus calorique ? un manque de fibres ou d'eau coïncide-t-il avec une stagnation ?). Le champ \`depense_estimee\` (dans RÉSUMÉ 14 JOURS) donne déjà la dépense énergétique réelle calculée par le JS (tendance de poids lissée vs apports réels) avec son niveau de confiance et sa fenêtre : utilise CE chiffre pour le déficit plutôt que d'en estimer un toi-même à la louche à partir du poids et des apports bruts. S'il chevauche la perte hydrique du début de sèche (\`chevauche_perte_eau\`) ou si la confiance est "faible", dis-le explicitement et nuance en conséquence — ne présente jamais ce chiffre comme définitif dans ce cas. S'il vaut "pas assez de données", n'invente pas de dépense chiffrée.${recompInstr}${palierInstr}
Traite explicitement CHAQUE domaine : ${["poids (bruit quotidien vs moyenne glissante)", "macros (protéines jour le jour, reste en moyenne 7j)", "eau (jours de basket +0,5 L)", "sommeil (impact récup)", "pas quotidiens (corrélation activité/résultat)", `séances (équilibre Upper/Lower, progressive overload exercice par exercice, gestion de charge sur l'escalade${volumeHebdo ? `, volume hebdo par groupe — \`volume_hebdo_series\` : séries cochées sur 7 j, ${zonesText()}` : ""})`, painDomainClause].filter(Boolean).join(", ")}.
Sois direct, concret, chiffré, sans préambule ni rappel du contexte, sans reciter les données brutes (cite seulement les chiffres qui appuient un conseil) : va droit aux conseils, en bullet points courts. Limite stricte : 500 mots maximum au total — écourte les détails plutôt que de laisser une section inachevée, et termine toujours par une phrase de conclusion complète. ${NO_MEDICAL_DISCLAIMER}

Puis, APRÈS ta conclusion, écris la ligne \`${CARNET_MARK}\` seule, et en dessous la version mise à jour du carnet de bord. Règles du carnet : c'est un ÉTAT, pas un journal — tu réécris la version complète à chaque fois, tu élagues ce qui est résolu ou périmé, tu gardes ce qui est en cours. ${CARNET_MAX_CHARS} caractères maximum. Y faire figurer : où en est la progression (chiffrée), ce que tu as demandé de changer et si ça a été appliqué, ce qui a marché ou pas, les points de vigilance en cours. Pas de conseils dedans, pas de redite de la réponse ci-dessus.`;

  // `facts` (chantier J, J1.1) : les mêmes données, sans les consignes de sortie de l'analyse,
  // pour la conversation avec Jeffrey (`coach/jeffrey.js`). Additif : system/user inchangés.
  // `cibles_du_jour` (pont JEFFREY, G1, 05/11/2026) : cibles du jour même quand rien n'est encore
  // saisi (le reste des macros se calcule contre elles). Additif : system/user inchangés.
  const ciblesDuJour = {
    kcal: Math.round(kcalFromMacros(atToday.protein, atToday.carbs, atToday.fat, atToday.fiber)),
    proteines: atToday.protein, glucides: atToday.carbs, lipides: atToday.fat, fibres: atToday.fiber, eau_ml: waterTgtToday,
  };
  return { system, user, facts: { system, realtime, summary, exoProgress: exoProgressData, autresSeances, notesTxt, journal: (journal || "").trim(), cibles_du_jour: ciblesDuJour } };
}

/**
 * Prompt du bilan long terme (bouton "Analyse approfondie" du Coach IA, point 4 du chantier
 * "4 points IA", 07/09/2026). Distinct de `buildCoachPrompt` : pas de bloc "temps réel"
 * jour/hier, pas de carnet de bord (ce n'est pas l'analyse quotidienne) — uniquement les
 * faits déjà calculés par `computeBilanFacts` (packages/core/src/bilan.js), que le modèle
 * interprète et priorise plutôt que de recalculer. Même principe que le prompt quotidien :
 * "le JS calcule les faits, l'IA les juge", ici étendu sur plusieurs mois.
 *
 * `data` : { facts, phase, targets, profile, identity, notes }. `identity` optionnelle
 * (apps/public, même convention que `buildCoachPrompt`) — absente pour apps/perso, clause
 * "de Yoann, 43 ans, athlète (...)" par défaut. `notes` (le journal `notes` complet, pas
 * juste 14 jours comme le prompt quotidien) : sur 3 mois, une note isolée ("insomnie",
 * "alcool hier soir"…) compte moins que la RÉCURRENCE — un contexte qui explique par
 * exemple une corrélation escalade/douleur ou sommeil/énergie. Absent → pas de bloc notes,
 * comportement identique à avant cet ajout.
 */
export function buildBilanPrompt({ facts, phase, targets, profile, identity, notes }) {
  const tgtW = phaseTarget(phase, targets);
  // Même clause de phase que le prompt quotidien (Recomposition = pas de poids cible), avec les
  // règles R4 attachées à la phase — sans le renvoi aux champs `palier_semaine`/
  // `depense_estimee.recomposition`, absents du bilan.
  const phaseClause = tgtW != null
    ? `Phase ${PHASES[phase].label}, poids cible ${tgtW} kg.`
    : `Phase ${PHASES[phase].label} — pas de poids cible, pilotage par la moyenne glissante 7 j (et son delta d'une semaine à l'autre).${PHASES[phase].coach ? ` ${PHASES[phase].coach}` : ""}`;
  // Seules les clauses de rééduc servent ici (pas l'état du jour, hors sujet pour un bilan
  // long terme) — `{}` en logs suffit, `zoneState` retombe sur un état neutre inutilisé.
  const zonesForCoach = buildZones(DEFAULT_ZONES, {}, today());
  const zonesWithClause = zonesForCoach.filter((z) => z.coachClause);
  const zoneCount = (n) => (n === 1 ? "Une tendinopathie en rééduc" : n === 2 ? "Deux tendinopathies en rééduc" : `${n} tendinopathies en rééduc`);
  const frenchList = (arr) => (arr.length <= 1 ? (arr[0] || "") : `${arr.slice(0, -1).join(", ")} et ${arr[arr.length - 1]}`);
  const tendinopathiesClause = zonesWithClause.length
    ? `${zoneCount(zonesWithClause.length)} : ${frenchList(zonesWithClause.map((z) => z.coachClause))}. ` : "";
  const authorLabel = identity ? "l'utilisateur" : "Yoann";
  const who = identity ?? "de Yoann, 43 ans, athlète (muscu/basket/escalade)";

  // Traduction des clés camelCase (bilan.js) en clés françaises lisibles côté prompt, même
  // convention que `summary`/`realtime` dans `buildCoachPrompt`. `null` explicite conservé
  // (pas supprimé) : le modèle doit voir qu'un point a été considéré mais manque de données,
  // pas juste l'absence silencieuse d'une clé.
  const faits = {
    fenetre_jours: facts.fenetreJours,
    records: facts.records ? { count: facts.records.count, seances: facts.records.sessions } : null,
    depense_reelle: facts.deficitReel ? {
      kcal_j: facts.deficitReel.tdee, deficit_vs_cible: facts.deficitReel.deficit,
      delta_kg: facts.deficitReel.deltaKg, jours: facts.deficitReel.days, confiance: CONFIANCE[facts.deficitReel.reliability] ?? facts.deficitReel.reliability,
    } : null,
    projection_fin_seche: facts.projectionFinSeche ? {
      poids_kg: facts.projectionFinSeche.projectedKg, date_fin: facts.projectionFinSeche.endDate,
      jours_restants: facts.projectionFinSeche.daysLeft,
    } : null,
    type_delaisse: facts.typeDelaisse ? { type: facts.typeDelaisse.type, jours_depuis: facts.typeDelaisse.daysSince } : null,
    regularite_seche: facts.regulariteSeche ? { pct_dans_la_cible: facts.regulariteSeche.pct, jours_logges: facts.regulariteSeche.loggedDays } : null,
    sommeil_vs_energie: facts.sommeilVsEnergie ? {
      score_apres_bonne_nuit: facts.sommeilVsEnergie.goodAvg, score_apres_mauvaise_nuit: facts.sommeilVsEnergie.poorAvg,
      n_bonnes: facts.sommeilVsEnergie.goodN, n_mauvaises: facts.sommeilVsEnergie.poorN,
    } : null,
    escalade_vs_douleur_genou: facts.escaladeVsDouleurGenou ? {
      douleur_moy_apres_grosse_seance: facts.escaladeVsDouleurGenou.heavyAvgPain,
      douleur_moy_apres_seance_legere_normale: facts.escaladeVsDouleurGenou.otherAvgPain,
      n_grosses: facts.escaladeVsDouleurGenou.heavyN, n_autres: facts.escaladeVsDouleurGenou.otherN,
    } : null,
    fibres_vs_stagnation_poids: facts.fibresVsStagnationPoids ? {
      fibres_moy_semaines_stagnation: facts.fibresVsStagnationPoids.stagnantWeeksAvgFiber,
      fibres_moy_semaines_perte: facts.fibresVsStagnationPoids.droppingWeeksAvgFiber,
      n_semaines_stagnation: facts.fibresVsStagnationPoids.stagnantWeeksN, n_semaines_perte: facts.fibresVsStagnationPoids.droppingWeeksN,
    } : null,
    kcal_semaine: (facts.kcalSemaine || []).filter((w) => w.avgKcal != null)
      .map((w) => ({ semaine: w.weekStart, kcal_moy: w.avgKcal, jours: w.days })),
  };

  const profileBlock = (profile || "").trim()
    ? `

CONTEXTE PERMANENT écrit par ${authorLabel} — à traiter comme des contraintes, pas des suggestions :
${profile.trim()}` : "";
  const system = `Tu es le coach personnel tout-en-un ${who} : à la fois coach sportif, kinésithérapeute, nutritionniste et coach de vie. ${phaseClause} ${tendinopathiesClause}${profileBlock}`;

  // Notes de contexte sur la fenêtre du bilan (pas seulement 14 jours comme le prompt
  // quotidien) : sur 3 mois, c'est la récurrence qui est le signal ("insomnie" notée 6 fois
  // en 90 jours peut expliquer une corrélation sommeil/énergie), pas une note isolée.
  const notesInWindow = (notes || []).filter((n) => daysBetween(n.date, today()) <= facts.fenetreJours);
  const notesTxt = notesInWindow.map((n) => `${n.date} : ${n.text}`).join("\n");
  const notesBlock = notesTxt
    ? `\n\nNOTES DE CONTEXTE écrites par ${authorLabel} sur la période (${notesInWindow.length}, ex. alcool, insomnie, petite blessure) — repère les récurrences, pas juste les mentions isolées :\n${notesTxt}\n` : "";

  const user = `BILAN LONG TERME — ${facts.fenetreJours} derniers jours. Ce n'est PAS l'analyse quotidienne habituelle : le JS a déjà calculé des corrélations et tendances chiffrées sur plusieurs mois (pas 14 jours). Ton rôle est d'INTERPRÉTER ces chiffres, pas de les recalculer ni d'en inventer d'autres. Un champ \`null\` veut dire "pas assez de données" — ne l'invente jamais, dis simplement qu'il n'y a pas assez de recul sur ce point précis plutôt que de l'ignorer silencieusement.

FAITS CALCULÉS :
${JSON.stringify(faits)}
${notesBlock}
Rédige un bilan de fond, structuré ainsi :
1. **Tendances majeures** sur la période — ce qui se dégage vraiment sur ${facts.fenetreJours} jours, pas ce qui bouge au jour le jour.
2. **Corrélations notables** — commente en priorité celles qui montrent un écart net entre les deux groupes comparés ; pour celles qui sont marginales ou absentes, une phrase courte suffit plutôt que de forcer un commentaire.${notesTxt ? " Si une récurrence dans les notes de contexte peut expliquer une corrélation ou une tendance, dis-le explicitement." : ""}
3. **Ce qu'il faut ajuster** pour les semaines à venir, concrètement.
Sois direct, chiffré, sans réciter les données brutes (cite seulement ce qui appuie un conseil).${tendinopathiesClause ? " Priorité absolue à la sécurité tendineuse si un signal genou ressort des faits." : ""} Limite stricte : 600 mots maximum, termine toujours par une conclusion complète. ${NO_MEDICAL_DISCLAIMER}`;

  // `faits` et `notes` (pont JEFFREY, G1) : les mêmes faits sans les consignes de rédaction.
  return { system, user, faits, notes: notesTxt };
}

/**
 * Briefing complet à coller dans une conversation claude.ai.
 *
 * Volontairement PLUS riche que le prompt API : ici les tokens ne coûtent rien
 * (l'abonnement couvre la conversation), donc on garde les séries brutes que le prompt
 * API n'envoie plus, et on ajoute le profil et le carnet pour que la conversation
 * démarre avec tout le contexte. C'est le pendant « suivi de fond » du point du jour.
 */
export function buildCoachBriefing(data) {
  const { training, foodLog, sleep, knee, zones, painLogs } = data;
  const { system, user } = buildCoachPrompt(data, "");
  const brut = last14(training).filter((s) => s.exercices).map((s) => ({
    d: s.date, t: s.type,
    ex: s.exercices.map((e) => ({ n: e.nom, s: e.series.map((x) => `${x.poids || 0}x${x.val || 0}${x.leg ? "/" + x.leg : ""}`) })),
  }));
  const repasBrut = [...new Set(last14(foodLog).map((e) => e.date))].sort().map((d) => ({ d, ...mealsFor(foodLog, d) }));
  // Dump douleur brut : "Genou brut" seul si `zones` absent (le coude a été retiré le
  // 05/09/2026, plus de journal à dumper), une ligne par zone réelle sinon — mêmes raisons
  // que dans buildCoachPrompt.
  const painBrut = !zones
    ? `Genou brut : ${JSON.stringify(last14(knee))}`
    : (zones.length
        ? zones.map((z) => `${z.label} brut : ${JSON.stringify(last14((painLogs || {})[z.key] || []))}`).join("\n")
        : "Aucune zone de douleur suivie.");
  return `${system}

${user.split("Structure ta réponse en deux temps")[0].trim()}

SÉRIES BRUTES 14 jours (détail complet, pour analyser la progressive overload exercice par exercice) :
${JSON.stringify(brut)}

REPAS BRUTS 14 jours (détail complet, aliment par aliment) :
${JSON.stringify(repasBrut)}

Sommeil brut : ${JSON.stringify(last14(sleep))}
${painBrut}

---
Fais-moi une revue de fond : tendances sur la durée, corrélations entre apports/activité/poids/récupération, et ce qu'il faut ajuster pour la semaine à venir. Tu peux me poser des questions.`;
}
