// Douleurs du matin et adaptation des séances (23/12/2026, cadre validé par Yoann :
// docs/douleurs/2026-12-23-cadre.md ; sources : docs/douleurs/2026-12-23-recherche.md).
//
// Principe : on adapte quelques exercices, on n'annule pas la séance. Le genou n'est PAS ici : il
// garde ses règles (pain.js, recommender.js) et son journal `kneeLog`. Ces trois zones ne passent
// volontairement pas par `DEFAULT_ZONES` : là, une zone écarte des séances entières.
//
// Journal `painLog` : une ligne par bilan du matin, `{ date, zones: { dos: 2 } }` ; `zones: {}` =
// bilan rempli, rien ne fait mal. Niveaux : 1 un peu, 2 moyen, 3 fort.
//
// Module pur (ni React ni stockage). L'application à une séance est dans session/adaptation.js.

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

export const PAIN_LEVELS = [
  { v: 1, label: "Un peu", aide: "je le sens, ça ne me gêne pas" },
  { v: 2, label: "Moyen", aide: "ça me gêne, c'est supportable" },
  { v: 3, label: "Fort", aide: "ça fait très mal" },
];
const LEVEL_WORD = { 1: "un peu", 2: "moyen", 3: "fort" };
export const levelWord = (v) => LEVEL_WORD[v] ?? "";

const cleanLevel = (v) => ([1, 2, 3].includes(Number(v)) ? Number(v) : 0);
export const entryOf = (log, date) => (log || []).find((e) => e?.date === date) || null;
/** Le bilan du matin est-il rempli ce jour-là ? (déclenche le brief, choix de Yoann du 23/12/2026) */
export const checkInDone = (log, date) => !!entryOf(log, date);

/* ---- Ce que chaque exercice sollicite, pour la table ---- */

/** Étiquettes d'un exercice, lues sur son nom et sa famille : un remplaçant ou un exercice ajouté en
 *  a donc aussi. `nom` ou `n` : exercice du carnet, du journal (sans famille) ou définition de gabarit. */
export function painTags(e) {
  const nom = e?.nom ?? e?.n;
  const f = e?.famille ?? metaFor(nom)?.famille;
  const t = [];
  if (nom === "Soulevé de terre roumain") t.push("roumain");
  if (nom === "Charnière de hanche") t.push("charniere");
  if (nom === "Squat sur sécurités") t.push("squat");
  else if (f === "presse-cuisses") t.push("presse");
  if (f === "hip-thrust") t.push("hip-thrust");
  if (nom === "Mollets debout à la barre") t.push("mollets-barre");
  if (f === "mollets-presse") t.push("mollets");
  if (nom === "Rowing barre ou machine") t.push("rowing-barre");
  if (f === "rowing" || f === "tirage-vertical") t.push("tirage");
  if (nom === "Curl marteau (prise neutre)") t.push("curl");
  if (nom === "Core — Crunch machine") t.push("crunch");
  if (nom === "Bird dog") t.push("bird-dog");
  if (nom === "Gainage latéral") t.push("gainage-lateral");
  if (nom === "Squat profond assisté") t.push("squat-profond");
  if (nom === "Cheville : genou au mur") t.push("cheville");
  if (nom === "Montée en charge : sauts") t.push("sauts");
  return t;
}

/* ---- La table : zone × niveau × étiquette → action ----
   `moins` : séries retirées ; `plus` : séries ajoutées (Mobilité) ; `max` : plafond de séries ; `par` : remplaçant ; `retirer` ; `conseil` :
   exercice inchangé, simple consigne. `pourquoi` : montré à Yoann. "reprise" : première séance après
   un jour Fort, quand la zone ne fait plus mal ou « un peu ». */
