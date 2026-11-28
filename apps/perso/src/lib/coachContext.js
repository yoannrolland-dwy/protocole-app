// Contexte permanent du coach et carnet de bord : lecture et écriture des clés (28/11/2026).
// Règles pures : @rawcare/core/coach/coachContext. Appelé par le pont JEFFREY (lib/bridge.js) et
// par les Réglages (App.jsx, setCoachProfile). Chargeable sous Node (tests apps/perso/test).
// Clés :
// - `coachProfileAt` (DATA_KEYS) : « AAAA-MM-JJTHH:MM », dernière modification du texte ;
// - `coachProfileBase` (DATA_KEYS) : photo des réglages suivis à la dernière revue (modification
//   du texte ou « non » de Monsieur), avec son horodatage `at` ;
// - `jeffreyVerse` (hors DATA_KEYS, comme jeffreyMemoryDate) : jours déjà versés au carnet.
import { getSync, store } from "../store.js";
import { today } from "@rawcare/core/dateUtils";
import { DEFAULT_TARGETS } from "@rawcare/core/targets";
import { SEED_COACH_PROFILE } from "@rawcare/core/coach/prompt";
import { TEMPLATES } from "@rawcare/core/session/templates";
import {
  contextSnapshot, contextReview, editContext, localStamp, shortHash, showStamp, checkVerse, markVerse,
} from "@rawcare/core/coach/coachContext";
import { WEEKLY_PLAN } from "./plan.js";

export const PROFILE_AT_KEY = "coachProfileAt";
export const PROFILE_BASE_KEY = "coachProfileBase";
export const VERSE_KEY = "jeffreyVerse";

/** Empreinte du programme d'entraînement de l'app : planning de la semaine et, pour chaque séance,
 *  ses exercices (nom, séries, répétitions). Ce programme vit dans le code : il ne change qu'avec
 *  une nouvelle version de l'app. La semaine HSR (`hsrWeek`) n'en fait pas partie : elle avance
 *  chaque semaine et ferait sonner le signal sans raison. */
export function programmePrint() {
  const seances = Object.fromEntries(Object.entries(TEMPLATES).map(([k, t]) => [k, (t.exos || []).map((e) => [e.n, e.s, e.r])]));
  return shortHash(JSON.stringify({ plan: WEEKLY_PLAN, seances }));
}

/** Texte du contexte permanent tel que le coach le reçoit (null = jamais amorcé : le texte d'origine). */
export function readProfile() {
  const p = getSync("coachProfile", null);
  return p == null ? SEED_COACH_PROFILE : String(p);
}

/** Photo des réglages suivis, maintenant (mêmes défauts que loadData). */
export function currentSnapshot(at = null) {
  const stored = getSync("targets", {}) || {};
  const targets = { ...DEFAULT_TARGETS, ...stored, cut: { ...DEFAULT_TARGETS.cut, ...(stored.cut || {}) } };
  return contextSnapshot({
    at, phase: getSync("phase", "seche"), targets,
    basketSchedule: getSync("basketSchedule", { weekly: [], matchDates: [] }), programme: programmePrint(),
  });
}

/** Signal « contexte à revoir » de maintenant, ou null. Ne fait que lire. */
export function reviewNow() {
  return contextReview({
    profileAt: getSync(PROFILE_AT_KEY, null), base: getSync(PROFILE_BASE_KEY, null),
    current: currentSnapshot(), targetHistory: getSync("targetHistory", []), today: today(),
  });
}

/**
 * Signal joint à une lecture du pont : seulement si JEFFREY le demande (`revue: true`) et jamais
 * pendant une séance en cours (scénario 8 du cadrage ; JEFFREY ne sait pas qu'une séance est ouverte,
 * PROTOCOLE si : un brouillon `trainingDraft` avec un type, même règle que l'app pour refuser d'ouvrir
 * une séance par-dessus une autre). `draft` : le brouillon lu à l'instant. → signal ou null.
 */
export function reviewFor(args, draft) {
  if (args?.revue !== true || draft?.type) return null;
  return reviewNow();
}

/** Ce que la lecture `contexte` montre : le texte et ses dates. */
export function contextInfo() {
  const at = getSync(PROFILE_AT_KEY, null);
  const base = getSync(PROFILE_BASE_KEY, null);
  const revu = [at, base?.at].filter((x) => typeof x === "string" && x).sort().at(-1) || null;
  return { texte: readProfile(), modifie_le: showStamp(at), revu_le: showStamp(revu) };
}

/**
 * Nouveau texte du contexte permanent, écrit avec sa date et la photo des réglages (la revue est
 * faite : le signal s'éteint). Rien n'est écrit si le texte est identique à celui rangé (un
 * « quitter le champ » des Réglages sans changement ne date rien). → true si écrit.
 */
export function writeProfile(text, { now = Date.now() } = {}) {
  const t = String(text ?? "");
  if (t === getSync("coachProfile", null)) return false;
  const stamp = localStamp(now);
  store.set("coachProfile", t);
  store.set(PROFILE_AT_KEY, stamp);
  store.set(PROFILE_BASE_KEY, currentSnapshot(stamp));
  return true;
}

/**
 * Action `modifier_contexte` du pont : relecture (résumé, avant/après) et écriture après « oui ».
 * `garde` : empreinte du texte relu ; l'écriture est refusée si le contexte a changé entre-temps
 * (lib/bridge.js, runAgir). → { ok, resume, avant, apres, garde, done, apply } ou { ok: false, raison, choix? }.
 */
export function contextEditCheck(parametres, { now = Date.now() } = {}) {
  const old = readProfile();
  const r = editContext(old, parametres);
  if (!r.ok) return r;
  return {
    ok: true, resume: r.resume, avant: r.avant, apres: r.apres, garde: shortHash(old),
    done: "Contexte du coach mis à jour, Monsieur.",
    apply: () => { writeProfile(r.texte, { now }); },
  };
}

/**
 * Opération `contexte_vu { empreinte }` : Monsieur a dit « non » à la mise à jour proposée. La photo
 * des réglages devient celle de maintenant (le signal s'éteint, les 30 jours repartent), le texte et
 * sa date de modification ne bougent pas. L'empreinte doit être celle du signal entendu : un
 * changement arrivé depuis n'est pas couvert par ce « non ».
 * → { fait: true, resume } ou { fait: false, code, raison }.
 */
export function markContextSeen(args, { now = Date.now() } = {}) {
  const review = reviewNow();
  if (!review) return { fait: false, code: "rien_a_revoir", raison: "le contexte du coach n'est pas à revoir en ce moment : rien à noter" };
  if (args?.empreinte !== review.empreinte) {
    return { fait: false, code: "empreinte_perimee", raison: `PROTOCOLE a changé depuis la lecture ; relisez « contexte_a_revoir » : ${review.phrase}` };
  }
  const stamp = localStamp(now);
  store.set(PROFILE_BASE_KEY, currentSnapshot(stamp));
  return { fait: true, resume: "C'est noté : le contexte du coach reste tel quel." };
}

/** Jours déjà versés au carnet. */
export const readVerse = () => getSync(VERSE_KEY, null) || {};

/** Contrôle d'un versement (avant l'appel à l'IA). */
export const verseCheck = (args) => checkVerse(args, { today: today(), verse: readVerse() });

/** Carnet réécrit et jour marqué versé (après une réponse valable de l'IA seulement). */
export function saveVerse(date, carnet, { now = Date.now() } = {}) {
  store.set("coachJournal", carnet);
  store.set(VERSE_KEY, markVerse(readVerse(), date, localStamp(now)));
}
