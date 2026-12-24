// Douleurs du matin et adaptation des séances (23/12/2026, cadre validé par Yoann :
// docs/douleurs/2026-12-23-cadre.md ; sources : docs/douleurs/2026-12-23-recherche.md).
//
// Principe : on adapte quelques exercices, on n'annule pas la séance. Le genou n'est PAS ici : il
// garde ses règles (pain.js, recommender.js) et son journal `kneeLog`. Ces trois zones ne passent
// volontairement pas par `DEFAULT_ZONES` : là, une zone écarte des séances entières.
//
// Journal `painLog` : une ligne par bilan du matin, `{ date, zones: { dos: 2 }, notes: { dos: 5 } }` ;
// `zones: {}` = bilan rempli, rien ne fait mal.
// - `notes` (24/12/2026) : la note de 0 à 10. `zones` : son palier (1 = 1 à 3, 2 = 4 à 6, 3 = 7 à 10).
// - Matins d'avant le 24/12/2026 : `zones` seul, 1 un peu, 2 moyen, 3 fort. Ils gardent leur mot : aucun
//   chiffre n'est inventé, et un ancien 2 n'est jamais lu comme 2/10.
// - `partiel: true` (24/12/2026, notes dites à JEFFREY) : bilan incomplet. Une zone dite 0 y est écrite à 0,
//   une zone absente veut dire « pas notée », jamais 0. Une fois les trois zones notées, la ligne redevient
//   un bilan complet. Une ligne se remplace en entier (`replaceDay`), jamais par `upsert`, qui garderait `partiel`.
//
// Module pur (ni React ni stockage). L'application à une séance est dans session/adaptation.js, les
// exercices de soin dans session/soins.js.

import { daysBetween, shiftDateKey } from "./dateUtils.js";
import { bestSet } from "./training.js";
import { metaFor } from "./session/exoMeta.js";

export const ADAPT_ZONES = [
  { key: "dos", label: "Bas du dos", court: "Dos" },
  { key: "achille", label: "Tendon d'Achille", court: "Achille" },
  { key: "coude", label: "Coude", court: "Coude" },
];
const ZONE = Object.fromEntries(ADAPT_ZONES.map((z) => [z.key, z]));
export const zoneLabel = (key) => ZONE[key]?.label ?? key;
export const zoneShort = (key) => ZONE[key]?.court ?? key;

/** Paliers de la note, choix de Yoann du 24/12/2026. */
export const PAIN_LEVELS = [
  { v: 1, de: 1, a: 3, aide: "je le sens, ça ne me gêne pas" },
  { v: 2, de: 4, a: 6, aide: "ça me gêne, c'est supportable" },
  { v: 3, de: 7, a: 10, aide: "ça fait très mal" },
];
const cleanNote = (v) => (Number.isInteger(v) && v >= 0 && v <= 10 ? v : null);
/** Palier d'une note : 0, 1 (1 à 3), 2 (4 à 6) ou 3 (7 à 10). */
export const levelOf = (note) => PAIN_LEVELS.find((l) => note >= l.de && note <= l.a)?.v ?? 0;
const LEVEL_WORD = { 1: "un peu", 2: "moyen", 3: "fort" };
export const levelWord = (v) => LEVEL_WORD[v] ?? "";

const cleanLevel = (v) => ([1, 2, 3].includes(Number(v)) ? Number(v) : 0);
export const entryOf = (log, date) => (log || []).find((e) => e?.date === date) || null;
/** Une zone d'un bilan : { niveau: 0-3, note: 0-10 ou null }. `note` null : matin d'avant les chiffres, ou
 *  zone pas notée (pas de bilan, ou bilan incomplet : voir `isNoted`). */
export function zoneOf(entry, key) {
  const note = cleanNote(entry?.notes?.[key]);
  if (note != null) return { niveau: levelOf(note), note };
  const niveau = cleanLevel(entry?.zones?.[key]);
  return { niveau, note: entry && !entry.partiel && !niveau ? 0 : null };
}
/** La zone a-t-elle été notée dans ce bilan, même à 0 ? */
export const isNoted = (entry, key) => { const { niveau, note } = zoneOf(entry, key); return note != null || niveau > 0; };
/** Le journal avec la ligne `row` à la place de celle de son jour. */
export const replaceDay = (log, row) => [...(log || []).filter((e) => e.date !== row.date), row].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
/** Ligne de `painLog` pour des notes de 0 à 10 : `{ dos: 5, coude: 0 }`. Une zone à 0 n'est pas gardée.
 *  `avant` : la ligne corrigée, s'il y en a une. Bilan complet : à écrire avec `replaceDay`. */
