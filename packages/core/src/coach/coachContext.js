// Contexte permanent du coach et carnet de bord, pour le pont JEFFREY (28/11/2026). Cadrage :
// jeffrey-app/docs/cadrage/PROTOCOLE_COACH.md (lots 1, 2 et 4 voie A). Contrat :
// docs/suivi-jeffrey/2026-11-28-pont-contexte-carnet.md.
// Règles pures, sans stockage : lib/coachContext.js (apps/perso) lit et écrit les clés.
// - Le contexte permanent (`coachProfile`) ne change qu'après le « oui » de Monsieur (action
//   `modifier_contexte`, relue puis écrite) ou à la main dans les Réglages.
// - Sa date de modification (`coachProfileAt`) et la photo des réglages suivis au moment de la
//   dernière revue (`coachProfileBase` : modification ou « non » de Monsieur) servent au signal
//   « contexte à revoir » : ce qui a changé depuis (phase, cibles, palier du samedi, objectif,
//   calendrier du basket, programme), ou 30 jours sans revue.

import { daysBetween, shiftDateKey } from "../dateUtils.js";
import { PHASES, phaseTarget, kcalFromMacros } from "../targets.js";
import { capCarnet, CARNET_MARK, CARNET_MAX_CHARS } from "./prompt.js";
import { jeffreyDataBlock } from "./jeffrey.js";
import { validDate } from "./bridgeHistory.js";

/** Taille maximale du contexte permanent : il voyage dans les règles de chaque lecture. */
export const CONTEXT_MAX_CHARS = 1500;
/** Contexte non revu depuis ce nombre de jours : signal « à revoir ». */
export const CONTEXT_STALE_DAYS = 30;
/** Texte versé au carnet par JEFFREY (même limite que la mémoire de la veille, withMemory). */
export const VERSE_MAX_CHARS = 6000;
/** Un versement porte sur un jour des 7 derniers jours (aujourd'hui compris). */
export const VERSE_MAX_AGE_DAYS = 7;

