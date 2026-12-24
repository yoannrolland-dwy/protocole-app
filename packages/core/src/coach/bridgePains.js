// Pont PROTOCOLE → JEFFREY : les quatre douleurs (24/12/2026). Contrat validé par Yoann :
// docs/suivi-jeffrey/2026-12-24-quatre-douleurs-voix.md. Le bas du dos, le tendon d'Achille et le coude
// se notent, se corrigent, se lisent et préviennent comme le genou ; les règles du genou ne changent pas
// (`noter_genou`, `corriger_genou`, `kneeHealthSignal`).
// - Une zone dont Monsieur n'a pas parlé n'est jamais écrite ni lue à 0 : « pas notée » (null).
// - Le matin, le genou se note en dernier : dit ou déjà noté, on ne demande pas le reste ; sinon PROTOCOLE
//   le demande une seule fois (`besoin: "reste"`), et le brief part même si Monsieur ne sait pas.
// - Alerte à 7 et plus pour ces trois zones : séances à éviter. Médecin, urgences et 15 : seulement à 9
//   et 10, pour les quatre zones (choix de Yoann, 24/12/2026 ; `alertWords`, douleurs.js).
//
// Module pur : il vérifie, décrit et met en forme ; l'écriture est `applyActionStored`.

import { ADAPT_ZONES, alertWords, byPain, consultAdvice, entryOf, isNoted, levelWord, zoneOf } from "../douleurs.js";
import { shiftDateKey, daysBetween } from "../dateUtils.js";

const KEYS = ADAPT_ZONES.map((z) => z.key);
const ALL = [...KEYS, "genou"]; // le genou en dernier, comme Yoann le note
const NAME = { dos: "le dos", achille: "le tendon d'Achille", coude: "le coude", genou: "le genou" };
const OF = { dos: "du dos", achille: "du tendon d'Achille", coude: "du coude", genou: "du genou" };
export const ALERT_NOTE = 7;

const fail = (raison, extra = {}) => ({ ok: false, raison, ...extra });
const list = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} et ${xs.at(-1)}` : xs.join(""));
/** Entier de 0 à 10, dit tel quel (4 ou « 4 ») ; sinon null. */
const noteIn = (v) => {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d{1,2}$/.test(v.trim()) ? Number(v) : NaN;
  return Number.isInteger(n) && n >= 0 && n <= 10 ? n : null;
};
const words = ({ niveau, note }) => (note != null ? `${note} sur 10` : levelWord(niveau));
const baseWords = (ok) => (ok ? "revenu à la base" : "pas revenu à la base");
const BASE_ASK = "demandez à Monsieur si la douleur du genou est revenue à son niveau de base sous 24 heures";

/* ---- Noter : `noter_douleurs` ---- */

/**
 * Vérifie et décrit les douleurs du jour. `ctx` = { today, painLog, knee, brief } ; `brief` : () => « a_faire »
 * si c'est le matin et que le brief du jour reste à faire (`briefAfterPains`), sinon null.
 * PROTOCOLE demande une chose à la fois, dans cet ordre : zones, note, reste, retour_base.
 */
export function checkPains(p, ctx) {
  const date = ctx.today;
  const row = entryOf(ctx.painLog, date);
  const knee = (ctx.knee || []).find((k) => k.date === date && k.pain != null) || null;
  const noted = (k) => (k === "genou" ? !!knee : isNoted(row, k));
  const unknown = Object.keys(p).find((k) => ![...ALL, "retour_base", "rien", "reste", "jour"].includes(k));
  if (unknown) return fail(`zone inconnue : ${unknown} (${ALL.join(", ")})`, { besoin: "zones" });

  const said = ALL.filter((k) => p[k] != null);
  const bad = said.filter((k) => noteIn(p[k]) == null);
  if (bad.length) return fail(`demandez à Monsieur une note entière de 0 à 10 pour ${list(bad.map((k) => NAME[k]))}`, { besoin: "note", zones: bad });
  const notes = Object.fromEntries(said.map((k) => [k, noteIn(p[k])]));
  if (p.rien === true) {
    if (said.some((k) => notes[k] > 0)) return fail("« rien ne fait mal » et une douleur dans la même demande : demandez à Monsieur où il a mal", { besoin: "zones" });
    for (const k of ALL) notes[k] = 0;
  } else {
    const missing = ALL.filter((k) => !(k in notes) && !noted(k));
    // « Le reste, ça va » seul : compris si une zone est déjà notée aujourd'hui.
    if (!said.length && !(p.reste === "rien" && missing.length < ALL.length)) {
      return fail("demandez à Monsieur où il a mal, et combien de 0 à 10", { besoin: "zones" });
    }
    if (p.reste != null && p.reste !== "rien" && p.reste !== "inconnu") return fail("« reste » se dit rien ou inconnu", { besoin: "reste", zones: missing });
    if (p.reste == null && missing.includes("genou") && ctx.brief?.() === "a_faire") {
      return fail(`demandez à Monsieur, une seule fois, pour ${list(missing.map((k) => NAME[k]))}`, { besoin: "reste", zones: missing });
    }
    if (p.reste === "rien") for (const k of missing) notes[k] = 0;
    if (!Object.keys(notes).length) return fail("rien à noter : les quatre zones le sont déjà aujourd'hui");
  }
  let base = null;
  if ("genou" in notes) {
    base = notes.genou === 0 ? true : typeof p.retour_base === "boolean" ? p.retour_base : null;
    if (base == null) return fail(BASE_ASK, { besoin: "retour_base" });
  }

  const now = ALL.filter((k) => k in notes);
  const old = (k) => (k === "genou" ? { note: knee?.pain ?? null } : zoneOf(row, k));
  const instead = now.filter((k) => noted(k) && old(k).note !== notes[k]).map((k) => (now.length > 1 ? `${words(old(k))} pour ${NAME[k]}` : words(old(k))));
  const left = ALL.filter((k) => !(k in notes) && !noted(k));
  const what = p.rien === true ? "que rien ne fait mal (dos, tendon d'Achille, coude et genou à 0 sur 10)"
    : list(now.map((k) => `${NAME[k]} à ${notes[k]} sur 10${k === "genou" ? ` (${baseWords(base)})` : ""}`));
  const { genou, ...zones } = notes;
  return {
    ok: true,
    act: { kind: "douleurs", date, notes: zones, genou: genou == null ? null : { pain: genou, baseline: base }, ...(p.rien === true ? { rien: true } : {}) },
    resume: `Noter ${what} aujourd'hui${instead.length ? `, à la place de ${list(instead)}` : ""}${left.length ? ` ; pas noté : ${list(left.map((k) => NAME[k]))}` : ""}`,
  };
}

