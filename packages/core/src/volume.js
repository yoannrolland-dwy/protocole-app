// Volume hebdomadaire par groupe musculaire (chantier T2, 04/10/2026). Pur, testable en Node.
//
// Zéro donnée nouvelle : on compte les séries COCHÉES (`fait`) des 7 derniers jours dans
// `trainingLog`, sommées par le tag `groupe` de l'exercice (lu par nom dans les gabarits +
// bibliothèque via `metaFor`, comme `heavyPullDoneOn`). Un exercice substitué (`origine`)
// compte pour le groupe de l'exercice RÉELLEMENT fait (son `nom`), repli sur l'origine si
// le nom est inconnu. Exclus du décompte : le mode « temps » (gainage, isométries, cardio —
// une tenue de 45 s n'est pas une série d'hypertrophie ; c'est aussi ce qui retire
// naturellement tout le contenu Basket/Mobilité, intégralement en mode temps) et les
// groupes non musculaires `cardio`/`mobilite`.
//
// Zone cible (10-20 jusqu'au 10/12/2026, 12-16 depuis) séries/semaine pour les groupes PRIORITAIRES de Yoann (pecs, épaules —
// décision du 04/10/2026, fourchette classique de volume hebdo pour l'hypertrophie) ;
// affichage neutre (compte seul) pour les autres. Le Coach IA reçoit le même tableau.
//
// Travail indirect (30/10/2026, choix de Yoann) : une série de développé (poussée du haut du
// corps : pecs ou épaules) compte aussi pour ½ série de triceps, une série de tirage ou de
// rowing (dos) pour ½ série de biceps. Avant, rien n'était compté en indirect : les triceps
// n'apparaissaient pas une semaine sans extensions. Le face pull (arrière d'épaule) n'en fait pas
// partie. Le total affiché est direct + ½ indirect ; le détail reste disponible (`direct`,
// `indirect`).
import { today, shiftDateKey } from "./dateUtils.js";
import { metaFor } from "./session/exoMeta.js";
import { isTimeMode } from "./training.js";

export const PRIORITY_GROUPS = ["pecs", "epaules"];
// 10/12/2026 (cadrage docs/suivi-jeffrey/2026-12-10-semaine-et-reperes-muscles.md, choix de Yoann
// appuyé sur Pelland et al. 2025, Schoenfeld 2017, Baz-Valle 2022) : 12-16 au lieu de 10-20.
export const VOLUME_TARGET = { min: 12, max: 16 };
export const EXCLUDED_GROUPS = new Set(["cardio", "mobilite"]);
export const INDIRECT_FACTOR = 0.5;
export const GROUP_LABELS = {
  pecs: "Pectoraux", epaules: "Épaules", dos: "Dos", biceps: "Biceps", triceps: "Triceps",
  "avant-bras": "Avant-bras", quadriceps: "Quadriceps", ischios: "Ischios",
  "ischios-fessiers": "Ischios / fessiers", fessiers: "Fessiers", mollets: "Mollets", core: "Core", coiffe: "Coiffe des rotateurs",
};
// Ordre d'affichage : prioritaires d'abord, puis haut du corps, puis bas, puis core.
export const GROUP_ORDER = ["pecs", "epaules", "dos", "biceps", "triceps", "avant-bras", "quadriceps", "ischios", "ischios-fessiers", "fessiers", "mollets", "core", "coiffe"];

/** Groupe musculaire d'une entrée d'exercice du journal, ou `null` si inconnu/exclu. */
export function groupOf(entry) {
  const meta = metaFor(entry.nom) ?? metaFor(entry.origine);
  const mode = entry.mode ?? meta?.mode;
  if (isTimeMode(mode)) return null;
  const g = meta?.groupe;
  if (!g || EXCLUDED_GROUPS.has(g)) return null;
  return g;
}

/** Position d'un compte par rapport à la zone cible : "sous" | "dans" | "au-dessus". */
export const zoneStatus = (series, target = VOLUME_TARGET) =>
  series < target.min ? "sous" : series > target.max ? "au-dessus" : "dans";

/** Groupe travaillé en indirect par un exercice : développé → triceps, tirage du dos → biceps. */
export function indirectGroupOf(entry) {
  const meta = metaFor(entry.nom) ?? metaFor(entry.origine);
  if (!meta || isTimeMode(entry.mode ?? meta.mode)) return null;
  if (meta.mouvement === "poussee" && (meta.groupe === "pecs" || meta.groupe === "epaules")) return "triceps";
  if (meta.mouvement === "tirage" && meta.groupe === "dos") return "biceps";
  return null;
}

