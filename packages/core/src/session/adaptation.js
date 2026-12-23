// Séance adaptée aux douleurs du matin (23/12/2026, docs/douleurs/2026-12-23-cadre.md).
//
// Appliquée UNE fois, à la création du brouillon, par les deux chemins : le carnet (MuscuLogger) et
// la séance démarrée par JEFFREY (voiceSession.newSessionDraft). Le résultat vit dans le brouillon :
// - exercice adapté : `adapte: { zones, action, raison, prevu }` (`prevu` = l'exercice du gabarit,
//   remis tel quel si Yoann refuse) ;
// - `conseil` : exercice inchangé, simple consigne ;
// - brouillon : `adaptation: { zones, retires: [{ nom, raison, at, avant, prevu }], notes }`
//   (`at` : rang d'origine ; `avant` : exercices qui le précédaient, pour le remettre à sa place).
// Enregistré (`trainingLog`) : `adapte: ["dos"]` sur l'exercice et `adapte: { zones, retires: [noms] }`
// sur la séance. Un exercice adapté ne compte ni dans la tendance, ni dans le plateau, ni dans la
// force, et n'est pas proposé comme « dernière fois » d'une séance normale (training.js, perf.js).
//
// Plusieurs zones : le plus prudent gagne, exercice par exercice (retirer > remplacer > moins de
// séries > rien). Un remplaçant refusé par une autre zone n'est pas proposé.

import { TEMPLATES } from "./templates.js";
import { catalogEntry } from "./exoCatalog.js";
import { buildExercises, makeExercise, makeAddedExercise } from "./engine.js";
import { seriesTarget } from "./perf.js";
import { PAIN_RULES, PAIN_LIGHT, PAIN_CARE, CARE_NOTE, CARE_MAX, painState, activeZones, painTags, painWords, avoidReason, sessionNotes, zoneShort, levelWord } from "../douleurs.js";

const defOf = (nom) => catalogEntry(nom)?.ex ?? null;

/** Règles des zones actives qui visent cet exercice : [{ zone, niveau, ...règle }]. */
function rulesFor(e, zones) {
  const tags = painTags(e);
  return zones.flatMap(({ zone, niveau }) => tags
    .map((t) => PAIN_RULES[zone]?.[niveau]?.[t])
    .filter(Boolean)
    .map((r) => ({ zone, niveau, ...r })));
}

const uniq = (list) => [...new Set(list)];
const zoneWords = ({ zone, niveau }) => (niveau === "reprise" ? `${zoneShort(zone)}, reprise` : `${zoneShort(zone)} ${levelWord(niveau)}`);
const cap = (t) => t[0].toUpperCase() + t.slice(1);
/** « Dos fort : pas de barre sur le dos. Moins de volume. » : chaque zone nommée une seule fois. */
const reasonOf = (rules) => uniq(rules.map(zoneWords)).map((z) => {
  const why = uniq(rules.filter((r) => zoneWords(r) === z).map((r) => r.pourquoi));
  return `${z} : ${why.map((t, i) => `${i ? cap(t) : t}.`).join(" ")}`;
}).join(" ");

/** Décision pour une définition d'exercice `def` prévue en `planned` séries. `names` : exercices déjà
 *  dans la séance ; `cap` : plafond du superset. Les baisses de séries de plusieurs zones ne
 *  s'additionnent pas : la plus forte suffit.
 *  → { action: "retirer" | "remplacer" | "alleger" | "renforcer" | "garder", nom?, count?, zones?, raison?, conseil? }. */
export function decide(def, planned, zones, { names = new Set(), cap = planned } = {}) {
  const rules = rulesFor(def, zones);
  const out = rules.filter((r) => r.retirer);
  if (out.length) return { action: "retirer", zones: uniq(out.map((r) => r.zone)), raison: reasonOf(out) };
  const isCut = (r) => r.moins || r.max;
  const cut = (list) => Math.max(1, Math.min(cap, ...list.map((r) => Math.min(planned - (r.moins || 0), r.max ?? Infinity))));
  const tipsOf = (list) => { const t = uniq(list.map((r) => r.conseil).filter(Boolean)); return t.length ? { conseil: t.join(" ") } : {}; };
  const swaps = rules.filter((r) => r.par);
  if (swaps.length) {
    for (const r of swaps) {
      const rep = defOf(r.par);
      const own = rep ? rulesFor(rep, zones) : [];
      if (!rep || own.some((x) => x.par || x.retirer)) continue; // refusé par une autre zone
      if (names.has(r.par)) return { action: "retirer", zones: [r.zone], raison: `${zoneWords(r)} : ${r.par} est déjà dans la séance.` };
      const cuts = own.filter(isCut);
      return { action: "remplacer", nom: r.par, count: cut(cuts), zones: uniq([r.zone, ...cuts.map((x) => x.zone)]), raison: reasonOf([r, ...cuts]), ...tipsOf(own) };
    }
    return { action: "retirer", zones: uniq(swaps.map((r) => r.zone)), raison: reasonOf(swaps) };
  }
  const cuts = rules.filter(isCut);
  const n = cut(cuts);
  if (cuts.length && n < planned) return { action: "alleger", count: n, zones: uniq(cuts.map((r) => r.zone)), raison: reasonOf(cuts), ...tipsOf(rules) };
  const more = rules.filter((r) => r.plus);
  // Une autre zone a une règle sur cet exercice, même une simple consigne : pas de série en plus.
  if (more.length === rules.length && more.length) return { action: "renforcer", count: planned + Math.max(...more.map((r) => r.plus)), zones: uniq(more.map((r) => r.zone)), raison: reasonOf(more), ...tipsOf(rules) };
  return { action: "garder", ...tipsOf(rules) };
}

