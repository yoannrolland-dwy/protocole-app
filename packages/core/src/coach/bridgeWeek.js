// Pont PROTOCOLE → JEFFREY : la semaine d'entraînement (10/12/2026). Cadrage validé par Yoann :
// docs/suivi-jeffrey/2026-12-10-semaine-et-reperes-muscles.md. Lecture seule, additive.
// Jeffrey ne voyait que la séance d'aujourd'hui et de demain : il reçoit ici le planning de la
// semaine, les séances des 7 derniers jours avec leurs exercices (et ceux sautés), et les séries
// par muscle face aux zones (volume.js). Même principe que bridge.js : PROTOCOLE calcule les
// faits, Jeffrey les juge et parle.

import { TEMPLATES } from "../session/templates.js";
import { metaFor } from "../session/exoMeta.js";
import { groupOf, MUSCLE_OF } from "../volume.js";
import { isTimeMode } from "../training.js";
import { isBasketPlanned } from "../nextSession.js";
import { shiftDateKey } from "../dateUtils.js";
import { dayStatus } from "./bridgeHistory.js";

/** Plafond de `faits` du sujet `semaine` : JEFFREY ne garde pas une lecture au-delà de 12 000. */
export const WEEK_MAX_CHARS = 11000;
export const WEEK_DAYS = 7;

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const dowOf = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d).getDay(); };
const weekdayOf = (k) => JOURS[dowOf(k)];
/** Lundi de la semaine (lundi à dimanche) qui contient `k`. */
export const mondayOf = (k) => shiftDateKey(k, -((dowOf(k) + 6) % 7));
const num = (x) => String(x).replace(".", ",");
const NO_GROUPS = new Set(["mobilite", "cardio"]);

/** Séance avec un carnet de musculation détaillé (Upper, Lower, Full Body…), hors Mobilité et
 *  hors gabarits « avec durée et effort » (Basket). */
const detailedType = (type) => !!TEMPLATES[type]?.exos?.length && type !== "Mobilité" && !TEMPLATES[type].withMeta;

const doneCount = (e) => (e.series || []).filter((s) => s.fait).length;
const muscleOfEntry = (e) => { const g = groupOf(e); return g ? (MUSCLE_OF[g] ?? g) : null; };

/** Meilleure série cochée : « 26 kg × 9 », « 9 reps », « 45 s », « par jambe » si unilatéral. */
export function bestSet(e) {
  const done = (e.series || []).filter((s) => s.fait);
  if (!done.length) return null;
  const time = isTimeMode(e.mode);
  const best = done.reduce((a, s) => {
    const p = Number(s.poids) || 0, v = Number(s.val) || 0, ap = Number(a.poids) || 0, av = Number(a.val) || 0;
    return p > ap || (p === ap && v > av) ? s : a;
  });
  const p = Number(best.poids) || 0, v = Number(best.val) || 0;
  const txt = time ? `${v} s` : p > 0 ? `${num(p)} kg × ${v}` : `${v} reps`;
  return e.perLeg ? `${txt} par jambe` : txt;
}

/**
 * Exercices du gabarit ACTUEL de la séance, en répétitions et d'un vrai muscle, sans aucune série
 * cochée (absents ou laissés non cochés). Pas sautés : un exercice en secondes du gabarit (ex.
 * « Iso leg extension @60° (si genou raide) »), et un exercice du gabarit quand la séance contient
 * un exercice hors gabarit du même muscle avec des séries cochées (gabarit changé dans la fenêtre,
 * comme les dips du 06/12/2026, ou remplacement fait à la main).
 */
export function skippedExercises(t) {
  const tpl = TEMPLATES[t.type];
  if (!detailedType(t.type)) return [];
  const names = new Set(tpl.exos.map((x) => x.n));
  const removed = new Set(t.adapte?.retires || []); // retiré pour une douleur : pas sauté (23/12/2026)
  const exos = t.exercices || [];
  const extraMuscles = new Set(exos.filter((e) => !names.has(e.nom) && !names.has(e.origine) && doneCount(e) > 0).map(muscleOfEntry).filter(Boolean));
  return tpl.exos
    .filter((x) => !removed.has(x.n) && !isTimeMode(x.mode) && x.groupe && !NO_GROUPS.has(x.groupe))
    .filter((x) => !exos.some((e) => (e.nom === x.n || e.origine === x.n) && doneCount(e) > 0))
    .filter((x) => !extraMuscles.has(MUSCLE_OF[x.groupe] ?? x.groupe))
    .map((x) => x.n);
}

