// RECOMMANDEUR — historique des séances + état des zones de douleur (genou, coude).
// Sort des suggestions classées ET des séances à éviter.
//
// RawCare Phase 1 (06/08/2026) : le gate/la pénalité par zone de douleur, et l'historique
// d'exposition, sont désormais génériques par TAG de charge (`chargeTags` sur les types de
// séance, packages/core/src/session/templates.js) plutôt que câblés sur les noms "genou"/
// "coude" — un futur sport taggé "genou" ou "tirage" (voir session/catalog.js) hérite déjà
// du cooldown et du gate dur sans nouvelle branche de code, juste une ligne dans
// AMBER_PENALTY et un `chargeTags` sur son type. Le texte des raisons affichées et le score
// de base par type de séance restent en revanche écrits à la main : ce sont des conseils en
// langage naturel propres à chaque sport (la formulation diffère volontairement d'un type à
// l'autre), pas des données interchangeables — les généraliser ferait perdre la nuance
// voulue. Vérifié par diff caractère près sur les scénarios de la Phase 0 + des scénarios
// ciblant spécifiquement chaque nuance non généralisée (cooldown genou, exclusions croisées,
// magnitudes de pénalité par type).
//
// RawCare, chantier "parité apps/public", Lot F (06/08/2026) : le catalogue étendu
// (session/catalog.js — Course à pied/Vélo/Foot) rejoint le scoring via le nouveau paramètre
// optionnel `extraSports` (liste de noms). Absent (tous les appels apps/perso +
// coach/prompt.js) → aucun bloc supplémentaire ne s'exécute, sortie identique bit pour bit à
// avant ce lot. Chaque sport reste un bloc de score ÉCRIT À LA MAIN (même principe que
// Basket/Escalade ci-dessus) — "généraliser les sports" veut dire "un bloc de plus par
// sport activé", pas une boucle générique sur le catalogue. Vérifié par diff caractère près :
// sans `extraSports`, identique à avant ; avec, scénarios dédiés (genou hors base, cut
// window, exclusions croisées avec Basket sur le tag "genou" partagé).
import { today, byDate, daysBetween, fmtHM, shiftDateKey } from "./dateUtils.js";
import { buildZones, DEFAULT_ZONES, mergeZoneStates } from "./pain.js";
import { TEMPLATES } from "./session/templates.js";
import { SPORTS_CATALOG } from "./session/catalog.js";
import { sessionLoad, sessionGene, geneZoneLabel, GENE_THRESHOLD } from "./sessionLoad.js";
import { isCutWindow } from "./targets.js";
import { exerciseSessions, exerciseTrend } from "./training.js";
import { metaFor } from "./session/exoMeta.js";
import { isPoorNight } from "./energy.js";
import { painState, avoidReason } from "./douleurs.js";

// Flexion du coude CHARGÉE (04/10/2026, demande de Yoann) : ce qui empêche l'escalade le même
// jour n'est plus le TYPE de séance (« Upper fait aujourd'hui ») mais ce qui a été réellement
// fait — au moins une série COCHÉE d'un exercice taggé coude qui charge la flexion : tirages
// horizontal ET vertical (rowing, tirage vertical, variantes poulie/disque) et curl marteau
// (flexion pure, même prise neutre que l'escalade — ajouté après discussion : le plan
// horizontal/vertical compte moins que la prise et le volume de flexion du coude). Face pull
// exclu (arrière d'épaule, charge légère). Les exercices propres à la séance Mobilité (dont l'iso
// coude de prévention, taggé biceps) ne comptent jamais ; mais un tirage AJOUTÉ à une séance
// Mobilité et coché compte comme dans une Upper (08/12/2026, signalé par Yoann : escalade proposée
// après un tirage vertical et un rowing ajoutés à sa mobilité du matin).
// Gestion de charge prudente, pas une conclusion de recherche (dit à Yoann). Métadonnées lues
// par nom via `metaFor` (session/exoMeta.js, partagé avec le volume hebdo T2).
const MOBILITE_OWN = new Set((TEMPLATES["Mobilité"]?.exos || []).map((e) => e.n));
const isHeavyPull = (nom) => { const e = metaFor(nom); return !!e && e.tendon === "coude" && (e.mouvement === "tirage" || e.groupe === "biceps"); };
/** Noms des exercices de tirage lourd avec au moins une série cochée à la date `dateKey`. */
export function heavyPullDoneOn(training, dateKey) {
  const names = new Set();
  (training || []).filter((t) => t.date === dateKey).forEach((t) => (t.exercices || []).forEach((e) => {
    if (t.type === "Mobilité" && MOBILITE_OWN.has(e.nom)) return;
    if (e.soin && e.mode === "temps") return; // tenue de soin du coude (24/12/2026) : pas un tirage
    if ((isHeavyPull(e.nom) || isHeavyPull(e.origine)) && (e.series || []).some((x) => x.fait)) names.add(e.nom);
  }));
  return [...names];
}

// Pénalité (score) quand la zone associée à ce tag est ambre, par type de séance porteur du
// tag. Magnitude différente par type (l'escalade pèse plus lourd sur le coude que l'Upper, à
// volume égal — prises fermées, à-coups) : une future entrée pour un nouveau sport taggé
// "genou"/"tirage" s'ajoute ici, pas dans une nouvelle branche de recommendSessions.
const AMBER_PENALTY = {
  genou: { "Lower A": 10, "Lower B": 10, "Basket": 8, "Course à pied": 8, "Foot": 10 },
  tirage: { "Upper A": 10, "Upper B": 10, "Escalade": 12 },
};

// État neutre pour un gate ("genou"/"tirage") sans zone correspondante dans `zones` — cas
// normal pour un utilisateur apps/public qui n'a suivi qu'une seule zone, ou aucune. Ne
// gate/pénalise rien, silencieux (RawCare, onboarding — 06/08/2026).
const NEUTRAL_ZONE = { unknown: false, painLast: null, flagged7: 0, red: false, amber: false, note: null, redWhy: null };