/** Durée d'un exercice, estimée en secondes (3 s par répétition, repos compris) : sert seulement à
 *  comparer deux versions de la même séance Mobilité. */
const seconds = (e) => {
  const work = seriesTarget(e.target, e.mode) * (e.mode === "temps" ? 1 : 3) * (/^par côté/.test(e.consigne || "") ? 2 : 1);
  return e.series.length * (work + (e.rest || 0));
};
export const sessionSeconds = (exos) => exos.reduce((n, e) => n + seconds(e), 0);
const SAME_LENGTH = 60; // écart toléré, en secondes

/** Séance Mobilité : la zone douloureuse y gagne un exercice utile, à durée égale (`PAIN_LIGHT`). */
function helpInLight(exos, out, zones, retires, ctx) {
  let next = out;
  for (const z of zones) {
    const help = PAIN_LIGHT[z.zone];
    if (!help || z.niveau === "reprise") continue;
    if (help.ajoute && !next.some((e) => e.nom === help.ajoute)) {
      const made = { ...makeAddedExercise(catalogEntry(help.ajoute), ctx), zone: help.zone, soin: z.zone, conseil: help.conseil };
      // Dans son bloc du corps ; bloc vidé par les retraits : à la place du premier exercice retiré.
      const order = exos.map((e) => e.nom);
      const from = exos.findIndex((e) => e.zone === help.zone);
      const i = next.findIndex((e) => order.indexOf(e.nom) >= from);
      next = i < 0 ? [...next, made] : [...next.slice(0, i), made, ...next.slice(i)];
      for (const nom of help.place) {
        if (sessionSeconds(next) <= sessionSeconds(exos) + SAME_LENGTH) break;
        const e = next.find((x) => x.nom === nom);
        if (!e) continue;
        const at = exos.findIndex((x) => x.nom === nom);
        retires.push({ nom, raison: reasonOf([{ ...z, pourquoi: help.pourquoi }]), zones: [z.zone], at, avant: namesBefore(exos, at), prevu: exos[at] });
        next = next.filter((x) => x !== e);
      }
    }
    const lead = help.premier && next.find((e) => e.nom === help.premier);
    if (lead) {
      const at = exos.findIndex((x) => x.nom === lead.nom);
      next = [{ ...lead, opt: false, adapte: { zones: [z.zone], action: "avancer", raison: reasonOf([{ ...z, pourquoi: help.pourquoi }]), at, avant: namesBefore(exos, at), prevu: exos[at] } }, ...next.filter((x) => x !== lead)];
    }
  }
  return next;
}

const namesBefore = (exos, at) => exos.slice(0, at).map((e) => e.nom);
const seriesPerSide = (e) => (e.perLeg ? e.series.filter((s) => s.leg === "G").length : e.series.length);