export function painEntry(date, notes, avant = null) {
  const on = Object.entries(notes).filter(([, n]) => cleanNote(n));
  // Matin d'avant les chiffres qu'on corrige : une zone pas renotée garde son mot, sans chiffre.
  const kept = Object.entries(avant?.zones || {}).filter(([k, v]) => !(k in notes) && cleanLevel(v));
  return { date, zones: Object.fromEntries([...kept, ...on.map(([k, n]) => [k, levelOf(n)])]), notes: Object.fromEntries(on) };
}
/** Ligne du jour avec seulement ces zones : { zone: { niveau, note } }. Les trois notées : bilan complet. */
function rowOf(date, read) {
  const list = Object.entries(read);
  const partiel = list.length < ADAPT_ZONES.length;
  return {
    date,
    zones: Object.fromEntries(list.filter(([, z]) => z.niveau).map(([k, z]) => [k, z.niveau])),
    notes: Object.fromEntries(list.filter(([, z]) => z.note > 0 || (partiel && z.note === 0)).map(([k, z]) => [k, z.note])),
    ...(partiel ? { partiel: true } : {}),
  };
}
const readRow = (entry) => Object.fromEntries(ADAPT_ZONES.filter((z) => isNoted(entry, z.key)).map((z) => [z.key, zoneOf(entry, z.key)]));
/** Le journal avec ces notes en plus ce jour-là : `{ dos: 4, coude: 0 }`. Les zones déjà notées restent, une
 *  zone jamais dite reste « pas notée ». */
export function withPains(log, date, notes) {
  const said = Object.entries(notes || {}).filter(([k, n]) => ZONE[k] && cleanNote(n) != null).map(([k, n]) => [k, { niveau: levelOf(n), note: n }]);
  return said.length ? replaceDay(log, rowOf(date, { ...readRow(entryOf(log, date)), ...Object.fromEntries(said) })) : log || [];
}
/** Le journal sans la note de cette zone ce jour-là : elle redevient « pas notée », les autres restent. */
export function withoutPain(log, date, zone) {
  const { [zone]: _gone, ...rest } = readRow(entryOf(log, date));
  return Object.keys(rest).length ? replaceDay(log, rowOf(date, rest)) : (log || []).filter((e) => e.date !== date);
}
/** Le bilan du matin est-il rempli ce jour-là ? (déclenche le brief, choix de Yoann du 23/12/2026) Un bilan
 *  incomplet ne l'est pas : l'écran le reprend. */
export const checkInDone = (log, date) => { const e = entryOf(log, date); return !!e && !e.partiel; };

/* ---- Ce que chaque exercice sollicite, pour la table ---- */

/** Étiquettes d'un exercice, lues sur son nom et sa famille : un remplaçant ou un exercice ajouté en
 *  a donc aussi. `nom` ou `n` : exercice du carnet, du journal (sans famille) ou définition de gabarit. */
export function painTags(e) {
  const nom = e?.nom ?? e?.n;
  const f = e?.famille ?? metaFor(nom)?.famille;
  const t = [];
  if (nom === "Soulevé de terre roumain") t.push("roumain");
  if (nom === "Squat sur sécurités") t.push("squat");
  else if (f === "presse-cuisses") t.push("presse");
  if (f === "hip-thrust") t.push("hip-thrust");
  if (nom === "Mollets debout à la barre") t.push("mollets-barre");
  if (f === "mollets-presse") t.push("mollets");
  if (nom === "Rowing barre ou machine") t.push("rowing-barre");
  if (f === "rowing" || f === "tirage-vertical") t.push("tirage");
  if (nom === "Curl marteau (prise neutre)") t.push("curl");
  if (nom === "Montée en charge : sauts") t.push("sauts");
  return t;
}

/* ---- La table : zone × niveau × étiquette → action ----
   `moins` : séries retirées ; `max` : plafond de séries ; `charge` : part de la charge habituelle ;
   `par` : remplaçant ; `retirer` ; `conseil` : exercice inchangé, simple consigne. `pourquoi` : montré à Yoann. "reprise" : première séance après
   un jour à 7 ou plus, quand la note est redescendue à 3 ou moins. */