// `zones` (RawCare, onboarding — 06/08/2026) : résultat déjà construit de `buildZones(zoneDefs,
// logs, t0)`, optionnel et additif. Absent (apps/perso, coach/prompt.js) → comportement
// identique bit pour bit à avant : `buildZones(DEFAULT_ZONES, {knee, elbow}, t0)` en interne.
// Fourni (apps/public) → zones dynamiques de l'utilisateur, potentiellement 0 à N zones,
// gate "genou"/"tirage" absent toléré via NEUTRAL_ZONE plutôt qu'un crash.
// Planning Basket fixe (01/09/2026) — `basketSchedule` optionnel : `{ weekly: [0-6],
// matchDates: ["AAAA-MM-JJ"] }` (0=dimanche...6=samedi, comme `Date#getDay()`). Absent
// (comportement de tous les appelants avant ce chantier, et d'apps/public qui ne le fournit
// pas encore) → `isScheduledBasket` renvoie toujours `false`, aucun changement de
// comportement. Objectif : le recommandeur sait qu'un Basket est prévu AVANT qu'il soit
// loggé — jours fixes récurrents (entraînement hebdo) ET dates ponctuelles (calendrier de
// matchs, irrégulier d'une semaine à l'autre, jamais un simple jour de semaine).
function isScheduledBasket(basketSchedule, dateKey) {
  if (!basketSchedule) return false;
  if (basketSchedule.matchDates?.includes(dateKey)) return true;
  if (!basketSchedule.weekly?.length) return false;
  // Arithmétique locale pure (mêmes `new Date(y, m-1, d)` que `shiftDateKey`), jamais un
  // aller-retour par un instant UTC — même piège déjà corrigé ailleurs dans ce projet.
  const [y, m, d] = dateKey.split("-").map(Number);
  return basketSchedule.weekly.includes(new Date(y, m - 1, d).getDay());
}

// Planning idéal (onglet TDEE, "Planning idéal") : bonus de score MODÉRÉ, pas un remplacement
// des suggestions calculées — Yoann veut que le recommandeur "privilégie ce programme mais
// puisse l'adapter" (douleur, sommeil, charge, score d'énergie, jours de repos manquants),
// donc un simple bonus additif qui s'ajoute à tout ce qui précède (05/09/2026), jamais un
// score plancher ni un gate. `weeklyPlan` (optionnel, additif) : liste de "familles" de
// séance prévues pour AUJOURD'HUI (ex. `["Lower"]`, `["Mobilité","Basket"]`, `["Repos"]`),
// déjà résolue par l'appelant (apps/perso/src/App.jsx) selon le jour de la semaine ET la
// variante avec/sans match — le recommandeur reste agnostique du contenu du planning
// lui-même, il ne sait que matcher une famille à un type de séance suggéré.
// `matchWeek` (14/09/2026, optionnel, additif) : vrai si un match est prévu ce dimanche
// (résolu par l'appelant depuis `basketSchedule.matchDates`, même logique que la variante
// "avecMatch"/"sansMatch" du planning idéal). Absent/faux → comportement identique bit pour
// bit à avant (Lower reste `variant("Lower A","Lower B")`). Vrai → bascule la suggestion
// "BAS DU CORPS" vers Lower C (semaine à volume réduit, une seule séance) plutôt que
// d'alterner A/B — c'est le seul effet de ce paramètre, le reste du scoring (charge,
// fatigue, genou) est partagé sans distinction.
const PLAN_BONUS = 18;
// Score réservé au basket planifié (entraînement fixe / match) : au-dessus de tout calcul.
const SCHEDULED_SCORE = 999;
// Planning idéal = proposition PAR DÉFAUT (chantier S, 04/10/2026, décision de Yoann —
// remplace le bonus modéré +18 du 05/09/2026) : le type planifié encore en lice passe devant
// toutes les autres suggestions (sauf le basket planifié), d'au moins `PLAN_LEAD` points.
// Le recommandeur ne s'en écarte que pour une raison EXPLICITE : une sécurité (`avoid` —
// genou, déjà fait aujourd'hui…, le type n'est alors même plus dans `sugg`) ou un signal de
// fatigue (sommeil/charge/énergie), auquel cas l'ancien bonus modéré s'applique et la raison
// le dit — le planning redevient adaptable ces jours-là.
const PLAN_LEAD = 10;
function matchesPlanFamily(type, family) {
  if (family === "Repos") return type === "Mobilité"; // la récup = la séance Mobilité (07/10/2026)
  return type.startsWith(family);
}
function applyPlanBonus(sugg, weeklyPlan, fatigue) {
  if (!weeklyPlan?.length) return;
  const planned = sugg.filter((s) => weeklyPlan.some((f) => matchesPlanFamily(s.type, f)));
  if (!planned.length) return;
  const others = sugg.filter((s) => !planned.includes(s) && s.score < SCHEDULED_SCORE);
  const maxOther = others.length ? Math.max(...others.map((s) => s.score)) : 0;
  planned.forEach((s) => {
    const fam = weeklyPlan.find((f) => matchesPlanFamily(s.type, f));
    const family = fam === "Repos" ? "Mobilité" : fam; // libellé affiché (07/10/2026 : la récup = Mobilité)
    if (s.score >= SCHEDULED_SCORE) return; // basket planifié : déjà en tête, rien à ajouter
    if (fatigue) {
      s.score += PLAN_BONUS;
      s.reason += ` Planning idéal du jour : ${family} — signal de fatigue, le planning n'est pas imposé aujourd'hui.`;
      return;
    }
    s.score = Math.max(s.score, maxOther + PLAN_LEAD);
    s.reason += ` Planning idéal du jour : ${family} — proposition par défaut.`;
  });
}

