// Fusion des lectures Health Connect dans les journaux (extrait de runHealthSync, App.jsx, le
// 29/10/2026, logique inchangée) : la synchro de l'app ET le brief du matin préparé app fermée
// (J4.1) appliquent ainsi exactement la même règle. Health Connect écrase la valeur du jour
// concerné ; un jour sans donnée garde la saisie locale.
import { upsert, round } from "./dateUtils.js";
import { computeSleepScore, qualityFromScore } from "./energy.js";

const each = (byDate, log, fn) => {
  let next = log || [];
  Object.entries(byDate || {}).forEach(([date, v]) => { next = fn(next, date, v); });
  return next;
};

export const mergeSteps = (log, byDate) =>
  each(byDate, log, (next, date, count) => upsert(next, { date, count, source: "healthconnect" }));

/**
 * Pont JEFFREY (28/11/2026) : pas du jour relus dans Health Connect par le service du pont juste
 * avant la réponse (`fresh` = { date, count }), appliqués EN MÉMOIRE seulement — `stepsLog` n'est
 * jamais écrit pendant une lecture du pont. Ignorés si la date n'est pas aujourd'hui (minuit passé
 * pendant la relecture), si le compte n'est pas un entier positif ou nul, ou s'il est plus bas que
 * le compte déjà rangé pour aujourd'hui (Health Connect rend 0 quand il ne trouve rien : jamais un
 * chiffre plus bas ne remplace un chiffre plus haut). Rend le journal d'origine si rien ne change.
 */
export function withFreshSteps(log, fresh, today) {
  const count = fresh?.count;
  if (!fresh || fresh.date !== today || !Number.isInteger(count) || count < 0) return log || [];
  const stored = (log || []).find((e) => e.date === today)?.count;
  if (Number.isFinite(stored) && stored >= count) return log || [];
  return upsert(log || [], { date: today, count, source: "healthconnect" });
}

// `quality` n'est présent que les nuits avec le détail par phase : absent, une note saisie à la
// main pour ce jour-là n'est pas touchée. Depuis le 09/12/2026, ces étoiles sont tirées du score
// de sommeil (`qualityFromScore`, energy.js) dès que le détail par phase est là ; une note venue
// d'ailleurs (ancien APK) n'est reprise que sans ce détail.
// Détail de la nuit (07/12/2026, scores façon Samsung Health) : minutes de sommeil profond,
// paradoxal, léger et d'éveil, heures de coucher et de lever ("HH:MM"), gardés seulement quand
// Health Connect les fournit.
const SLEEP_DETAIL = ["deep", "rem", "light", "awake", "bed", "wake"];
const nightQuality = (d) => (d.rem != null
  ? qualityFromScore(computeSleepScore({ hours: d.hours, deep: d.deep, rem: d.rem, awake: d.awake }))
  : d.quality);
export const mergeSleep = (log, byDate) =>
  each(byDate, log, (next, date, d) => upsert(next, {
    date, hours: round(d.hours, 2), ...(nightQuality(d) != null ? { quality: nightQuality(d) } : {}),
    ...Object.fromEntries(SLEEP_DETAIL.filter((k) => d[k] != null).map((k) => [k, d[k]])),
    source: "healthconnect",
  }));

// `time` (heure de pesée, 08/10/2026) seulement quand Health Connect la fournit. Rattrapage de
// l'heure seule (90 j) sur les pesées déjà présentes hors fenêtre de synchro.
export function mergeWeight(log, byDate, timeByDate) {
  let next = each(byDate, log, (n, date, kg) => {
    const time = timeByDate?.[date];
    return upsert(n, { date, kg, source: "healthconnect", ...(time ? { time } : {}) });
  });
  Object.entries(timeByDate || {}).forEach(([date, time]) => {
    if (byDate?.[date] != null) return;
    const cur = next.find((w) => w.date === date);
    if (cur && !cur.time) next = upsert(next, { ...cur, time });
  });
  return next;
}

export const mergeRhr = (log, byDate) => each(byDate, log, (next, date, bpm) => upsert(next, { date, bpm }));
export const mergeNaps = (log, byDate) => each(byDate, log, (next, date, minutes) => upsert(next, { date, minutes }));