/**
 * Séries cochées par groupe sur les `days` derniers jours (jour `asOf` inclus).
 * @returns {{ from, to, groups: [{ groupe, label, series, direct, indirect, exercices: string[], priority, status }] }}
 *   — `series` = direct + ½ indirect ; `status` renseigné pour les groupes prioritaires
 *   seulement ; un groupe prioritaire à 0 série apparaît quand même (c'est l'information utile),
 *   un autre groupe à 0 est omis.
 */
export function weeklyVolumeByGroup(training, { asOf = today(), days = 7 } = {}) {
  const from = shiftDateKey(asOf, -(days - 1)), to = asOf;
  const acc = new Map();
  const slot = (g) => {
    if (!acc.has(g)) acc.set(g, { direct: 0, indirect: 0, exercices: new Set() });
    return acc.get(g);
  };
  (training || []).forEach((t) => {
    if (!t.date || t.date < from || t.date > to) return;
    (t.exercices || []).forEach((e) => {
      const n = (e.series || []).filter((s) => s.fait).length;
      if (!n) return;
      const g = groupOf(e);
      if (g) { const cur = slot(g); cur.direct += n; cur.exercices.add(e.nom); }
      const ig = indirectGroupOf(e);
      if (ig) slot(ig).indirect += n;
    });
  });
  PRIORITY_GROUPS.forEach((g) => slot(g));
  const groups = [...acc.entries()]
    .map(([groupe, v]) => {
      const priority = PRIORITY_GROUPS.includes(groupe);
      const series = v.direct + v.indirect * INDIRECT_FACTOR;
      return {
        groupe, label: GROUP_LABELS[groupe] ?? groupe, series, direct: v.direct, indirect: v.indirect,
        exercices: [...v.exercices], priority, status: priority ? zoneStatus(series) : null,
      };
    })
    .sort((a, b) => (GROUP_ORDER.indexOf(a.groupe) + 1 || 99) - (GROUP_ORDER.indexOf(b.groupe) + 1 || 99));
  return { from, to, groups };
}

/** Forme compacte pour le Coach IA : `{ pecs: 12, epaules: 9, triceps: 4.5, ... }` (groupes
 *  présents seulement ; biceps et triceps comptent le travail indirect à ½). */
export function volumeForCoach(training, opts) {
  const { groups } = weeklyVolumeByGroup(training, opts);
  const out = {};
  groups.forEach((g) => { if (g.series || g.priority) out[g.groupe] = g.series; });
  return out;
}

// ---------------------------------------------------------------------------------------------
// Repères pour chaque muscle (10/12/2026, cadrage docs/suivi-jeffrey/2026-12-10-semaine-et-reperes-
// muscles.md, validé par Yoann). Revient sur le « compte neutre » des groupes non prioritaires de T2 :
// Yoann veut une musculature équilibrée. Zones : priorités 12-16, autres 8-12, quadriceps 8 et plus
// (le volume vient du protocole HSR du tendon), coiffe / core / avant-bras sans zone (compte seul).
// Ischios, ischios-fessiers et fessiers sont additionnés sous `ischios-fessiers` : seul le décompte
// est regroupé, les tags des exercices ne changent pas, et `weeklyVolumeByGroup` /
// `volumeForCoach` gardent leurs groupes d'origine.
export const VOLUME_ZONES = {
  pecs: VOLUME_TARGET, epaules: VOLUME_TARGET,
  dos: { min: 8, max: 12 }, biceps: { min: 8, max: 12 }, triceps: { min: 8, max: 12 },
  "ischios-fessiers": { min: 8, max: 12 }, mollets: { min: 8, max: 12 },
  quadriceps: { min: 8 },
};
/** Groupe d'exercice → muscle affiché (regroupement ischios / fessiers). */
export const MUSCLE_OF = { ischios: "ischios-fessiers", fessiers: "ischios-fessiers" };
export const MUSCLE_ORDER = GROUP_ORDER.filter((g) => !MUSCLE_OF[g]);
export const MUSCLE_STATE_LABELS = { pas_assez: "pas assez", top: "top", beaucoup: "beaucoup" };

/** État d'un compte face à sa zone : "pas_assez" | "top" | "beaucoup", ou null sans zone. */
export function muscleState(series, zone) {
  if (!zone) return null;
  if (series < zone.min) return "pas_assez";
  return zone.max != null && series > zone.max ? "beaucoup" : "top";
}