/** Applique les douleurs à une liste d'exercices neuve. → { exos, adaptation | null }. */
export function adaptExercises(exos, { type, state, training = [], hsrWeek }) {
  const zones = activeZones(state);
  if (!zones.length) return { exos, adaptation: null };
  const template = TEMPLATES[type];
  const ctx = { training, hsrWeek, adapted: true };
  const names = new Set(exos.map((e) => e.nom));
  const finalCount = new Map(); // nom du gabarit → séries après adaptation (superset)
  const retires = [];
  let out = [];
  exos.forEach((e, at) => {
    const def = template.exos.find((x) => x.n === e.nom);
    if (!def) { out.push(e); return; }
    const planned = seriesPerSide(e);
    // Superset : autant de séries que le partenaire, même adapté (règle du 09/10/2026).
    const count = def.supersetAvec && finalCount.has(def.supersetAvec) ? Math.min(planned, finalCount.get(def.supersetAvec)) : planned;
    const d = decide(def, planned, zones, { names, cap: count });
    if (d.action === "retirer") { retires.push({ nom: e.nom, raison: d.raison, zones: d.zones, at, avant: namesBefore(exos, at), prevu: e }); return; }
    if (d.action === "remplacer") {
      const rep = defOf(d.nom);
      // Le remplaçant garde SA prescription (reps, repos) : 4 × 4-6 est celle du squat, trop lourde ici.
      // Une tenue garde son nombre de séries à elle (5 × 30 s).
      const n = rep.mode === "temps" ? rep.s : d.count;
      const made = makeExercise(rep, null, { ...ctx, nSeries: n });
      // Jamais fait : pas de charge par défaut proposée un jour de douleur, Yoann choisit.
      const blank = !made.last ? { def: undefined, series: made.series.map((s) => ({ ...s, poids: "" })) } : {};
      out.push({ ...made, ...blank, origine: e.nom, adapte: { zones: d.zones, action: "remplacer", raison: d.raison, prevu: e }, ...(d.conseil ? { conseil: d.conseil } : {}) });
      names.add(d.nom);
      finalCount.set(e.nom, n);
      return;
    }
    const n = d.action === "alleger" ? d.count : count;
    finalCount.set(e.nom, n);
    if (n < planned) {
      const zonesOf = d.zones ?? zones.map((z) => z.zone);
      const raison = d.raison ?? `Autant de séries que ${def.supersetAvec}.`;
      out.push({ ...makeExercise(def, template, { ...ctx, nSeries: n }), adapte: { zones: zonesOf, action: "alleger", raison, prevu: e }, ...(d.conseil ? { conseil: d.conseil } : {}) });
      return;
    }
    if (d.action === "renforcer") {
      out.push({ ...makeExercise(def, template, { ...ctx, nSeries: d.count }), adapte: { zones: d.zones, action: "renforcer", raison: d.raison, prevu: e }, ...(d.conseil ? { conseil: d.conseil } : {}) });
      return;
    }
    out.push(d.conseil ? { ...e, conseil: d.conseil } : e);
  });
  if (template.light) {
    out = helpInLight(exos, out, zones, retires, ctx);
    retires.sort((a, b) => a.at - b.at);
  }

  // Soins en option : deux exercices au plus, un par zone à tour de rôle, la plus douloureuse d'abord.
  // Le soin d'Achille ne s'ajoute pas à une séance qui travaille déjà les mollets.
  if (!template.light && !template.withMeta) {
    const painful = zones.filter((z) => z.niveau !== "reprise");
    const inSession = new Set(out.map((e) => e.nom));
    const calves = out.some((e) => e.groupe === "mollets");
    const picks = [];
    for (let i = 0; i < CARE_MAX; i++) for (const { zone } of painful) {
      const nom = PAIN_CARE[zone][i];
      if (nom && !inSession.has(nom) && !(zone === "achille" && calves)) picks.push({ zone, nom });
    }
    picks.slice(0, CARE_MAX).forEach(({ zone, nom }) => {
      const { zone: _bodyZone, ...made } = makeAddedExercise(catalogEntry(nom), { training, hsrWeek });
      out.push({ ...made, opt: true, soin: zone, conseil: CARE_NOTE[zone] });
    });
  }
  const notes = [avoidReason(state, type), ...sessionNotes(state, type)].filter(Boolean);
  const changed = retires.length || notes.length || out.some((e) => e.adapte || e.conseil || e.soin);
  return { exos: out, adaptation: changed ? { zones: zones.map(({ zone, niveau }) => ({ zone, niveau })), mots: painWords(state), retires, notes } : null };
}

/**
 * Exercices d'une séance à l'ouverture, adaptés si la séance est neuve. `painLog` absent : même
 * résultat qu'avant. Une séance rouverte en modification n'est jamais réadaptée : elle garde ce qui a
 * été fait, et ses exercices retirés restent retirés.
 */
export function buildSession({ type, training = [], hsrWeek, initial, painLog, date }) {
  const exos = buildExercises({ type, training, hsrWeek, initial });
  if (initial) {
    const a = initial.adapte;
    return { exos, adaptation: a ? { zones: (a.zones || []).map((zone) => ({ zone })), mots: "", retires: (a.retires || []).map((nom) => ({ nom })), notes: [], enregistree: true } : null };
  }
  if (!painLog?.length || !date) return { exos, adaptation: null };
  return adaptExercises(exos, { type, state: painState(painLog, date, { training }), training, hsrWeek });
}

/* ---- Refus : l'adaptation est une proposition ---- */