/** Une séance de la fenêtre, en forme compacte. */
export function sessionLine(t) {
  const out = { date: t.date, jour: weekdayOf(t.date), type: t.type, ...(t.start ? { debut: t.start } : {}),
    ...(t.adapte ? { adaptee_douleur: { zones: t.adapte.zones, retires: t.adapte.retires } } : {}) };
  if (t.type === "Mobilité" && TEMPLATES.Mobilité) {
    // Exercices du gabarit faits / gabarit ; un exercice ajouté (ex. un tirage, qui compte pour
    // l'escalade du jour) est nommé à part, jamais compté dans le « faits ».
    const names = new Set(TEMPLATES.Mobilité.exos.map((x) => x.n));
    const done = (t.exercices || []).filter((e) => doneCount(e) > 0);
    // Mobilité refaite un matin de douleur, ou séance d'avant le 24/12/2026 (gabarit plus long) : les
    // soins et les exercices de mobilité sortis du gabarit sont « faits », pas « ajoutés ».
    const own = (e) => names.has(e.nom) || names.has(e.origine) || !!e.soin || metaFor(e.nom)?.groupe === "mobilite";
    const added = done.filter((e) => !own(e));
    out.exercices_faits = `${done.length - added.length}/${t.adapte?.refaite ?? Math.max(names.size, (t.exercices || []).filter(own).length)}`;
    if (added.length) out.ajoutes = added.map((e) => ({ nom: e.nom, muscle: muscleOfEntry(e), series: `${doneCount(e)}/${(e.series || []).length}`, meilleure: bestSet(e) }));
    return out;
  }
  if (detailedType(t.type)) {
    const names = new Set(TEMPLATES[t.type].exos.map((x) => x.n));
    out.exercices = (t.exercices || []).map((e) => ({
      nom: e.nom, muscle: muscleOfEntry(e), series: `${doneCount(e)}/${(e.series || []).length}`, meilleure: bestSet(e),
      ...(e.origine ? { remplace: e.origine } : {}),
      ...(e.adapte ? { adapte: true } : {}),
      ...(e.soin ? { soin: e.soin } : !e.origine && !names.has(e.nom) ? { ajoute: true } : {}),
    }));
    out.sautes = skippedExercises(t);
    return out;
  }
  if (t.duration) out.duree_min = t.duration;
  if (t.rpe) out.rpe = t.rpe;
  if (t.gene) out.gene = t.gene;
  return out;
}

/** Séances des 7 derniers jours (aujourd'hui compris), de la plus récente à la plus ancienne. */
export function weekSessions(training, today) {
  const from = shiftDateKey(today, -(WEEK_DAYS - 1));
  return (training || [])
    .filter((t) => t.date && t.date >= from && t.date <= today)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.start || "").localeCompare(a.start || "")))
    .map(sessionLine);
}

/** Séances de la fenêtre qui ont des exercices sautés → [{ date, type, sautes }] (sport_du_jour). */
export function skippedLast7(training, today) {
  return weekSessions(training, today).filter((s) => s.sautes?.length).map(({ date, type, sautes }) => ({ date, type, sautes }));
}

/**
 * Calendrier : du lundi de la semaine en cours jusqu'à aujourd'hui + 6 jours (7 à 13 jours ; le
 * week-end, Jeffrey voit aussi la semaine suivante). `planFor(date)` → { texte, … } (app).
 */
export function weekCalendar(data, today, planFor) {
  const start = mondayOf(today), end = shiftDateKey(today, WEEK_DAYS - 1);
  const out = [];
  for (let k = start; k <= end; k = shiftDateKey(k, 1)) {
    const statut = dayStatus(k, today);
    const match = !!data.basketSchedule?.matchDates?.includes(k);
    const row = {
      date: k, jour: weekdayOf(k), statut,
      planning_ideal: planFor ? (planFor(k)?.texte ?? null) : null,
      basket: match ? "match" : isBasketPlanned(data.basketSchedule, k) ? "entrainement" : null,
    };
    if (statut !== "futur") row.seances_faites = (data.training || []).filter((t) => t.date === k).map((t) => t.type);
    out.push(row);
  }
  return out;
}

/** Verdict court du recommandeur (types proposés, à éviter avec leur raison) ; le détail complet
 *  reste dans `sport_du_jour`. */
export function shortReco(nextSession) {
  const types = (l) => (l || []).map((s) => s.type);
  const avoid = (l) => (l || []).map((s) => ({ type: s.type, raison: s.reason }));
  const t = nextSession?.today, m = nextSession?.tomorrow;
  return {
    aujourdhui: t ? { statut: t.status === "closed" ? "terminée" : "ouverte", propositions: types(t.suggestions), a_eviter: avoid(t.avoid) } : null,
    demain: m ? { date: m.date, propositions: types(m.suggestions), a_eviter: avoid(m.avoid) } : null,
  };
}

/** Basket noté ou match au calendrier le dimanche d'avant la semaine en cours (le calendrier des
 *  matchs efface les dates passées dès le surlendemain : la séance Basket notée sert de trace). */
export function basketPreviousSunday(data, today) {
  const sunday = shiftDateKey(mondayOf(today), -1);
  return !!data.basketSchedule?.matchDates?.includes(sunday) || (data.training || []).some((t) => t.date === sunday && t.type === "Basket");
}

/** Retire le détail d'exercices des séances les plus anciennes jusqu'à tenir sous `max` caractères. */
export function capWeek(faits, max = WEEK_MAX_CHARS) {
  const size = () => JSON.stringify(faits).length;
  const list = faits.seances_7j || [];
  for (let i = list.length - 1; i >= 0 && size() > max; i -= 1) {
    if (list[i].exercices) { delete list[i].exercices; list[i].detail_retire = true; }
  }
  return faits;
}