/**
 * Séries cochées par MUSCLE sur les `days` derniers jours (même calcul que `weeklyVolumeByGroup`,
 * ischios / fessiers regroupés) avec la zone et l'état de chaque muscle.
 * @returns {{ du, au, muscles: [{ muscle, libelle, series, direct, indirect, zone, etat, prioritaire, exercices }], escalade_seances }}
 *   — un muscle qui a une zone apparaît même à 0 (c'est l'information utile) ; un muscle sans
 *   zone (coiffe, core, avant-bras) seulement s'il a des séries. L'escalade n'a pas de séries
 *   notées : comptée à part (`escalade_seances`), jamais en séries de dos.
 */
export function muscleVolume(training, { asOf = today(), days = 7 } = {}) {
  const { from, to, groups } = weeklyVolumeByGroup(training, { asOf, days });
  const acc = new Map();
  groups.forEach((g) => {
    const m = MUSCLE_OF[g.groupe] ?? g.groupe;
    const cur = acc.get(m) ?? { direct: 0, indirect: 0, exercices: [] };
    acc.set(m, { direct: cur.direct + g.direct, indirect: cur.indirect + g.indirect, exercices: [...cur.exercices, ...g.exercices] });
  });
  Object.keys(VOLUME_ZONES).forEach((m) => { if (!acc.has(m)) acc.set(m, { direct: 0, indirect: 0, exercices: [] }); });
  const muscles = [...acc.entries()]
    .map(([muscle, v]) => {
      const series = v.direct + v.indirect * INDIRECT_FACTOR;
      const zone = VOLUME_ZONES[muscle] ?? null;
      return {
        muscle, libelle: GROUP_LABELS[muscle] ?? muscle, series, direct: v.direct, indirect: v.indirect,
        zone, etat: muscleState(series, zone), prioritaire: PRIORITY_GROUPS.includes(muscle), exercices: [...new Set(v.exercices)],
      };
    })
    .filter((m) => m.zone || m.series > 0)
    .sort((a, b) => (MUSCLE_ORDER.indexOf(a.muscle) + 1 || 99) - (MUSCLE_ORDER.indexOf(b.muscle) + 1 || 99));
  const escalade_seances = (training || []).filter((t) => t.date >= from && t.date <= to && t.type === "Escalade").length;
  return { du: from, au: to, muscles, escalade_seances };
}

/** Muscles travaillés en direct (au moins une série cochée) le jour `date`, regroupés. */
export function musclesWorkedOn(training, date) {
  const out = new Set();
  (training || []).filter((t) => t.date === date).forEach((t) => (t.exercices || []).forEach((e) => {
    if (!(e.series || []).some((s) => s.fait)) return;
    const g = groupOf(e);
    if (g) out.add(MUSCLE_OF[g] ?? g);
  }));
  return out;
}

/** Forme envoyée à JEFFREY par le pont (`volume_7j`), sans la liste des exercices. Les muscles
 *  prioritaires portent `travaille_hier` : le garde-fou « pas deux jours de suite » (règle CHOIX
 *  du pont, 10/12/2026) se lit sur ce fait, pas sur les noms de séance. */
export function volumeForBridge(training, opts = {}) {
  const v = muscleVolume(training, opts);
  const hier = musclesWorkedOn(training, shiftDateKey(v.au, -1));
  return {
    du: v.du, au: v.au,
    calcul: "séries cochées sur 7 jours glissants ; indirect à ½ (développés pour les triceps, tirages pour les biceps) ; exercices en secondes non comptés ; escalade non comptée",
    muscles: v.muscles.map(({ muscle, libelle, series, zone, etat, prioritaire }) => ({
      muscle, libelle, series, zone, etat, prioritaire, ...(prioritaire ? { travaille_hier: hier.has(muscle) } : {}),
    })),
    escalade_seances: v.escalade_seances,
  };
}

/** Texte des zones pour la consigne du Coach IA. */
export function zonesText() {
  const z = (m) => { const v = VOLUME_ZONES[m]; return v.max != null ? `${v.min}-${v.max}` : `${v.min} et plus`; };
  return `zone cible ${z("pecs")} séries/semaine pour ${PRIORITY_GROUPS.join("/")} (prioritaires), ${z("dos")} pour dos, biceps, triceps, mollets et ischios/fessiers (ischios + ischios-fessiers + fessiers additionnés), ${z("quadriceps")} pour les quadriceps (volume fixé par le protocole HSR) ; coiffe, core et avant-bras à titre indicatif`;
}