const NEUTRE = "prise neutre, sans à-coup";
const APPUI = "Coude : passe cet exercice si l'appui réveille la douleur.";
// Mobilité : les deux gainages doux prennent la place du crunch (choix de Yoann, 23/12/2026).
const DOS_GAINAGE = {
  crunch: { retirer: true, pourquoi: "les deux gainages doux le remplacent" },
  "bird-dog": { plus: 1, pourquoi: "gainage doux à la place du crunch" },
  "gainage-lateral": { plus: 2, pourquoi: "gainage doux à la place du crunch, une série de plus par côté" },
};
export const PAIN_RULES = {
  dos: {
    1: {
      squat: { moins: 1, pourquoi: "le dos se recharge, avec un peu moins de volume" },
      roumain: { moins: 1, pourquoi: "le dos se recharge, avec un peu moins de volume" },
      ...DOS_GAINAGE,
    },
    2: {
      squat: { par: "Presse à cuisses", pourquoi: "pas de barre sur le dos. Commence léger et arrête si ça réveille le dos" },
      roumain: { par: "Hip thrust", pourquoi: "les fessiers travaillent sans se pencher en avant" },
      "mollets-barre": { par: "Mollets à la presse", pourquoi: "pas de barre sur le dos" },
      "rowing-barre": { par: "Rowing machine à disques", pourquoi: "la poitrine est appuyée, alors que le rowing buste penché charge beaucoup le bas du dos" },
      ...DOS_GAINAGE,
    },
    reprise: {
      squat: { moins: 1, pourquoi: "reprise en douceur après un jour fort" },
      roumain: { moins: 1, pourquoi: "reprise en douceur après un jour fort" },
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
      cheville: { retirer: true, pourquoi: "pas d'étirement appuyé du tendon" },
    },
    reprise: { mollets: { moins: 1, pourquoi: "reprise en douceur après un jour fort" } },
  },
  coude: {
    1: { tirage: { conseil: "Prise neutre." }, curl: { conseil: "Prise neutre." } },
    2: {
      tirage: { moins: 1, pourquoi: NEUTRE },
      curl: { moins: 1, pourquoi: NEUTRE },
      "gainage-lateral": { conseil: APPUI },
    },
    3: {
      tirage: { max: 2, pourquoi: NEUTRE },
      curl: { retirer: true, pourquoi: "pas de curl en plus des tirages" },
      "gainage-lateral": { conseil: APPUI },
    },
    reprise: { tirage: { moins: 1, pourquoi: "reprise en douceur après un jour fort" } },
  },
};
PAIN_RULES.dos[3] = {
  ...PAIN_RULES.dos[2],
  presse: { moins: 1, pourquoi: "moins de volume, le dos est très sensible" },
  "hip-thrust": { moins: 1, pourquoi: "moins de volume, le dos est très sensible" },
  crunch: { retirer: true, pourquoi: "pas de flexion chargée du dos" },
  charniere: { retirer: true, pourquoi: "pas de flexion du buste vers l'avant" },
  "squat-profond": { retirer: true, pourquoi: "tout en bas, le bas du dos s'arrondit" },
};
// Fort : les gainages doux restent, sans série de plus.
delete PAIN_RULES.dos[3]["bird-dog"];
delete PAIN_RULES.dos[3]["gainage-lateral"];

/** Séance Mobilité (`light`) : ce que la zone douloureuse y gagne, dès « un peu » (choix de Yoann).
 *  `ajoute` : exercice ajouté dans la zone du corps `zone` ; `place` : exercices en option qui lui
 *  laissent leur place, dans l'ordre et seulement si la séance devenait plus longue ; `premier` :
 *  exercice du gabarit qui passe en tête. */
export const PAIN_LIGHT = {
  achille: { ajoute: "Iso mollets debout", zone: "chevilles", place: ["Rotation externe épaule poulie basse", "Hanche 90/90 avec transitions"], pourquoi: "laisse la place aux mollets tenus, pour garder la même durée",
    conseil: "Soin du tendon d'Achille : passe-le s'il réveille la douleur." },
  coude: { premier: "Iso flexion coude prise marteau + supination", pourquoi: "la tenue du coude passe en premier. Passe-la si elle réveille la douleur" },
};