const NEUTRE = "prise neutre, sans à-coup";
export const PAIN_RULES = {
  dos: {
    1: {
      squat: { moins: 1, pourquoi: "le dos se recharge, avec un peu moins de volume" },
      roumain: { moins: 1, pourquoi: "le dos se recharge, avec un peu moins de volume" },
    },
    2: {
      squat: { par: "Presse à cuisses", pourquoi: "pas de barre sur le dos. Commence léger et arrête si ça réveille le dos" },
      roumain: { par: "Hip thrust", pourquoi: "les fessiers travaillent sans se pencher en avant" },
      "mollets-barre": { par: "Mollets à la presse", pourquoi: "pas de barre sur le dos" },
      "rowing-barre": { par: "Rowing machine à disques", pourquoi: "la poitrine est appuyée, alors que le rowing buste penché charge beaucoup le bas du dos" },
    },
    reprise: {
      squat: { moins: 1, charge: 0.8, pourquoi: "reprise en douceur après un jour à 7 ou plus, environ 80 % de ta charge" },
      roumain: { moins: 1, charge: 0.8, pourquoi: "reprise en douceur après un jour à 7 ou plus, environ 80 % de ta charge" },
    },
  },
  achille: {
    1: { mollets: { conseil: "Mollets lents, sans rebond." } },
    2: {
      mollets: { moins: 1, pourquoi: "lents, sans rebond" },
      sauts: { retirer: true, pourquoi: "pas de sauts à l'échauffement" },
    },
    3: {
      mollets: { par: "Iso mollets debout", pourquoi: "le tendon travaille sans bouger" },
      sauts: { retirer: true, pourquoi: "pas de sauts à l'échauffement" },
    },
    reprise: { mollets: { moins: 1, pourquoi: "reprise en douceur après un jour à 7 ou plus" } },
  },
  coude: {
    1: { tirage: { conseil: "Prise neutre." }, curl: { conseil: "Prise neutre." } },
    2: {
      tirage: { moins: 1, pourquoi: NEUTRE },
      curl: { moins: 1, pourquoi: NEUTRE },
    },
    3: {
      tirage: { max: 2, pourquoi: NEUTRE },
      curl: { retirer: true, pourquoi: "pas de curl en plus des tirages" },
    },
    reprise: { tirage: { moins: 1, pourquoi: "reprise en douceur après un jour à 7 ou plus" } },
  },
};
PAIN_RULES.dos[3] = {
  ...PAIN_RULES.dos[2],
  presse: { moins: 1, pourquoi: "moins de volume, le dos est très sensible" },
  "hip-thrust": { moins: 1, pourquoi: "moins de volume, le dos est très sensible" },
};

/** Séances déconseillées (jamais interdites : « l'appli déconseille, tu décides »). */
export const PAIN_AVOID = {
  dos: { 3: { Basket: "sauts et changements de direction déconseillés." } },
  achille: { 3: { Basket: "sauts et démarrages déconseillés, c'est ce qui charge le plus le tendon." } },
  coude: { 3: { Escalade: "escalade déconseillée, c'est la séance qui charge le plus le coude." } },
};

/** Rappels d'une séance qui reste proposée. */
export const PAIN_NOTES = {
  dos: { 3: { Escalade: "Dos : pas de saut ni de chute." } },
  achille: { 3: { Escalade: "Achille : pas de saut ni de chute." } },
  coude: {
    2: { Escalade: "Coude : voies faciles et séance courte." },
    3: { Basket: "Coude : arrête les passes si elles réveillent la douleur." },
  },
};

/* ---- Alarme à partir de 9 (signes : sources dans la note de recherche) ---- */
/** Choix de Yoann (24/12/2026) : 7 et 8 sont sa limite connue, aucun mot sur le médecin ni sur le 15.
 *  À 9 et 10, l'app s'alarme pour les quatre zones. Un signe grave se note 9 au moins. */