const untouched = (e) => !e.series.some((s) => s.fait);
/** Peut-on encore revenir à l'exercice prévu ? (rien de coché, séance neuve) */
export const canRestore = (e) => !!e?.adapte?.prevu && untouched(e);

const plannedName = (e) => e.adapte?.prevu?.nom ?? e.origine ?? e.nom;
/** Remet `e` juste après le dernier exercice qui le précédait à l'origine, quoi qu'on ait refusé avant. */
function putBack(list, avant, e) {
  const before = new Set(avant);
  const i = list.findLastIndex((x) => x.adapte?.action !== "avancer" && before.has(plannedName(x))) + 1;
  return [...list.slice(0, i), e, ...list.slice(i)];
}
/** Remet l'exercice prévu à la place de l'exercice adapté (à sa place d'origine s'il a été avancé). */
export function restoreExercise(exos, ei) {
  const e = exos[ei];
  if (!canRestore(e)) return exos;
  if (e.adapte.action !== "avancer") return exos.map((x, i) => (i === ei ? e.adapte.prevu : x));
  return putBack(exos.filter((_, i) => i !== ei), e.adapte.avant, e.adapte.prevu);
}

/** Remet un exercice retiré, à sa place d'origine. → { exos, adaptation }. */
export function restoreRemoved(exos, adaptation, nom) {
  const r = adaptation?.retires?.find((x) => x.nom === nom);
  if (!r?.prevu) return { exos, adaptation };
  return {
    exos: putBack(exos, r.avant, r.prevu),
    adaptation: { ...adaptation, retires: adaptation.retires.filter((x) => x !== r) },
  };
}

/** « Séance normale » : tout ce qui n'est pas commencé revient au gabarit, soins compris. */
export function restoreAll(exos, adaptation) {
  const moved = exos.filter((e) => canRestore(e) && e.adapte.action === "avancer");
  let next = { exos: exos.filter((e) => !moved.includes(e)).map((e) => (canRestore(e) ? e.adapte.prevu : e)).filter((e) => !(e.soin && untouched(e))), adaptation };
  [...(adaptation?.retires || []), ...moved.map((e) => e.adapte)].sort((a, b) => a.at - b.at).forEach((r) => {
    next = r.action === "avancer" ? { ...next, exos: putBack(next.exos, r.avant, r.prevu) } : restoreRemoved(next.exos, next.adaptation, r.nom);
  });
  return next;
}

/* ---- Résumé (Bord, montre, JEFFREY) ---- */

const setsWord = (n) => `${n} série${n > 1 ? "s" : ""}`;
/** Changements lisibles : [{ exercice, action, par?, raison }]. */
export function adaptationChanges(exos, adaptation) {
  if (!adaptation) return [];
  return [
    ...exos.filter((e) => e.adapte).map((e) => ({
      exercice: e.adapte.prevu?.nom ?? e.origine ?? e.nom, action: e.adapte.action,
      ...(e.adapte.action === "remplacer" ? { par: e.nom } : {}),
      series: seriesPerSide(e), raison: e.adapte.raison,
    })),
    // Soin ajouté d'office (Mobilité) ; les soins en option des autres séances ne sont pas annoncés.
    ...exos.filter((e) => e.soin && !e.opt).map((e) => ({ exercice: e.nom, action: "ajouter", series: seriesPerSide(e), raison: e.conseil })),
    ...adaptation.retires.map((r) => ({ exercice: r.nom, action: "retirer", raison: r.raison })),
  ];
}
export const changeWords = (c) => (c.action === "remplacer" ? `${c.par} à la place de ${c.exercice}`
  : c.action === "retirer" ? `sans ${c.exercice}`
  : c.action === "ajouter" ? `avec ${c.exercice}`
  : c.action === "avancer" ? `${c.exercice} en premier` : `${c.exercice} à ${setsWord(c.series)}`);

/** Ce que les douleurs changent à une séance proposée. → { mots, resume, changements, notes } ou null. */
export function previewAdaptation(type, state, { training = [], hsrWeek } = {}) {
  if (!activeZones(state).length) return null;
  const isLog = TEMPLATES[type]?.kind === "muscu";
  const { exos, adaptation } = isLog
    ? adaptExercises(buildExercises({ type, training, hsrWeek }), { type, state, training, hsrWeek })
    : { exos: [], adaptation: { retires: [] } };
  const changements = adaptationChanges(exos, adaptation);
  const notes = sessionNotes(state, type);
  if (!changements.length && !notes.length) return null;
  const mots = painWords(state) || "Reprise en douceur";
  return { mots, changements, notes, resume: [changements.length ? `Séance adaptée (${mots}) : ${changements.map(changeWords).join(", ")}.` : null, ...notes].filter(Boolean).join(" ") };
}