/** Séances déconseillées (jamais interdites : « l'appli déconseille, tu décides »). */
export const PAIN_AVOID = {
  dos: { 3: { Basket: "Dos fort : sauts et changements de direction déconseillés aujourd'hui." } },
  achille: { 3: { Basket: "Achille fort : sauts et démarrages déconseillés aujourd'hui, c'est ce qui charge le plus le tendon." } },
  coude: { 3: { Escalade: "Coude fort : escalade déconseillée aujourd'hui, c'est la séance qui charge le plus le coude." } },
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

/** Soins proposés en option, dans l'ordre, hors Mobilité (voir `PAIN_LIGHT`) et Basket. */
export const PAIN_CARE = {
  dos: ["Levée de jambe tendue, allongé", "Chat-vache"],
  achille: ["Iso mollets debout"],
  coude: ["Iso flexion coude prise marteau + supination"],
};
export const CARE_NOTE = {
  dos: "Soin du dos, en option. Arrête si la douleur descend plus bas dans la jambe.",
  achille: "Soin du tendon d'Achille, en option.",
  coude: "Soin du coude, en option. Passe-le s'il réveille la douleur.",
};
export const CARE_MAX = 2;

/* ---- Signes d'alerte (sources dans la note de recherche) ---- */
export const PAIN_ALERTS = {
  dos: {
    urgence: "Appelle le 15 si tu as : faiblesse ou engourdissement dans les deux jambes, perte de sensation entre les jambes, trouble pour uriner ou aller à la selle.",
    medecin: "Vois un médecin rapidement si tu as : fièvre, perte de force dans une jambe, douleur qui s'aggrave vite.",
  },
  achille: { medecin: "Vois un médecin tout de suite si tu as senti un claquement soudain au talon ou au mollet, ou si tu ne peux pas monter sur la pointe du pied." },
  coude: { medecin: "Vois un médecin rapidement si tu as : claquement au pli du coude, bleu, creux ou boule sur le biceps, perte de force." },
};

/* ---- État du jour ---- */

// Exercices dont une série faite, une fois la douleur passée, termine la reprise en douceur.
const RESUME_TAGS = { dos: ["squat", "roumain"], achille: ["mollets"], coude: ["tirage"] };
const RESUME_WINDOW = 14; // jours

/** La zone sort-elle d'un jour Fort sans avoir encore été rechargée ? */
function resuming(log, zone, date, training) {
  const lastStrong = (log || [])
    .filter((e) => e?.date < date && daysBetween(e.date, date) <= RESUME_WINDOW && cleanLevel(e.zones?.[zone]) === 3)
    .reduce((m, e) => (e.date > m ? e.date : m), "");
  if (!lastStrong) return false;
  return !(training || []).some((s) => s.date > lastStrong && s.date <= date && (s.exercices || [])
    .some((e) => painTags(e).some((t) => RESUME_TAGS[zone].includes(t)) && bestSet(e)));
}

/**
 * Douleurs à prendre en compte à la date `date`.
 * → { levels: { dos: 0-3, achille, coude }, reprise: [zones], reporte } ; `reporte` = bilan pas rempli,
 * niveaux de la veille (ils comptent un seul jour de plus, puis s'effacent).
 */
export function painState(log, date, { training = [] } = {}) {
  const own = entryOf(log, date);
  const src = own ?? entryOf(log, shiftDateKey(date, -1));
  const levels = Object.fromEntries(ADAPT_ZONES.map((z) => [z.key, cleanLevel(src?.zones?.[z.key])]));
  const reprise = ADAPT_ZONES.map((z) => z.key).filter((k) => levels[k] <= 1 && resuming(log, k, date, training));
  return { levels, reprise, reporte: !own && Object.values(levels).some(Boolean) };
}

/** Zones actives, la plus douloureuse d'abord : [{ zone, niveau }] (`niveau` 1-3 ou "reprise"). */
export function activeZones(state) {
  const on = ADAPT_ZONES.filter((z) => state?.levels?.[z.key]).map((z) => ({ zone: z.key, niveau: state.levels[z.key] }));
  on.sort((a, b) => b.niveau - a.niveau);
  return [...on, ...(state?.reprise || []).map((zone) => ({ zone, niveau: "reprise" }))];
}

/** « Dos moyen, coude un peu » : les zones douloureuses d'un état. */
export const painWords = (state) => activeZones(state).filter((z) => z.niveau !== "reprise")
  .map((z, i) => `${i ? zoneShort(z.zone).toLowerCase() : zoneShort(z.zone)} ${levelWord(z.niveau)}`).join(", ");

/** Raison de déconseiller ce type de séance, ou null. */
export function avoidReason(state, type) {
  const why = activeZones(state).map((z) => PAIN_AVOID[z.zone]?.[z.niveau]?.[type]).filter(Boolean);
  return why.length ? why.join(" ") : null;
}
export const sessionNotes = (state, type) => activeZones(state).map((z) => PAIN_NOTES[z.zone]?.[z.niveau]?.[type]).filter(Boolean);

/* ---- Quand consulter ---- */
export const STRONG_DAYS = 3; // matins Fort de suite : précaution choisie pour l'app, pas une règle publiée
const LONG_WEEKS = 4; // une douleur notée dans chacune des 4 dernières semaines dure depuis plus de 3 semaines

/** Zones pour lesquelles l'app conseille de consulter : [{ zone, raison: "fort" | "longue", texte }]. */
export function consultAdvice(log, date) {
  const out = [];
  for (const { key, label } of ADAPT_ZONES) {
    const level = (d) => cleanLevel(entryOf(log, d)?.zones?.[key]);
    if ([...Array(STRONG_DAYS)].every((_, i) => level(shiftDateKey(date, -i)) === 3)) {
      out.push({ zone: key, raison: "fort", texte: `${label} : fort ${STRONG_DAYS} matins de suite. Prends rendez-vous avec ton médecin ou ton kiné.` });
      continue;
    }
    const weeks = new Set((log || []).filter((e) => e?.date <= date && cleanLevel(e.zones?.[key])).map((e) => Math.floor(daysBetween(e.date, date) / 7)));
    if ([...Array(LONG_WEEKS)].every((_, i) => weeks.has(i))) {
      out.push({ zone: key, raison: "longue", texte: `${label} : douleur notée depuis plus de 3 semaines. Prends rendez-vous avec ton médecin ou ton kiné.` });
    }
  }
  return out;
}