export const DOCTOR_NOTE = 9;
export const SEE_DOCTOR = "Va voir un médecin aujourd'hui, ou aux urgences s'il ne peut pas te recevoir.";
export const PAIN_ALERTS = {
  dos: "Appelle le 15 tout de suite si tu as : faiblesse ou engourdissement dans les deux jambes, perte de sensation entre les jambes, trouble pour uriner ou aller à la selle.",
  achille: "Vas-y tout de suite si tu as senti un claquement soudain au talon ou au mollet, ou si tu ne peux pas monter sur la pointe du pied.",
  coude: "Vas-y tout de suite si tu as : claquement au pli du coude, bleu, creux ou boule sur le biceps, perte de force.",
};

/** À l'écran, pour une zone : la consigne, puis ses signes graves ; vide sous 9. */
export const alertLines = (zone, note) => (note >= DOCTOR_NOTE ? [SEE_DOCTOR, PAIN_ALERTS[zone]].filter(Boolean) : []);

/** Dit par JEFFREY pour ces notes ({ dos: 9 }), la consigne une seule fois ; null si tout est sous 9. */
export function alertWords(notes) {
  const zones = [...ADAPT_ZONES.map((z) => z.key), "genou"].filter((k) => notes?.[k] >= DOCTOR_NOTE);
  if (!zones.length) return null;
  const name = (k) => (k === "genou" ? "Genou" : zoneLabel(k));
  const signs = zones.filter((k) => PAIN_ALERTS[k]).map((k) => (zones.length > 1 ? `${name(k)} : ${PAIN_ALERTS[k]}` : PAIN_ALERTS[k]));
  return [`${zones.map((k) => `${name(k)} à ${notes[k]} sur 10`).join(", ")}.`, SEE_DOCTOR, ...signs].join(" ");
}

/* ---- État du jour ---- */

// Exercices dont une série faite, une fois la douleur passée, termine la reprise en douceur.
const RESUME_TAGS = { dos: ["squat", "roumain"], achille: ["mollets"], coude: ["tirage"] };
const RESUME_WINDOW = 14; // jours

/** La douleur a-t-elle pris 2 points ou plus le lendemain de `date` ? null : une des deux notes manque.
 *  « 2 points » est une précaution choisie pour l'app (24/12/2026), pas une règle publiée. */
export const PAIN_JUMP = 2;
export function reactionAfter(log, zone, date) {
  const a = entryOf(log, date), b = entryOf(log, shiftDateKey(date, 1));
  const before = zoneOf(a, zone).note, after = zoneOf(b, zone).note;
  return a && b && before != null && after != null ? after - before : null;
}

/** La zone sort-elle d'un jour à 7 ou plus sans avoir encore été rechargée ? Une reprise suivie d'une
 *  hausse le lendemain ne compte pas : la suivante reste en douceur. */
function resuming(log, zone, date, training) {
  const lastStrong = (log || [])
    .filter((e) => e?.date < date && daysBetween(e.date, date) <= RESUME_WINDOW && zoneOf(e, zone).niveau === 3)
    .reduce((m, e) => (e.date > m ? e.date : m), "");
  if (!lastStrong) return false;
  return !(training || []).some((s) => s.date > lastStrong && s.date <= date
    && !(reactionAfter(log, zone, s.date) >= PAIN_JUMP) && (s.exercices || []).some((e) => !e.soin && painTags(e).some((t) => RESUME_TAGS[zone].includes(t)) && bestSet(e)));
}

/**
 * Douleurs à prendre en compte à la date `date`.
 * → { levels: { dos: 0-3, achille, coude }, notes: { dos: 0-10 ou null }, reprise: [zones], reporte, genou } ;
 * Zone pas notée ce jour-là : sa note de la veille compte, un seul jour de plus (bilan entier au 23/12/2026,
 * zone par zone depuis le 24/12/2026). `le` : jour de la note lue, par zone ; `reporte` : une douleur vient de la veille.
 * `genou` : { note, base, niveau, le } si `knee` est donné et qu'il fait mal ; ne sert qu'aux soins, ses règles
 * restent dans pain.js et recommender.js. `basket` : basket prévu ce jour-là (tendon d'Achille en tenues).
 * `date`, `le`, `log`, `knee` : relus par session/soins.js pour les paliers et la dose.
 */