const pad = (n) => String(n).padStart(2, "0");
/** Horodatage local « AAAA-MM-JJTHH:MM » (même fuseau que les dates de l'app). */
export function localStamp(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
/** « AAAA-MM-JJTHH:MM » → « AAAA-MM-JJ HH:MM » (lisible), null sinon. */
export const showStamp = (s) => (typeof s === "string" && s.length >= 16 ? `${s.slice(0, 10)} ${s.slice(11, 16)}` : null);

/** Empreinte courte et stable d'un texte (djb2). Pas de sécurité ici : seulement « a changé ». */
export function shortHash(text) {
  let h = 5381;
  const s = String(text ?? "");
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

// --- Phrases du contexte ------------------------------------------------------------------------

const SENTENCE_END = /[.!?…]+(?=\s+[A-ZÀ-ÖØ-Þ«"(])/gu;

/**
 * Découpe le contexte en phrases, avec leur place dans le texte : [{ texte, debut, fin }].
 * Une phrase s'arrête à une fin de ligne, ou à « . ! ? … » suivi d'un espace et d'une majuscule
 * (« 27/07. Projection » coupe ; « 96-97,5 kg » ne coupe pas).
 */
export function contextPhrases(text) {
  const s = String(text ?? "");
  const out = [];
  let lineStart = 0;
  for (const line of s.split("\n")) {
    let from = 0;
    const push = (a, b) => {
      const raw = line.slice(a, b);
      const lead = raw.length - raw.trimStart().length;
      const t = raw.trim();
      if (t) out.push({ texte: t, debut: lineStart + a + lead, fin: lineStart + a + lead + t.length });
    };
    for (const m of line.matchAll(SENTENCE_END)) {
      const end = m.index + m[0].length;
      push(from, end);
      from = end;
    }
    push(from, line.length);
    lineStart += line.length + 1;
  }
  return out;
}

/** Forme comparable d'une phrase : casse, apostrophes et guillemets typographiques, espaces,
 *  ponctuation finale. */
export function normPhrase(s) {
  return String(s ?? "").normalize("NFC").toLowerCase()
    .replace(/[’‘`´]/g, "'").replace(/[«»“”"]/g, "")
    .replace(/\s+/g, " ").trim().replace(/[\s.;:!?…,]+$/u, "").trim();
}

/** La phrase du contexte que désigne `query` : égalité d'abord, sinon une seule phrase qui la
 *  contient (12 caractères au moins). → { ok, phrase } ou { ok: false, raison, choix }. */
function findPhrase(text, query) {
  const phrases = contextPhrases(text);
  const q = normPhrase(query);
  const choix = phrases.map((p) => p.texte);
  if (!q) return { ok: false, raison: "dites quelle phrase du contexte est visée", choix };
  let hits = phrases.filter((p) => normPhrase(p.texte) === q);
  if (!hits.length && q.length >= 12) hits = phrases.filter((p) => normPhrase(p.texte).includes(q));
  if (hits.length === 1) return { ok: true, phrase: hits[0] };
  if (hits.length > 1) return { ok: false, raison: "plusieurs phrases du contexte correspondent : citez la phrase entière", choix: hits.map((p) => p.texte) };
  return { ok: false, raison: "cette phrase n'est pas dans le contexte du coach : choisissez-en une de « choix »", choix };
}

/** Nettoie le texte après un retrait : espaces doublés, lignes vides en trop. */
const tidy = (t) => t.split("\n").map((l) => l.replace(/[ \t]{2,}/g, " ").replace(/^[ \t]+|[ \t]+$/g, "")).join("\n").replace(/\n{3,}/g, "\n\n").trim();

/**
 * Modification du contexte permanent (action `modifier_contexte`), sans rien écrire.
 * `p` = { mode: "ajouter", phrase } | { mode: "retirer", phrase } |
 *       { mode: "remplacer", ancienne, nouvelle } | { mode: "reecrire", texte }.
 * → { ok: true, texte (nouveau contexte), avant, apres, resume } ou { ok: false, raison, choix? }.
 * Refus si le contexte dépasse CONTEXT_MAX_CHARS en grandissant (un texte déjà trop long peut
 * toujours raccourcir), ou si rien ne change.
 */
export function editContext(current, p = {}) {
  const old = String(current ?? "");
  const mode = p?.mode;
  const str = (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
  let texte, avant = null, apres = null, resume;
  if (mode === "ajouter") {
    const phrase = str(p.phrase);
    if (!phrase) return { ok: false, raison: "dites la phrase à ajouter (« phrase »)" };
    if (contextPhrases(old).some((x) => normPhrase(x.texte) === normPhrase(phrase))) return { ok: false, raison: "cette phrase est déjà dans le contexte du coach" };
    texte = old.trim() ? `${old.trimEnd()}\n\n${phrase}` : phrase;
    apres = phrase;
    resume = `Ajouter au contexte du coach : « ${phrase} »`;
  } else if (mode === "retirer" || mode === "remplacer") {
    const f = findPhrase(old, mode === "retirer" ? p.phrase : p.ancienne);
    if (!f.ok) return f;
    avant = f.phrase.texte;
    if (mode === "retirer") {
      texte = tidy(old.slice(0, f.phrase.debut) + old.slice(f.phrase.fin));
      resume = `Retirer du contexte du coach : « ${avant} »`;
    } else {
      const nouvelle = str(p.nouvelle);
      if (!nouvelle) return { ok: false, raison: "dites la nouvelle phrase (« nouvelle »)" };
      texte = old.slice(0, f.phrase.debut) + nouvelle + old.slice(f.phrase.fin);
      apres = nouvelle;
      resume = `Remplacer dans le contexte du coach « ${avant} » par « ${nouvelle} »`;
    }
  } else if (mode === "reecrire") {
    texte = typeof p.texte === "string" ? p.texte.replace(/\r\n?/g, "\n").trim() : "";
    if (!texte) return { ok: false, raison: "dites le nouveau texte entier (« texte ») ; pour retirer une phrase, utilisez le mode « retirer »" };
    avant = old;
    apres = texte;
    resume = `Réécrire tout le contexte du coach (${old.length} → ${texte.length} caractères) : « ${texte} »`;
  } else {
    return { ok: false, raison: "mode inconnu : ajouter, retirer, remplacer ou reecrire" };
  }
  if (texte === old) return { ok: false, raison: "rien ne change dans le contexte du coach" };
  if (texte.length > CONTEXT_MAX_CHARS && texte.length > old.length) {
    return { ok: false, raison: `le contexte ferait ${texte.length} caractères, ${CONTEXT_MAX_CHARS} au plus : raccourcissez la phrase ou retirez-en une autre d'abord` };
  }
  return { ok: true, texte, avant, apres, resume };
}

// --- Photo des réglages suivis et signal « à revoir » --------------------------------------------

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const num = (x) => (x != null && Number.isFinite(Number(x)) ? Number(x) : null);

/**
 * Photo des réglages que le contexte du coach peut décrire. `targets` : cibles fusionnées avec les
 * valeurs par défaut (comme loadData) ; `programme` : empreinte du programme de l'app (planning de
 * la semaine et séances, lib/coachContext.js). `at` : horodatage local de la revue.
 */
export function contextSnapshot({ at, phase, targets, basketSchedule, programme }) {
  const t = targets || {};
  const cut = t.cut || {};
  return {
    at: at || null,
    phase: phase || null,
    cibles: {
      kcal: Math.round(kcalFromMacros(t.protein, t.carbs, t.fat, t.fiber)),
      proteines: num(t.protein), glucides: num(t.carbs), lipides: num(t.fat), fibres: num(t.fiber), eau_ml: num(t.water),
    },
    poids_cible: phaseTarget(phase, t) ?? null,
    fenetre: cut.enabled ? { du: cut.start || null, au: cut.end || null } : null,
    basket: {
      jours: [...new Set((basketSchedule?.weekly || []).map(Number).filter((x) => Number.isInteger(x) && x >= 0 && x <= 6))].sort(),
      matchs: [...new Set((basketSchedule?.matchDates || []).filter((x) => typeof x === "string"))].sort(),
    },
    programme: programme || null,
  };
}

const comparable = (s) => JSON.stringify({ phase: s?.phase ?? null, cibles: s?.cibles ?? null, poids_cible: s?.poids_cible ?? null, fenetre: s?.fenetre ?? null, basket: s?.basket ?? null, programme: s?.programme ?? null });
/** Empreinte des réglages suivis (sans la date). Rendue avec le signal ; `contexte_vu` la renvoie. */
export const snapshotPrint = (s) => shortHash(comparable(s));

const kc = (n) => `${Math.round(Number(n))} kcal`;
const phaseLabel = (k) => PHASES[k]?.label || k || "aucune";
const daysLabel = (list) => (list.length ? list.map((i) => JOURS[i]).join(", ") : "aucun");
const cap1 = (s) => `${s[0].toUpperCase()}${s.slice(1)}`;

/** Changements entre la photo de la dernière revue et maintenant → [{ quoi, phrase, date? }]. */
export function contextChanges(base, current, targetHistory = []) {
  if (!base || !current) return [];
  const out = [];
  if ((base.phase ?? null) !== (current.phase ?? null)) out.push({ quoi: "phase", phrase: `Phase : ${phaseLabel(base.phase)} → ${phaseLabel(current.phase)}` });
  const a = base.cibles || {}, b = current.cibles || {};
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    // Les changements de kcal datés (targetHistory) disent quand et comment : palier du samedi ou
    // à la main. La photo reste le seul juge de « a changé ».
    const since = String(base.at || "").slice(0, 10);
    const hist = (targetHistory || []).filter((h) => h?.date && h.date >= since && Number.isFinite(h.kcal)).slice(-4);
    for (const h of hist) {
      const how = h.source === "palier" ? "palier du samedi appliqué" : "cibles changées à la main";
      out.push({ quoi: h.source === "palier" ? "palier" : "cibles", date: h.date, phrase: `${cap1(how)} le ${h.date} : ${Number.isFinite(h.prevKcal) ? `${kc(h.prevKcal)} → ` : ""}${kc(h.kcal)}` });
    }
    const macros = [["proteines", "P"], ["glucides", "G"], ["lipides", "L"], ["fibres", "F"]]
      .filter(([k]) => a[k] !== b[k]).map(([k, l]) => `${l} ${a[k] ?? "?"} → ${b[k] ?? "?"} g`);
    const eau = a.eau_ml !== b.eau_ml ? [`eau ${a.eau_ml ?? "?"} → ${b.eau_ml ?? "?"} ml`] : [];
    const kcalPart = a.kcal !== b.kcal ? [`${kc(a.kcal)} → ${kc(b.kcal)}`] : [];
    const detail = [...kcalPart, ...macros, ...eau].join(", ");
    if (!hist.length || macros.length || eau.length) out.push({ quoi: "cibles", phrase: `Cibles du jour : ${detail || "modifiées"}` });
  }
  const kg = (x) => (x == null ? "aucun" : `${x} kg`);
  if ((base.poids_cible ?? null) !== (current.poids_cible ?? null)) out.push({ quoi: "objectif", phrase: `Poids cible : ${kg(base.poids_cible)} → ${kg(current.poids_cible)}` });
  if (JSON.stringify(base.fenetre ?? null) !== JSON.stringify(current.fenetre ?? null)) {
    const f = (w) => (w ? `du ${w.du} au ${w.au}` : "aucune");
    out.push({ quoi: "objectif", phrase: `Fenêtre d'objectif : ${f(base.fenetre)} → ${f(current.fenetre)}` });
  }
  const bj = base.basket?.jours || [], cj = current.basket?.jours || [];
  if (JSON.stringify(bj) !== JSON.stringify(cj)) out.push({ quoi: "basket", phrase: `Jours de basket : ${daysLabel(bj)} → ${daysLabel(cj)}` });
  const bm = new Set(base.basket?.matchs || []), cm = new Set(current.basket?.matchs || []);
  const added = [...cm].filter((x) => !bm.has(x)), removed = [...bm].filter((x) => !cm.has(x));
  const pl = (n, s) => (n > 1 ? `${s}s` : s);
  if (added.length) out.push({ quoi: "basket", phrase: `${pl(added.length, "Match")} de basket ${pl(added.length, "ajouté")} : ${added.slice(-3).join(", ")}` });
  if (removed.length) out.push({ quoi: "basket", phrase: `${pl(removed.length, "Match")} de basket ${pl(removed.length, "retiré")} : ${removed.slice(-3).join(", ")}` });
  if ((base.programme ?? null) !== (current.programme ?? null)) out.push({ quoi: "programme", phrase: "Programme d'entraînement de l'application modifié (planning de la semaine ou contenu des séances)" });
  return out;
}

/**
 * Signal « contexte à revoir » joint à chaque lecture du pont, ou null s'il n'y a rien à revoir.
 * `profileAt` : date de la dernière modification du texte (coachProfileAt) ; `base` : photo de la
 * dernière revue (coachProfileBase) ; `current` : photo de maintenant ; `today` : AAAA-MM-JJ.
 * → { empreinte, modifie_le, revu_le, raisons, changements, phrase }.
 * raisons : « jamais_date » (aucune revue notée depuis la mise en place du suivi), « changements »,
 * « 30_jours ». Après une revue (modification ou « non » de Monsieur), plus rien jusqu'au
 * changement suivant ou aux 30 jours.
 */
export function contextReview({ profileAt = null, base = null, current, targetHistory = [], today }) {
  const empreinte = snapshotPrint(current);
  const revu = [profileAt, base?.at].filter((x) => typeof x === "string" && x).sort().at(-1) || null;
  const raisons = [];
  const changements = base ? contextChanges(base, current, targetHistory) : [];
  if (!base && !revu) raisons.push("jamais_date");
  if (changements.length) raisons.push("changements");
  const age = revu ? daysBetween(revu.slice(0, 10), today) : null;
  if (age != null && age >= CONTEXT_STALE_DAYS) raisons.push("30_jours");
  if (!raisons.length) return null;
  // Phrase courte : la liste est dans `changements` (pas de doublon, les lectures gardées par
  // JEFFREY sont comptées au caractère).
  const parts = [];
  if (raisons.includes("jamais_date")) parts.push("Le contexte du coach n'a jamais été revu depuis que PROTOCOLE note sa date");
  else if (raisons.includes("30_jours")) parts.push(`Le contexte du coach n'a pas été revu depuis ${age} jours (${revu.slice(0, 10)})`);
  if (changements.length) {
    const n = `${changements.length} changement${changements.length > 1 ? "s" : ""} dans PROTOCOLE`;
    parts.push(raisons.includes("30_jours") ? `, et ${n} depuis` : `${n} depuis la dernière revue du contexte du coach (${revu.slice(0, 10)}) : voir « changements »`);
  }
  return {
    empreinte, modifie_le: showStamp(profileAt), revu_le: showStamp(revu), raisons, changements,
    phrase: `${parts.join("")}.`,
  };
}

// --- Carnet de bord alimenté par JEFFREY (lot 4, voie A) -------------------------------------------

/**
 * Contrôle d'un versement `verser { date, echanges }` avant l'appel à l'IA.
 * `verse` = { derniere, dates: { AAAA-MM-JJ: horodatage } } (clé jeffreyVerse).
 * → { ok: true, date, echanges } ou { ok: false, code, raison }.
 */
export function checkVerse(args, { today, verse }) {
  const date = validDate(args?.date);
  if (!date || date > today || date < shiftDateKey(today, -(VERSE_MAX_AGE_DAYS - 1))) {
    return { ok: false, code: "date_invalide", raison: `« date » doit être un jour des ${VERSE_MAX_AGE_DAYS} derniers jours (AAAA-MM-JJ), aujourd'hui compris` };
  }
  if (verse?.dates?.[date]) return { ok: false, code: "deja_verse", raison: `les échanges du ${date} sont déjà dans le carnet : un seul versement par jour` };
  if (verse?.derniere && date < verse.derniere) return { ok: false, code: "trop_ancien", raison: `le carnet tient déjà compte du ${verse.derniere}, plus récent : un jour plus ancien n'est plus versé` };
  const echanges = typeof args?.echanges === "string" ? args.echanges.replace(/\r\n?/g, "\n").trim() : "";
  if (!echanges) return { ok: false, code: "texte_vide", raison: "aucun échange à verser (« echanges » vide)" };
  if (echanges.length > VERSE_MAX_CHARS) return { ok: false, code: "texte_trop_long", raison: `${echanges.length} caractères, ${VERSE_MAX_CHARS} au plus : gardez les échanges sport et santé les plus utiles` };
  return { ok: true, date, echanges };
}

/** Marqueur après un versement réussi (les 30 dernières dates gardées). */
export function markVerse(verse, date, stamp) {
  const dates = { ...(verse?.dates || {}), [date]: stamp };
  const kept = Object.keys(dates).sort().slice(-30);
  return { derniere: [verse?.derniere, date].filter(Boolean).sort().at(-1), dates: Object.fromEntries(kept.map((d) => [d, dates[d]])) };
}

const VERSE_ROLE = "Vous tenez le CARNET DE BORD du coach de PROTOCOLE, l'application de suivi de Monsieur (Yoann) : sport, nutrition, récupération. C'est la mémoire du coach d'un jour sur l'autre ; Jeffrey, son majordome, le relit à chaque conversation. Ce n'est pas un avis médical.";

/**
 * Requête de mise à jour du carnet à partir d'échanges de l'appli JEFFREY (`verser`). Mêmes faits
 * que la conversation de Jeffrey dans PROTOCOLE (jeffreyDataBlock, carnet actuel compris) et même
 * consigne de carnet que la mémoire de la veille (withMemory) ; pas de réponse à Monsieur.
 * `changements` : liste du signal « contexte à revoir » (peut être vide).
 * → { system, messages }.
 */
export function buildVerseRequest({ facts, allowed, date, echanges, changements = [] }) {
  const system = [{ type: "text", text: `${VERSE_ROLE}\n\nCONTEXTE DU COACH (contraintes permanentes) : ${facts.system}\n\n${jeffreyDataBlock({ facts, allowed })}` }];
  const chg = changements.length
    ? ` Changements faits dans PROTOCOLE depuis la dernière revue du contexte du coach (à la main ou automatiquement, comme le palier du samedi) : ${changements.map((c) => c.phrase).join(" ; ")}. Notez ceux qui comptent pour la suite.`
    : "";
  const text = `(Demande de l'application : voici les échanges sport et santé du ${date} entre Monsieur et Jeffrey, dans l'appli JEFFREY. Retenez-en l'essentiel dans le CARNET DE BORD : un état, réécrit en entier, élagué de ce qui est résolu ou périmé, ${CARNET_MAX_CHARS} caractères au plus : progression chiffrée, ce que vous avez demandé et si c'est appliqué, ce que Monsieur a confié, points de vigilance. Gardez ce que le carnet actuel contient encore de vrai.${chg} Écrivez seulement le nouveau carnet, sans titre, sans réponse à Monsieur, sans commentaire autour.)\n${echanges}`;
  return { system, messages: [{ role: "user", content: [{ type: "text", text }] }] };
}

/** Carnet lu dans la réponse de l'IA (marqueur éventuel retiré, plafond dur), ou null si vide. */
export function readVerseReply(raw) {
  let t = String(raw ?? "").trim();
  const i = t.indexOf(CARNET_MARK);
  if (i >= 0) t = t.slice(i + CARNET_MARK.length).trim();
  if (!t) return null;
  return capCarnet(t) || null;
}