// `postMatch` (04/10/2026, optionnel, additif) : vrai le lundi qui suit un dimanche de match
// (résolu par l'appelant depuis `basketSchedule.matchDates`). Prime sur `matchWeek` : le bloc
// "BAS DU CORPS" suggère alors "Full Body" (base Lower C + 1 pec/dos/épaule) au lieu de
// Lower A/B/C. Absent/faux → comportement identique à avant. "Full Body" compte à la fois
// comme Upper ET comme Lower dans les décomptes et les "déjà fait aujourd'hui" — il contient
// les deux.
// `asOf` (chantier S, 04/10/2026, optionnel) : date de référence de la recommandation, au
// format "AAAA-MM-JJ". Absent → `today()`, comportement identique à avant. Sert à calculer
// la séance de DEMAIN (`nextSession.js`) : toutes les fenêtres, "déjà fait aujourd'hui",
// fraîcheur des relevés douleur et basket planifié dérivent de cette seule variable `t0` —
// c'est la seule lecture de la date du jour dans ce module (audit du 04/10/2026).
// `limit` (chantier S, optionnel, défaut 3) : nombre de suggestions renvoyées — `nextSession.js`
// demande toute la liste pour filtrer par créneau AVANT de couper à 3.
// `inProgress` (10/12/2026, optionnel) : séance ouverte mais pas encore enregistrée
// (`{ date, type }`, le brouillon du carnet). Ne sert qu'à la règle « pas de bas du corps deux
// jours de suite » : `nextSession.js` la passe pour DEMAIN quand un Lower est en cours aujourd'hui.
export function recommendSessions({ training, knee, elbow, zones, sleep, targets, extraSports, basketSchedule, weeklyPlan, energy, matchWeek, postMatch, asOf, inProgress, painLog, limit = 3 }) {
  const t0 = asOf ?? today();
  // Dos, Achille, coude du matin (23/12/2026, douleurs.js) : déconseillent seulement le Basket ou
  // l'Escalade un jour « fort », jamais Upper ni Lower (la séance est adaptée, adaptation.js). Le
  // genou garde ses règles et passe avant. Sans `painLog` : aucun effet.
  const pains = painLog?.length ? painState(painLog, t0, { training }) : null;
  const isUpper = (t) => t.type === "Upper A" || t.type === "Upper B" || t.type === "Full Body";
  // "Lower C" (01/09/2026, semaine avec match) compte dans le volume/dernier-fait Lower
  // affiché. Jusqu'au 14/09/2026, elle restait hors de `variant("Lower A","Lower B")` —
  // jamais suggérée/évitée automatiquement. Revu ce jour-là (retour de Yoann : le
  // recommandeur ne proposait jamais Lower C malgré la carte "Planning idéal" qui l'annonce
  // le lundi d'une semaine avec match) : `matchWeek` (optionnel, additif — voir plus bas)
  // bascule désormais la suggestion vers Lower C plutôt que A/B. Le gate de sécurité genou
  // (dKnee, plus bas) reste correct dans tous les cas : il est déjà basé sur `chargeTags`,
  // pas sur ce littéral.
  const isLower = (t) => t.type === "Lower A" || t.type === "Lower B" || t.type === "Lower C" || t.type === "Full Body";
  // `d >= 0` indispensable : sans lui, une entrée datée dans le futur (le sélecteur de
  // date le permet) donne un écart négatif, donc « <= n » est vrai et elle compte dans
  // la semaine écoulée. Même garde-fou que le helper global `withinDays`.
  const within = (arr, n) => arr.filter((e) => { const d = daysBetween(e.date, t0); return d >= 0 && d <= n; });
  // "Mobilité" (04/09/2026, apps/perso — TEMPLATES) : récup/mobilité choisie librement,
  // jamais une charge d'entraînement. Exclue des signaux de fatigue à court terme (load3) et
  // du décompte de jours enchaînés (streak/trainedDays) pour ne jamais pénaliser à tort une
  // séance de récupération — demande explicite : aucun impact négatif sur les suggestions
  // futures. Reste dans `training` sans filtre partout ailleurs (historique, Coach IA, "7 j
  // derniers" par type exact) : seuls ces deux signaux génériques "toute séance compte"
  // avaient besoin de l'exclure. Toujours vrai pour apps/public, qui ne logue jamais ce type.
  const isLoadBearing = (t) => t.type !== "Mobilité";
  const daysSince = (pred) => {
    const hits = training.filter(pred);
    return hits.length ? daysBetween(hits[hits.length - 1].date, t0) : Infinity;
  };
  // `chargeTags` d'un type de séance, TEMPLATES (6 types apps/perso) OU SPORTS_CATALOG
  // (Lot F : Course à pied/Vélo/Foot, jamais dans TEMPLATES) — un type présent dans les deux
  // n'existe pas, donc l'ordre du `??` n'a pas d'incidence. Sans ce fallback, une séance
  // "Foot" ne serait jamais reconnue comme exposition genou pour le cooldown/l'exclusion
  // croisée avec Lower/Basket.
  const chargeTagsOf = (type) => TEMPLATES[type]?.chargeTags ?? SPORTS_CATALOG[type]?.chargeTags;
  // Généralisé sur les tags de charge : "depuis combien de jours un type taggé `tag` n'a
  // pas été fait" — remplace le flag `knee` figé sur Lower/Basket, marche pour n'importe
  // quel type taggé "genou"/"tirage", y compris au catalogue.
  const daysSinceTag = (tag) => daysSince((t) => chargeTagsOf(t.type)?.includes(tag));
  const ago = (d) => (isFinite(d) ? (d === 0 ? "aujourd'hui" : d === 1 ? "hier" : `il y a ${d} j`) : "jamais fait");
  const cap = (d) => (isFinite(d) ? Math.min(d, 7) : 7);

  // volume des 7 derniers jours
  const w = within(training, 6);
  const upper7 = w.filter(isUpper).length;
  const lower7 = w.filter(isLower).length;
  const basket7 = w.filter((t) => t.type === "Basket").length;
  const climb7 = w.filter((t) => t.type === "Escalade").length;
  // Lot F : toujours calculés (jamais seulement si `extraSports` les active) — inoffensif
  // pour apps/perso, qui ne logue jamais ces types (toujours 0), et alimente honnêtement le
  // décompte "séances sur 7 j" du bloc Repos même pour un sport désactivé après coup.
  const run7 = w.filter((t) => t.type === "Course à pied").length;
  const foot7 = w.filter((t) => t.type === "Foot").length;
  const bike7 = w.filter((t) => t.type === "Vélo").length;

  const dUpper = daysSince(isUpper);
  const dLower = daysSince(isLower);
  const dBasket = daysSince((t) => t.type === "Basket");
  const dClimb = daysSince((t) => t.type === "Escalade");
  const dRun = daysSince((t) => t.type === "Course à pied");
  const dFoot = daysSince((t) => t.type === "Foot");
  const dBike = daysSince((t) => t.type === "Vélo");
  const dKnee = daysSinceTag("genou"); // Lower + Basket + Course à pied + Foot (tag partagé)
  // `dKneeEff` (planning Basket prévu → gate du Lower comme si déjà arrivé) a été retiré le
  // 13/09/2026 avec le gate 48h lui-même (voir le bloc BAS DU CORPS plus bas) — `basketToday`
  // reste seul nécessaire, pour le bloc BASKET (score 999 le jour de l'entraînement prévu).
  const basketToday = isScheduledBasket(basketSchedule, t0);

  // Charge de la dernière séance d'escalade : jusqu'au 03/08/2026 la pénalité « escalade
  // récente » était FORFAITAIRE ; de V5 au 08/10/2026 elle était modulée par le NOMBRE DE
  // BLOCS ; depuis le 08/10/2026 par la charge-séance RPE × durée (sessionLoad.js, Foster
  // 2001). `sessionLoad` renvoie `null` sans durée ET RPE, et le forfait d'origine
  // s'applique alors tel quel : pas de charge supposée à partir d'une donnée absente.
  const lastClimb = training.filter((t) => t.type === "Escalade").slice(-1)[0];
  const climbLast = dClimb <= 1 ? sessionLoad(lastClimb) : null;
  // Pénalité modulée : une session légère pèse moins qu'un forfait, une grosse pèse plus.
  const CLIMB_PEN = { legere: 4, normale: 8, grosse: 14 };
  const climbPen = climbLast ? CLIMB_PEN[climbLast.level] : 8;
  const climbWhy = climbLast
    ? `Escalade ${dClimb === 0 ? "aujourd'hui" : "hier"} : charge ${climbLast.load} (${climbLast.duration} min × RPE ${climbLast.rpe}) — ${climbLast.level === "grosse" ? "grosse session, tirage lourd sur le coude" : climbLast.level === "legere" ? "session légère, impact limité sur le coude" : "charge de tirage normale"}.`
    : "Escalade récente : allège le tirage (coude).";
  // Gêne articulaire notée PENDANT la dernière escalade (08/10/2026, sessionLoad.js) : à
  // partir de GENE_THRESHOLD/10, le lendemain pénalise l'escalade (plus fort) et le tirage
  // lourd — même logique qu'une zone ambre, mais sur un seul jour et sans journal quotidien.
  // Les orteils (30/10/2026) ne pénalisent que l'escalade : le haut du corps ne les sollicite pas.
  const climbGene = dClimb <= 1 ? sessionGene(lastClimb) : null;
  const pullGene = dClimb <= 1 ? sessionGene(lastClimb, { pullOnly: true }) : null;
  const geneHot = !!(climbGene && climbGene.pain >= GENE_THRESHOLD);
  const pullGeneHot = !!(pullGene && pullGene.pain >= GENE_THRESHOLD);
  const GENE_PEN = { upper: 8, climb: 12 };
  const geneText = (g) => `Gêne ${geneZoneLabel(g.zone)} ${g.pain}/10 à la dernière escalade → à ménager.`;
  const geneWhy = geneHot ? geneText(climbGene) : "";
  const pullGeneWhy = pullGeneHot ? geneText(pullGene) : "";

  // Zones de douleur, génériques par tag de charge (RawCare Phase 1) — `buildZones`
  // (packages/core/src/pain.js) sait désormais gérer N zones arbitraires ; `apps/perso`
  // continue de fournir exactement les deux mêmes journaux (knee/elbow) via `DEFAULT_ZONES`.
  // Le genou est un gate dur : pas de donnée fraîche ⇒ prudence par défaut. Le coude ne
  // module que des scores tant qu'une douleur réelle n'est pas notée (silencieux sinon).
  const z = zones ?? buildZones(DEFAULT_ZONES, { knee, elbow }, t0);
  // `gateTag` peut être une chaîne (DEFAULT_ZONES, une zone par gate) ou un tableau (zones
  // libres d'apps/public, Lot E : un utilisateur peut choisir "genou"+"tirage" sur une même
  // zone, ou aucun tag pour un suivi pur) — `matchesTag` gère les deux formes, `null`/absent
  // ne matchant jamais rien. Plusieurs zones peuvent gater le même tag (ex. "Genou gauche"/
  // "Genou droit") : `mergeZoneStates` les combine (le pire l'emporte), et redonne l'état
  // inchangé pour un unique élément — comportement bit pour bit identique à avant sur
  // DEFAULT_ZONES, qui n'a qu'une zone par gate.
  const matchesTag = (gateTag, tag) => gateTag === tag || (Array.isArray(gateTag) && gateTag.includes(tag));
  const kneeZones = z.filter((zn) => matchesTag(zn.gateTag, "genou"));
  const tirageZones = z.filter((zn) => matchesTag(zn.gateTag, "tirage"));
  const K = kneeZones.length ? mergeZoneStates(kneeZones.map((zn) => zn.state)) : NEUTRAL_ZONE;
  const E = tirageZones.length ? mergeZoneStates(tirageZones.map((zn) => zn.state)) : NEUTRAL_ZONE;
  const { unknown: kneeUnknown, painLast, flagged7, red: kneeRed, amber: kneeAmber, note: kneeNote } = K;
  const kLast = K.last;
  const elbowRed = E.red, elbowAmber = E.amber;
  // Raison chiffrée réutilisée sur Upper et Escalade quand le coude est sensible. La
  // dernière douleur peut être absente alors que la zone est ambre (relevé hors base il y
  // a 4-6 j, donc compté dans `flagged7` mais périmé comme état) : on ne prétend pas
  // afficher un chiffre du jour dans ce cas.
  const elbowWhy = E.painLast != null
    ? `Coude ${E.painLast}/10${E.flagged7 ? `, ${E.flagged7} j hors base sur 7` : ""}`
    : `Coude : ${E.flagged7} j hors base sur les 7 derniers jours`;

  // Sommeil récent — nudge, pas un blocage : contrairement au genou (tendinopathie, donc
  // gate dur), une mauvaise nuit est un facteur de prudence parmi d'autres, pas un verdict
  // de sécurité. Pas de donnée = pas de pénalité (silencieux), pour ne pas punir une simple
  // absence de saisie comme le ferait le genou.
  //
  // Signal = `isPoorNight` (energy.js) depuis le 07/12/2026 : moins de 6 h de sommeil réel OU
  // qualité 2/4 ou moins. Du 07/08 au 07/12/2026, seule la qualité comptait (règle « short
  // sleeper ») ; Yoann l'a abandonnée pour privilégier le sommeil et la récupération.
  const lastNight = (sleep || []).slice().sort(byDate).pop();
  const lastNightFresh = lastNight && daysBetween(lastNight.date, t0) <= 1;
  const sleepPoor = lastNightFresh && isPoorNight(lastNight);
  const sleepNote = sleepPoor ? `Mauvaise nuit (${fmtHM(lastNight.hours)}${lastNight.quality != null ? `, qualité ${lastNight.quality}/4` : ""}) → séance allégée ou repos conseillé.` : null;

  // Charge des 3 derniers jours (fatigue à court terme) — distinct du volume 7 j déjà
  // utilisé plus haut : plusieurs séances sur 3 jours signale une fatigue qu'une moyenne
  // hebdomadaire peut masquer.
  //
  // Seuil relevé de 3 à 7 (14/08/2026, retour de Yoann — athlète, pas un pratiquant
  // occasionnel) : sa normale déclarée va jusqu'à 2 séances/jour (donc 4-6 sur 3 jours),
  // à laquelle l'ancien seuil ≥3 déclenchait quasiment en permanence — pénalisant à tort
  // Upper/Lower/Basket/Escalade (via fatigueScore) ET gonflant Repos, même sans aucun
  // vrai signe de fatigue. 7 ne se déclenche donc que nettement au-dessus de sa normale.
  const load3 = within(training, 2).filter(isLoadBearing).length;
  const loadHigh = load3 >= 7;

  // Score d'énergie façon Samsung Health (05/09/2026, packages/core/src/energy.js) : même
  // philosophie que `sleepPoor`/`loadHigh` — un nudge, jamais un gate dur. `energy` est
  // optionnel et additif (absent → aucun effet, comportement identique à avant ce
  // paramètre) ; un score "insufficient" (donnée manquante, ex. FC repos jamais
  // synchronisée) n'est PAS pénalisé non plus, pour ne jamais punir une absence de saisie
  // comme le ferait le genou. Seuil 75/100 choisi par Yoann le 07/12/2026, quand le score a
  // été calé sur Samsung Health : sous 75, Samsung lit « Correct » et conseille déjà d'y aller
  // doucement. Avant : 50, sur l'ancien score, qui ne déclenchait
  // presque jamais.
  const energyLow = energy?.status === "ok" && energy.total < 75;
  const energyNote = energyLow ? `Score d'énergie bas (${energy.total}/100) → séance allégée ou repos conseillé.` : null;

  // Fenêtre d'objectif (sèche avant vacances) : la règle du profil est de ne jamais AJOUTER
  // de volume à impact par rapport au rythme habituel — donc on n'interdit pas Basket/
  // Escalade (ils restent dans sa rotation normale), mais on n'inflate plus leur score et on
  // favorise un peu plus le repos, pour ne pas pousser vers plus de séances que d'habitude.
  const cutOn = isCutWindow(t0, targets);

  // ce qui est déjà fait aujourd'hui
  const todayTypes = training.filter((t) => t.date === t0).map((t) => t.type);
  const upperToday = todayTypes.some((x) => x.startsWith("Upper") || x === "Full Body");
  const lowerToday = todayTypes.some((x) => x.startsWith("Lower") || x === "Full Body");
  const climbToday = todayTypes.includes("Escalade");
  // Remplace `upperToday` pour l'escalade (04/10/2026) : séries de tirage réellement cochées.
  const pullToday = heavyPullDoneOn(training, t0);
  const kneeToday = todayTypes.some((x) => chargeTagsOf(x)?.includes("genou"));
  // Sports du catalogue étendu réellement actifs pour cet utilisateur (Lot F) — absent/vide
  // pour apps/perso, donc aucun des trois blocs ci-dessous ne pousse de suggestion/avoid.
  const active = new Set(extraSports || []);

  // variante la moins récente
  const variant = (a, b) => {
    const da = daysSince((t) => t.type === a), db = daysSince((t) => t.type === b);
    return da >= db ? a : b;
  };

  const sugg = [], avoid = [];
  const push = (arr, type, score, reason) => arr.push({ type, score, reason });

  // Nudge fatigue partagé (sommeil + charge 3j), appliqué à toute option encore en lice —
  // jamais à Repos, qui doit au contraire en profiter.
  const fatigueScore = (s) => s - (sleepPoor ? 6 : 0) - (loadHigh ? 6 : 0) - (energyLow ? 6 : 0);
  const fatigueReason = () => [sleepNote, loadHigh ? `${load3} séances sur les 3 derniers jours → fatigue à surveiller.` : null, energyNote].filter(Boolean).join(" ");

  // ---- HAUT DU CORPS : jamais bloqué par le genou, mais bloqué par le coude ----
  const upV = variant("Upper A", "Upper B");
  if (elbowRed) {
    push(avoid, "Upper A / B", 0, `Coude : ${E.redWhy}. Volume de tirage à suspendre jusqu'au retour à la base (Silbernagel).`);
  } else if (climbToday) {
    push(avoid, "Upper A / B", 0, "Escalade déjà faite aujourd'hui — volume de tirage sur le coude, ne pas empiler un Upper.");
  } else {
    let upScore = 20 + (2 - upper7) * 12 + cap(dUpper);
    let upReason = `Upper ${upper7}/2 cette semaine · dernier ${ago(dUpper)}.`;
    if (kneeRed) { upScore += 18; upReason += " Genou à ménager → c'est l'option sûre, jambes au repos."; }
    if (elbowAmber) { upScore -= AMBER_PENALTY.tirage["Upper A"]; upReason += ` ${elbowWhy} → charge de tirage prudente, prises neutres/pronation.`; }
    if (dClimb <= 1) { upScore -= climbPen; upReason += ` ${climbWhy}`; }
    if (pullGeneHot) { upScore -= GENE_PEN.upper; upReason += ` ${pullGeneWhy}`; }
    if (dUpper === 0) { upScore -= 32; upReason = `Haut du corps déjà fait aujourd'hui (${upper7}/2 cette semaine) — à reprendre après récupération.`; }
    upScore = fatigueScore(upScore);
    const upFat = fatigueReason(); if (upFat) upReason += ` ${upFat}`;
    push(sugg, upV, upScore, upReason);
  }

  // ---- BAS DU CORPS ----
  // Gate 48h RETIRÉ le 13/09/2026 (demande explicite de Yoann) : avec un planning basket
  // fixe (mercredi/vendredi + matchs dimanche), le gate "pas de Lower dans les 48h suivant
  // TOUTE exposition genou" ne laissait plus qu'un seul jour par semaine où Lower pouvait
  // sortir — alors que le score vise 2 séances Lower/semaine (`lower7`). Seul l'état RÉEL de
  // la douleur (rouge/ambre, `kneeRed`/`kneeAmber`) gate ou pénalise désormais Lower — plus
  // aucune règle basée sur "combien de jours depuis la dernière exposition genou". `dKnee`/
  // `dKneeEff` restent utilisés ailleurs (Basket, Course à pied, Foot — leurs propres
  // exclusions "déjà fait aujourd'hui", un souci de fatigue générale plutôt que de tendon,
  // hors scope de cette demande) : rien d'autre n'a changé.
  //
  // Correctif du 14/09/2026 : le retrait ci-dessus a supprimé PAR ERREUR la vérification
  // "Lower déjà fait aujourd'hui" — elle était fusionnée dans la même condition que le
  // cooldown 48h (`kneeToday || dKneeEff === 0`) et est partie avec lui. Repéré par Yoann :
  // un Lower C loggé le matin restait quand même suggéré en premier l'après-midi. Restauré
  // ÉTROITEMENT via `lowerToday` (Lower A/B/C fait aujourd'hui, déjà calculé plus haut) —
  // volontairement PAS `kneeToday`/`dKnee` (Basket/Course/Foot inclus), qui réintroduirait
  // exactement la contrainte large que Yoann vient de faire retirer.
  //
  // Jamais deux jours de suite (10/12/2026, décision de Yoann) : une séance du bas du corps
  // (Lower A, B, C ou Full Body) faite la veille écarte les quatre aujourd'hui, comme une séance
  // « à éviter », jamais une simple pénalité. Raison : le tendon quadricipital a besoin d'environ
  // 48 h entre deux charges lourdes (synthèse nette de collagène négative ~36 h après la charge,
  // Magnusson 2010). Le basket n'est PAS concerné : ce n'est pas le gate 48 h retiré le 13/09/2026.
  // Date exacte de la veille (jamais `dLower === 1`, qui lit le dernier élément du tableau).
  // `inProgress` : séance ouverte la veille, pas encore enregistrée (prévision de demain).
  const yesterdayKey = shiftDateKey(t0, -1);
  const lowerYesterday = training.find((t) => t.date === yesterdayKey && isLower(t))
    ?? (inProgress?.date === yesterdayKey && isLower(inProgress) ? { ...inProgress, open: true } : null);
  const loLabel = postMatch ? "Full Body" : matchWeek ? "Lower C" : "Lower A / B";
  if (kneeRed) {
    push(avoid, loLabel, 0, `Genou : ${kLast.baseline === false ? "pas revenu à la base sous 24 h" : `douleur ${painLast}/10`}. Attendre le retour à la base.${postMatch ? " Lendemain de match : faire seulement le haut du corps." : ""}`);
  } else if (lowerToday) {
    push(avoid, loLabel, 0, "Lower déjà fait aujourd'hui — deuxième dose déconseillée.");
  } else if (lowerYesterday) {
    // Les quatre types écartés : « Lower A / B / C » couvre les trois Lower (`covers`,
    // nextSession.js), « Full Body » à part.
    const why = `${lowerYesterday.type} ${lowerYesterday.open ? "commencé" : "fait"} la veille : le tendon quadricipital a besoin d'environ 48 h entre deux charges lourdes du bas du corps.`;
    push(avoid, "Lower A / B / C", 0, why);
    push(avoid, "Full Body", 0, why);
  } else {
    const loV = postMatch ? "Full Body" : matchWeek ? "Lower C" : variant("Lower A", "Lower B");
    let loScore = 20 + (2 - lower7) * 12 + cap(dLower) - (kneeAmber ? AMBER_PENALTY.genou["Lower A"] : 0);
    let loReason = `Lower ${lower7}/2 cette semaine · dernier ${ago(dLower)}.${postMatch ? " Lendemain de match : Full Body (HSR genou + chaîne postérieure à 2-3 reps en réserve + pecs/dos/épaules)." : ""}`;
    if (kneeUnknown) loReason += ` ${kneeNote} Charge prudente, tempo 6 s.`;
    else if (kneeAmber) loReason += ` Genou sensible (${painLast}/10${flagged7 ? `, ${flagged7} j hors base` : ""}) → charge prudente, tempo 6 s.`;
    loScore = fatigueScore(loScore);
    const loFat = fatigueReason(); if (loFat) loReason += ` ${loFat}`;
    push(sugg, loV, loScore, loReason);
  }

  // ---- BASKET ----
  if (kneeRed) {
    push(avoid, "Basket", 0, "Sauts et changements de direction : à proscrire tant que le genou n'est pas revenu à sa base.");
  } else if (dKnee === 0 || kneeToday) {
    push(avoid, "Basket", 0, "Expo genou déjà faite aujourd'hui — deuxième dose déconseillée.");
  } else if (upperToday) {
    push(avoid, "Basket", 0, "Musculation (Upper) déjà faite aujourd'hui — basket déconseillé le même jour (fatigue générale).");
  } else if (avoidReason(pains, "Basket")) {
    push(avoid, "Basket", 0, avoidReason(pains, "Basket"));
  } else if (basketToday) {
    // Planning fixe (01/09/2026) : entraînement/match déjà prévu aujourd'hui — plus une
    // suggestion parmi d'autres à évaluer, une certitude. Score au-dessus de tout calcul
    // possible pour garantir la première place, texte dédié plutôt que le score habituel.
    // 10/10/2026 : un jour de MATCH (date de `matchDates`) n'est pas un jour d'entraînement.
    const isMatchDay = !!basketSchedule?.matchDates?.includes(t0);
    push(sugg, "Basket", SCHEDULED_SCORE, `${isMatchDay ? "C'est le jour du match" : "C'est le jour de l'entraînement"} — Basket prévu aujourd'hui. Passer par l'échauffement guidé.`);
  } else {
    let bScore = 10 + cap(dBasket) - (kneeAmber ? AMBER_PENALTY.genou["Basket"] : 0) - (dKnee <= 1 ? 6 : 0);
    let bReason = `${basket7}× cette semaine · dernier ${ago(dBasket)}. Passer par l'échauffement guidé.`;
    if (kneeUnknown) bReason += ` ${kneeNote}`;
    else if (kneeAmber) bReason += " Genou sensible : réduire le volume de sauts.";
    if (cutOn) { bScore -= 10; bReason += " Fenêtre de sèche : pas de volume à impact en plus de l'habituel."; }
    bScore = fatigueScore(bScore);
    const bFat = fatigueReason(); if (bFat) bReason += ` ${bFat}`;
    push(sugg, "Basket", bScore, bReason);
  }

  // ---- ESCALADE ---- (pas de jour attitré : autorisée surtout jours Lower ou off, jamais un jour Upper)
  // `climbToday` (14/09/2026) : Escalade n'avait jamais eu de vérification "déjà faite
  // aujourd'hui" (contrairement à Upper/Basket/Course/Foot) — repéré le même jour que le
  // correctif Lower ci-dessus, même symptôme (une séance loguée le matin restait proposée
  // l'après-midi).
  if (elbowRed) {
    push(avoid, "Escalade", 0, `Coude : ${E.redWhy}. C'est la séance qui charge le plus le tendon distal du biceps — attendre le retour à la base.`);
  } else if (climbToday) {
    push(avoid, "Escalade", 0, "Escalade déjà faite aujourd'hui — deuxième dose déconseillée.");
  } else if (pullToday.length) {
    push(avoid, "Escalade", 0, `Tirage / flexion du coude déjà faits aujourd'hui (${pullToday.join(", ")}) — l'escalade ajouterait une grosse dose de flexion du coude.`);
  } else if (avoidReason(pains, "Escalade")) {
    push(avoid, "Escalade", 0, avoidReason(pains, "Escalade"));
  } else {
    // Objectif hebdo 1 séance (05/10/2026, décision de Yoann) : même barème qu'Upper/Lower
    // (20 + 12 par séance manquante + ancienneté) au lieu de l'ancien 10 + ancienneté qui
    // plafonnait à 17 — l'escalade finissait structurellement 4e, jamais proposée.
    let cScore = 20 + (1 - Math.min(climb7, 1)) * 12 + cap(dClimb) - (dClimb <= 1 ? climbPen : 0) + (lowerToday ? 6 : 0);
    let cReason = `Escalade ${climb7}/1 cette semaine · dernière ${ago(dClimb)}. Compte comme volume tirage : à placer un jour Lower ou off.`;
    if (dClimb <= 1 && climbLast) cReason += ` ${climbWhy}`;
    if (geneHot) { cScore -= GENE_PEN.climb; cReason += ` ${geneWhy}`; }
    if (lowerToday) cReason += " Lower déjà fait aujourd'hui : bon jour pour l'escalade (pas de conflit coude).";
    // Pénalité plus lourde que sur Upper : à volume égal, l'escalade est la sollicitation
    // la plus intense du tendon distal du biceps (prises fermées, à-coups, blocages).
    if (elbowAmber) { cScore -= AMBER_PENALTY.tirage["Escalade"]; cReason += ` ${elbowWhy} → volume de tirage à réduire.`; }
    if (cutOn) { cScore -= 8; cReason += " Fenêtre de sèche : pas de volume tirage en plus de l'habituel."; }
    cScore = fatigueScore(cScore);
    const cFat = fatigueReason(); if (cFat) cReason += ` ${cFat}`;
    push(sugg, "Escalade", cScore, cReason);
  }

  // ---- COURSE À PIED ---- (Lot F, catalogue étendu : impact genou, comme Basket, mais pas
  // de conflit "fatigue générale" avec Upper — courir n'entre pas en conflit avec du haut du
  // corps comme le fait un sport de saut/pivot)
  if (active.has("Course à pied")) {
    if (kneeRed) {
      push(avoid, "Course à pied", 0, "Impact répété sur le genou : à proscrire tant qu'il n'est pas revenu à sa base.");
    } else if (dKnee === 0 || kneeToday) {
      push(avoid, "Course à pied", 0, "Expo genou déjà faite aujourd'hui — deuxième dose déconseillée.");
    } else {
      let rScore = 10 + cap(dRun) - (kneeAmber ? AMBER_PENALTY.genou["Course à pied"] : 0) - (dKnee <= 1 ? 6 : 0);
      let rReason = `${run7}× cette semaine · dernière ${ago(dRun)}.`;
      if (kneeUnknown) rReason += ` ${kneeNote}`;
      else if (kneeAmber) rReason += " Genou sensible : réduire l'allure/le volume.";
      if (cutOn) { rScore -= 8; rReason += " Fenêtre de sèche : pas de volume à impact en plus de l'habituel."; }
      rScore = fatigueScore(rScore);
      const rFat = fatigueReason(); if (rFat) rReason += ` ${rFat}`;
      push(sugg, "Course à pied", rScore, rReason);
    }
  }

  // ---- FOOT ---- (Lot F : traité comme Basket — impact genou ET conflit fatigue générale
  // avec Upper le même jour, même sollicitation croisée)
  if (active.has("Foot")) {
    if (kneeRed) {
      push(avoid, "Foot", 0, "Sauts et changements de direction : à proscrire tant que le genou n'est pas revenu à sa base.");
    } else if (dKnee === 0 || kneeToday) {
      push(avoid, "Foot", 0, "Expo genou déjà faite aujourd'hui — deuxième dose déconseillée.");
    } else if (upperToday) {
      push(avoid, "Foot", 0, "Musculation (Upper) déjà faite aujourd'hui — foot déconseillé le même jour (fatigue générale).");
    } else {
      let fScore = 10 + cap(dFoot) - (kneeAmber ? AMBER_PENALTY.genou["Foot"] : 0) - (dKnee <= 1 ? 6 : 0);
      let fReason = `${foot7}× cette semaine · dernier ${ago(dFoot)}.`;
      if (kneeUnknown) fReason += ` ${kneeNote}`;
      else if (kneeAmber) fReason += " Genou sensible : réduire le volume de sauts/changements d'appui.";
      if (cutOn) { fScore -= 10; fReason += " Fenêtre de sèche : pas de volume à impact en plus de l'habituel."; }
      fScore = fatigueScore(fScore);
      const fFat = fatigueReason(); if (fFat) fReason += ` ${fFat}`;
      push(sugg, "Foot", fScore, fReason);
    }
  }

  // ---- VÉLO ---- (Lot F : aucun tag genou au catalogue — mouvement contrôlé, genou-friendly
  // en rééduc, décision déjà actée en Phase 1 — jamais écarté, pas de pénalité de sèche)
  if (active.has("Vélo")) {
    let vScore = fatigueScore(8 + cap(dBike));
    let vReason = `${bike7}× cette semaine · dernier ${ago(dBike)}. Genou-friendly, mouvement contrôlé.`;
    const vFat = fatigueReason(); if (vFat) vReason += ` ${vFat}`;
    push(sugg, "Vélo", vScore, vReason);
  }

  // ---- REPOS ---- (jamais pénalisé par la fatigue, la sèche ou une douleur : c'est
  // l'option qui en profite)
  //
  // Demande explicite de Yoann (07/08/2026, athlète capable de s'entraîner plusieurs fois
  // par jour) : le score ne repose plus sur le NOMBRE de séances sur 7 j glissants (une
  // grosse journée à deux séances mais bien récupérée n'est pas une surcharge). Le
  // déclencheur PRINCIPAL devient 3 signaux de DÉRIVE sur 2-3 jours, indépendants du
  // nombre de jours enchaînés :
  //   1. genou hors base (déjà géré ailleurs via kneeRed/kLast.baseline) ;
  //   2. baisse de perf sur plusieurs exercices travaillés récemment (exerciseTrend,
  //      déjà utilisé par l'écran Progression, jamais branché ici avant) ;
  //   3. tendance de sommeil sur 2-3 nuits (pas juste la dernière, contrairement à
  //      `sleepPoor` — qui reste inchangé pour le nudge des autres types de séance).
  // Les jours consécutifs sans repos ne sont plus qu'un repère de sécurité SOFT (`streak`) :
  // ils font monter le score mais n'y contribuent significativement que si les 3 signaux
  // restent propres — jamais de blocage dur, jamais d'`avoid`.

  const trainedDays = new Set(training.filter(isLoadBearing).map((t) => t.date));
  // Si aucune séance n'a encore été loguée aujourd'hui, on compte à partir d'hier (sinon
  // un streak de 6 jours retomberait artificiellement à 0 tant que la séance du jour
  // n'est pas saisie).
  let streak = 0;
  { let d = trainedDays.has(t0) ? t0 : shiftDateKey(t0, -1);
    while (trainedDays.has(d)) { streak++; d = shiftDateKey(d, -1); } }

  // Signal 2 — baisse de perf : exercices travaillés dans les 3 derniers jours (aujourd'hui
  // compris) dont la tendance (dernière séance vs précédente, même définition que l'écran
  // Progression) est à la baisse. Un seul exercice en baisse arrive tout le temps (fatigue
  // locale, mauvaise nuit isolée) ; ≥ 2 est le signal d'une dérive plus large.
  const recentExoNames = new Set();
  within(training, 2).filter(isLoadBearing).forEach((s) => (s.exercices || []).forEach((e) => recentExoNames.add(e.nom)));
  const decliningExos = [...recentExoNames].filter((nom) => exerciseTrend(exerciseSessions(training, nom)).key === "down");
  const perfDrift = decliningExos.length >= 2;

  // Signal 3 — tendance de sommeil : au moins 2 mauvaises nuits sur les 3 derniers jours
  // (contre une seule nuit pour `sleepPoor`, même règle `isPoorNight` depuis le 07/12/2026 :
  // moins de 6 h de sommeil réel ou qualité 2/4 ou moins).
  const recentNights = within(sleep || [], 2);
  const poorNights = recentNights.filter(isPoorNight).length;
  const sleepDrift = poorNights >= 2;

  const driftSignals = [kneeRed, perfDrift, sleepDrift].filter(Boolean).length;

  let restScore = kneeRed ? 45 : 5;
  let restReason = kneeRed ? "Décharge : mobilité douce + routine de rééduc autonome."
    : `${streak} j consécutifs d'entraînement.`;
  if (!kneeRed && perfDrift) {
    restScore += 16;
    restReason += ` Baisse de perf sur ${decliningExos.length} exercices récents (${decliningExos.slice(0, 2).join(", ")}) → signal de fatigue à surveiller.`;
  }
  if (!kneeRed && sleepDrift) {
    restScore += 14;
    restReason += ` ${poorNights} mauvaises nuits sur les 3 derniers jours.`;
  }
  // Repère soft : ne pèse vraiment que si les 3 signaux ci-dessus restent propres — un
  // streak à signaux propres n'empêche jamais une suggestion d'entraînement, il fait
  // juste remonter un peu le repos dans le classement.
  // Seuil relevé de 5 à 10 jours (14/08/2026, retour de Yoann) : 5 jours d'affilée sans
  // coupure est courant pour un athlète qui s'entraîne quasi quotidiennement — ce n'est
  // pas en soi un signal, seuls les 3 vrais signaux de dérive (genou/perf/sommeil) le sont.
  if (!kneeRed && streak >= 10) { restScore += driftSignals === 0 ? 10 : 4; restReason += ` ${streak} j sans coupure.`; }
  // Coude hors base : Upper ET Escalade sont écartés, il ne reste que le bas du corps —
  // le repos remonte, sans jamais atteindre le score d'un genou hors base (qui, lui,
  // écarte aussi Lower et Basket, donc ne laisse quasiment rien d'autre).
  if (elbowRed) { restScore += 12; restReason += ` Coude hors base (${E.redWhy}) : tout le haut du corps est écarté aujourd'hui.`; }
  if (!kneeRed && loadHigh) { restScore += 8; restReason += ` ${load3} séances sur les 3 derniers jours → fatigue à surveiller.`; }
  if (!kneeRed && energyLow) { restScore += 8; restReason += ` Score d'énergie bas (${energy.total}/100).`; }
  if (!kneeRed && cutOn) { restScore += 4; restReason += " Fenêtre de sèche : le repos ne compte pas comme volume manqué."; }
  // « Mobilité » (07/10/2026, ex-« Récupération active », ex-« Repos / mobilité ») : c'est un vrai
  // gabarit, donc démarrable depuis le Dashboard — pour Yoann récupération active = séance Mobilité.
  push(sugg, "Mobilité", restScore, restReason);

  // Bonus planning idéal — appliqué en dernier, après tous les signaux de sécurité et de
  // fatigue ci-dessus : un score déjà à 0 (bloqué ailleurs via `avoid`) ne repasse jamais
  // par `sugg`, donc jamais bonifié malgré lui.
  applyPlanBonus(sugg, weeklyPlan, sleepPoor || loadHigh || energyLow);

  return {
    suggestions: sugg.sort((a, b) => b.score - a.score).slice(0, limit),
    avoid,
  };
}