/** Phrase de ce qui a été noté. */
export function painsDone(act) {
  if (act.rien) return "Noté : rien ne fait mal, les quatre zones à 0 sur 10";
  const parts = KEYS.filter((k) => k in act.notes).map((k) => `${NAME[k]} à ${act.notes[k]} sur 10`);
  if (act.genou) parts.push(`le genou à ${act.genou.pain} sur 10 (${baseWords(act.genou.baseline)})`);
  return `Noté : ${list(parts)}`;
}

/** L'alarme dite par JEFFREY : une zone, genou compris, notée 9 ou 10 aujourd'hui ; sinon null. */
export function signsOf(act, today) {
  if (act.date !== today) return null;
  if (act.kind === "douleurs") return alertWords({ ...act.notes, genou: act.genou?.pain });
  if (act.kind === "douleur_modif") return alertWords({ [act.zone]: act.note });
  return act.kind === "genou" ? alertWords({ genou: act.pain }) : null;
}

/* ---- Corriger ou effacer : `corriger_douleur` ---- */

/** `date` : jour déjà vérifié (editDay) ; `day` : « d'hier », « du lundi 23 novembre » (dayWords). */
export function checkPainEdit(p, ctx, date, day) {
  const zone = p?.zone;
  if (zone === "genou") return fail("le genou se corrige avec corriger_genou");
  if (!KEYS.includes(zone)) return fail(`demandez à Monsieur quelle zone corriger : ${list(KEYS.map((k) => NAME[k]))}`, { besoin: "zones" });
  const when = day.replace(/^d'/, "").replace(/^du /, "le ");
  const row = entryOf(ctx.painLog, date);
  const cur = isNoted(row, zone) ? zoneOf(row, zone) : null;
  if (p.effacer === true) {
    if (!cur) return fail(`aucune douleur ${OF[zone]} notée ${when}`);
    return { ok: true, act: { kind: "douleur_efface", date, zone }, resume: `Effacer la douleur ${OF[zone]} ${when}, ${words(cur)}` };
  }
  const note = noteIn(p.douleur);
  if (note == null) return fail(`demandez à Monsieur une note entière de 0 à 10 pour ${NAME[zone]}`, { besoin: "note", zones: [zone] });
  if (cur?.note === note) return fail(`rien ne change : ${NAME[zone]} à ${note} sur 10 ${when}`);
  return { ok: true, act: { kind: "douleur_modif", date, zone, note },
    resume: cur ? `Corriger ${NAME[zone]} ${when} : ${note} sur 10, au lieu de ${words(cur)}` : `Noter ${NAME[zone]} à ${note} sur 10 ${when}` };
}

/* ---- Lire : `douleurs_zones` ---- */

/** Une zone un jour : { note }, { mot } (matin d'avant les chiffres) ou null (pas noté). */
export function painReading(log, date, zone) {
  const row = entryOf(log, date);
  if (!isNoted(row, zone)) return null;
  const { niveau, note } = zoneOf(row, zone);
  return note != null ? { note } : { mot: levelWord(niveau) };
}
/** Les trois zones un jour (sujet `jour`). */
export const painDay = (log, date) => Object.fromEntries(KEYS.map((k) => [k, painReading(log, date, k)]));
/** Ligne d'un jour dans `periode` : seulement les zones notées ce jour-là. */
export function painRow(log, date) {
  const out = {};
  for (const k of KEYS) {
    const r = painReading(log, date, k);
    if (r) out[r.mot ? `${k}_mot` : k] = r.mot ?? r.note;
  }
  return out;
}

const round1 = (x) => Math.round(x * 10) / 10;
/** Champ `douleurs_zones` : toujours les notes écrites ce jour-là, jamais celle reportée de la veille. */
export function painZones(log, today) {
  const out = {};
  for (const zone of KEYS) {
    const notes = (log || [])
      .map((e) => ({ date: e?.date, k: e?.date ? daysBetween(e.date, today) : -1, note: isNoted(e, zone) ? zoneOf(e, zone).note : null }))
      .filter((e) => e.k >= 0 && e.k < 14 && e.note != null)
      .sort((a, b) => a.k - b.k);
    const avg = (xs) => (xs.length ? round1(xs.reduce((s, e) => s + e.note, 0) / xs.length) : null);
    out[zone] = {
      aujourdhui: painReading(log, today, zone),
      hier: painReading(log, shiftDateKey(today, -1), zone),
      resume: notes.length ? {
        derniere_note: notes[0].note, derniere_date: notes[0].date,
        moy_7j: avg(notes.filter((e) => e.k < 7)), moy_7j_precedents: avg(notes.filter((e) => e.k >= 7)),
        jours_7_ou_plus_14j: notes.filter((e) => e.note >= ALERT_NOTE).length,
      } : null,
    };
  }
  const consult = consultAdvice(log, today).map((c) => c.texte);
  return { ...out, ...(consult.length ? { a_consulter: consult } : {}) };
}

/* ---- Prévenir : diffusion PROTOCOLE_SANTE, une par zone ---- */

const avoidOf = (day) => (day?.avoid || []).map((a) => ({ type: a.type, raison: a.reason }));

/**
 * Signaux à envoyer après une écriture du bilan (`before` → `after`), la zone la plus douloureuse d'abord.
 * Une zone prévient si sa note est nouvelle ou changée, à 7 ou plus, si c'est sa plus récente, et si elle
 * compte encore : aujourd'hui ou hier (une note agit un seul jour de plus). `nextSession` : () => nextSessions
 * calculé avec le nouveau bilan, appelé seulement s'il y a lieu. `brief` : () => « a_faire » ou null, comme
 * `kneeHealthSignal`.
 */
export function painHealthSignals({ before, after, today, heure, nextSession, brief = null }) {
  const hits = [];
  for (const zone of KEYS) {
    const last = (after || []).filter((e) => isNoted(e, zone)).reduce((m, e) => (!m || e.date > m.date ? e : m), null);
    if (!last || last.date > today || daysBetween(last.date, today) > 1) continue;
    const { niveau, note } = zoneOf(last, zone);
    const prev = zoneOf(entryOf(before, last.date), zone).note;
    if (note == null || note < ALERT_NOTE || prev === note) continue;
    hits.push({ zone, niveau, note, date: last.date, prev });
  }
  if (!hits.length) return [];
  const ns = nextSession ? nextSession() : null;
  const briefDuJour = brief ? brief() : null;
  const top = ns?.today?.suggestions?.[0];
  return hits.sort(byPain).map(({ zone, note, date, prev }) => ({
    date, heure: heure ?? null, zone,
    douleur: note, douleur_precedente_du_jour: prev,
    etat: "rouge", raison: `douleur ${note}/10`,
    consequence: {
      aujourdhui: { date: today, a_eviter: avoidOf(ns?.today), ...(top?.adaptation ? { adaptation: { type: top.type, phrase: top.adaptation.resume } } : {}) },
      demain: { date: ns?.tomorrow?.date ?? shiftDateKey(today, 1), a_eviter: avoidOf(ns?.tomorrow) },
    },
    ...(briefDuJour ? { brief_du_jour: briefDuJour } : {}),
  }));
}