export function painState(log, date, { training = [], knee, basket = false } = {}) {
  const own = entryOf(log, date), veille = entryOf(log, shiftDateKey(date, -1));
  const src = Object.fromEntries(ADAPT_ZONES.map(({ key }) => [key, isNoted(own, key) ? own : isNoted(veille, key) ? veille : null]));
  const read = Object.fromEntries(ADAPT_ZONES.map((z) => [z.key, zoneOf(src[z.key], z.key)]));
  const levels = Object.fromEntries(ADAPT_ZONES.map((z) => [z.key, read[z.key].niveau]));
  const notes = Object.fromEntries(ADAPT_ZONES.map((z) => [z.key, read[z.key].note]));
  const k = entryOf(knee, date) ?? entryOf(knee, shiftDateKey(date, -1));
  const genou = k?.pain > 0 ? { note: k.pain, base: k.baseline !== false, niveau: levelOf(k.pain), le: k.date } : null;
  const reprise = ADAPT_ZONES.map((z) => z.key).filter((k) => levels[k] <= 1 && resuming(log, k, date, training));
  return { levels, notes, genou, reprise, reporte: ADAPT_ZONES.some(({ key }) => levels[key] && src[key] !== own),
    date, le: Object.fromEntries(ADAPT_ZONES.map(({ key }) => [key, src[key]?.date ?? date])), log: log || [], knee: knee || [], basket };
}

/** Zones actives, la plus douloureuse d'abord : [{ zone, niveau, note }] (`niveau` 1-3 ou "reprise"). */
export const byPain = (a, b) => b.niveau - a.niveau || (b.note ?? 0) - (a.note ?? 0);
export function activeZones(state) {
  const on = ADAPT_ZONES.filter((z) => state?.levels?.[z.key]).map((z) => ({ zone: z.key, niveau: state.levels[z.key], note: state.notes?.[z.key] ?? null }));
  on.sort(byPain);
  return [...on, ...(state?.reprise || []).map((zone) => ({ zone, niveau: "reprise" }))];
}

/** « 5/10 », ou « moyen » pour un matin d'avant les chiffres. */
export const painValue = ({ niveau, note }) => (note != null ? `${note}/10` : levelWord(niveau));
/** « Dos 5/10, coude 2/10 » : les zones douloureuses d'un état. */
export const painWords = (state) => activeZones(state).filter((z) => z.niveau !== "reprise")
  .map((z, i) => `${i ? zoneShort(z.zone).toLowerCase() : zoneShort(z.zone)} ${painValue(z)}`).join(", ");

/** Raison de déconseiller ce type de séance, ou null. */
export function avoidReason(state, type) {
  const why = activeZones(state).filter((z) => PAIN_AVOID[z.zone]?.[z.niveau]?.[type]).map((z) => `${zoneShort(z.zone)} ${painValue(z)} : ${PAIN_AVOID[z.zone][z.niveau][type]}`);
  return why.length ? why.join(" ") : null;
}
export const sessionNotes = (state, type) => activeZones(state).map((z) => PAIN_NOTES[z.zone]?.[z.niveau]?.[type]).filter(Boolean);

/* ---- Quand consulter ---- */
export const STRONG_DAYS = 3; // matins à 7 ou plus de suite : précaution choisie pour l'app, pas une règle publiée
const LONG_WEEKS = 4; // une douleur notée dans chacune des 4 dernières semaines dure depuis plus de 3 semaines

/** Zones pour lesquelles l'app conseille de consulter : [{ zone, raison: "fort" | "longue", texte }]. */
export function consultAdvice(log, date) {
  const out = [];
  for (const { key, label } of ADAPT_ZONES) {
    const level = (d) => zoneOf(entryOf(log, d), key).niveau;
    if ([...Array(STRONG_DAYS)].every((_, i) => level(shiftDateKey(date, -i)) === 3)) {
      out.push({ zone: key, raison: "fort", texte: `${label} : 7/10 ou plus ${STRONG_DAYS} matins de suite. Prends rendez-vous avec ton médecin ou ton kiné.` });
      continue;
    }
    const weeks = new Set((log || []).filter((e) => e?.date <= date && zoneOf(e, key).niveau).map((e) => Math.floor(daysBetween(e.date, date) / 7)));
    if ([...Array(LONG_WEEKS)].every((_, i) => weeks.has(i))) {
      out.push({ zone: key, raison: "longue", texte: `${label} : douleur notée depuis plus de 3 semaines. Prends rendez-vous avec ton médecin ou ton kiné.` });
    }
  }
  return out;
}
