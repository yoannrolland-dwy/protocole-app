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
// Soins (24/12/2026, soins.js) : environ 10 min ajoutées à la fin d'Upper, Lower et Full Body
// (`soin: zone` sur l'exercice, `adaptation.soins: { zones, minutes }`). Mobilité d'un matin de douleur :
// entièrement refaite (`adaptation.refaite` = nombre d'exercices, `normale` = la séance habituelle).
// Le genou ne passe ici que pour ses soins : aucune règle d'exercice ne le concerne.
//
// Plusieurs zones : le plus prudent gagne, exercice par exercice (retirer > remplacer > moins de
// séries > rien). Un remplaçant refusé par une autre zone n'est pas proposé.

import { TEMPLATES } from "./templates.js";
import { catalogEntry } from "./exoCatalog.js";
import { buildExercises, makeExercise } from "./engine.js";
import { careBlock, mobilityExercises, zonesText, careWords, PAIN_MINUTES } from "./soins.js";
import { isBasketPlanned } from "../dateUtils.js";
import { PAIN_RULES, painState, activeZones, painTags, painWords, painValue, avoidReason, sessionNotes, zoneShort } from "../douleurs.js";

const defOf = (nom) => catalogEntry(nom)?.ex ?? null;

/** Règles des zones actives qui visent cet exercice : [{ zone, niveau, ...règle }]. */
function rulesFor(e, zones) {
  const tags = painTags(e);
  return zones.flatMap(({ zone, niveau, note }) => tags
    .map((t) => PAIN_RULES[zone]?.[niveau]?.[t])
    .filter(Boolean)
    .map((r) => ({ zone, niveau, note, ...r })));
}

const uniq = (list) => [...new Set(list)];
const zoneWords = (z) => (z.niveau === "reprise" ? `${zoneShort(z.zone)}, reprise` : `${zoneShort(z.zone)} ${painValue(z)}`);
const cap = (t) => t[0].toUpperCase() + t.slice(1);
/** « Dos 8/10 : pas de barre sur le dos. Moins de volume. » : chaque zone nommée une seule fois. */
const reasonOf = (rules) => uniq(rules.map(zoneWords)).map((z) => {
  const why = uniq(rules.filter((r) => zoneWords(r) === z).map((r) => r.pourquoi));
  return `${z} : ${why.map((t, i) => `${i ? cap(t) : t}.`).join(" ")}`;
}).join(" ");

/** Décision pour une définition d'exercice `def` prévue en `planned` séries. `names` : exercices déjà
 *  dans la séance ; `cap` : plafond du superset. Les baisses de séries de plusieurs zones ne
 *  s'additionnent pas : la plus forte suffit.
 *  → { action: "retirer" | "remplacer" | "alleger" | "garder", nom?, count?, charge?, zones?, raison?, conseil? }. */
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
  if (cuts.length && n < planned) return { action: "alleger", count: n, ...(cuts.some((r) => r.charge) ? { charge: Math.min(...cuts.map((r) => r.charge ?? 1)) } : {}), zones: uniq(cuts.map((r) => r.zone)), raison: reasonOf(cuts), ...tipsOf(rules) };
  return { action: "garder", ...tipsOf(rules) };
}

const namesBefore = (exos, at) => exos.slice(0, at).map((e) => e.nom);
/** Séries à `part` de la charge de la dernière séance normale, arrondies à 2,5 kg. */
const lighter = (e, part) => ({ ...e, series: e.series.map((s) => (+s.poids > 0 ? { ...s, poids: Math.round((s.poids * part) / 2.5) * 2.5 } : s)) });
const seriesPerSide = (e) => (e.perLeg ? e.series.filter((s) => s.leg === "G").length : e.series.length);

/** Applique les douleurs à une liste d'exercices neuve. → { exos, adaptation | null }. */
export function adaptExercises(exos, { type, state, training = [], hsrWeek }) {
  const zones = activeZones(state);
  if (TEMPLATES[type].light) {
    const made = mobilityExercises(state, { training, hsrWeek });
    if (!made) return { exos, adaptation: null };
    return { exos: made.exos, adaptation: { zones: made.zones.map(({ zone, niveau }) => ({ zone, niveau })), mots: careWords(made.zones), retires: [],
      notes: [`${PAIN_MINUTES} minutes pour ${zonesText(made.zones)}, puis de la mobilité générale.`], refaite: made.exos.length, normale: exos } };
  }
  if (!zones.length && !state?.genou) return { exos, adaptation: null };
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
      // Reprise après un jour à 7 ou plus : part de la dernière séance NORMALE, pas d'une séance déjà allégée.
      const made = d.charge ? lighter(makeExercise(def, template, { training, hsrWeek, nSeries: n }), d.charge) : makeExercise(def, template, { ...ctx, nSeries: n });
      out.push({ ...made, adapte: { zones: zonesOf, action: "alleger", raison, prevu: e }, ...(d.conseil ? { conseil: d.conseil } : {}) });
      return;
    }
    out.push(d.conseil ? { ...e, conseil: d.conseil } : e);
  });
  // Soins : environ 10 minutes en plus, à la fin (soins.js).
  const care = careBlock(state, { type, training, hsrWeek, names: new Set(out.map((e) => e.nom)) });
  if (care) out = [...out, ...care.exos];
  const notes = [avoidReason(state, type), ...sessionNotes(state, type)].filter(Boolean);
  const changed = retires.length || notes.length || care || out.some((e) => e.adapte || e.conseil);
  return { exos: out, adaptation: changed ? { zones: zones.map(({ zone, niveau }) => ({ zone, niveau })), mots: [painWords(state), care?.zones.filter((z) => z.zone === "genou").map((z) => careWords([z]))[0]].filter(Boolean).join(", "), retires, notes,
    ...(care ? { soins: { zones: care.zones.map((z) => z.zone), minutes: care.minutes } } : {}) } : null };
}

/**
 * Exercices d'une séance à l'ouverture, adaptés si la séance est neuve. Ni `painLog` ni `knee` : même
 * résultat qu'avant. Une séance rouverte en modification n'est jamais réadaptée : elle garde ce qui a
 * été fait, et ses exercices retirés restent retirés.
 */
export function buildSession({ type, training = [], hsrWeek, initial, painLog, knee, basketSchedule, date }) {
  const exos = buildExercises({ type, training, hsrWeek, initial });
  if (initial) {
    const a = initial.adapte;
    return { exos, adaptation: a ? { zones: (a.zones || []).map((zone) => ({ zone })), mots: "", retires: (a.retires || []).map((nom) => ({ nom })), notes: [], enregistree: true, ...(a.refaite ? { refaite: a.refaite } : {}) } : null };
  }
  if ((!painLog?.length && !knee?.length) || !date) return { exos, adaptation: null };
  return adaptExercises(exos, { type, state: painState(painLog, date, { training, knee, basket: isBasketPlanned(basketSchedule, date) }), training, hsrWeek });
}

/* ---- Refus : l'adaptation est une proposition ---- */

const untouched = (e) => !e.series.some((s) => s.fait);
/** Peut-on encore revenir à l'exercice prévu ? (rien de coché, séance neuve) */
export const canRestore = (e) => !!e?.adapte?.prevu && untouched(e);

const plannedName = (e) => e.adapte?.prevu?.nom ?? e.origine ?? e.nom;
/** Remet `e` juste après le dernier exercice qui le précédait à l'origine, quoi qu'on ait refusé avant. */
function putBack(list, avant, e) {
  const before = new Set(avant);
  const i = list.findLastIndex((x) => !x.soin && before.has(plannedName(x))) + 1;
  return [...list.slice(0, i), e, ...list.slice(i)];
}
/** Remet l'exercice prévu à la place de l'exercice adapté. */
export const restoreExercise = (exos, ei) => (canRestore(exos[ei]) ? exos.map((x, i) => (i === ei ? x.adapte.prevu : x)) : exos);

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
  if (adaptation?.normale) {
    const started = exos.filter((e) => !untouched(e));
    const names = new Set(started.map((e) => e.nom));
    const { normale, ...rest } = adaptation;
    const next = [...started, ...normale.filter((e) => !names.has(e.nom))];
    return { exos: next, adaptation: started.length ? { ...rest, refaite: next.length, notes: [] } : null };
  }
  const { soins: _soins, ...rest } = adaptation || {};
  let next = { exos: exos.map((e) => (canRestore(e) ? e.adapte.prevu : e)).filter((e) => !(e.soin && untouched(e))), adaptation: adaptation ? rest : adaptation };
  [...(adaptation?.retires || [])].sort((a, b) => a.at - b.at).forEach((r) => { next = restoreRemoved(next.exos, next.adaptation, r.nom); });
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
    ...adaptation.retires.map((r) => ({ exercice: r.nom, action: "retirer", raison: r.raison })),
    ...(adaptation.refaite ? [{ exercice: "Mobilité", action: "refaire", zones: (adaptation.zones || []).map((z) => z.zone), minutes: PAIN_MINUTES }] : []),
    ...(adaptation.soins ? [{ exercice: "Soins", action: "soigner", ...adaptation.soins }] : []),
  ];
}
export const changeWords = (c) => (c.action === "remplacer" ? `${c.par} à la place de ${c.exercice}`
  : c.action === "retirer" ? `sans ${c.exercice}`
  : c.action === "refaire" ? `${c.minutes} minutes pour ${zonesText(c.zones.map((zone) => ({ zone })))}, puis de la mobilité générale`
  : c.action === "soigner" ? `environ ${c.minutes} minutes de soin pour ${zonesText(c.zones.map((zone) => ({ zone })))} en fin de séance` : `${c.exercice} à ${setsWord(c.series)}`);

/** Ce que les douleurs changent à une séance proposée. → { mots, resume, changements, notes } ou null. */
export function previewAdaptation(type, state, { training = [], hsrWeek } = {}) {
  if (!activeZones(state).length && !state?.genou) return null;
  const isLog = TEMPLATES[type]?.kind === "muscu";
  const { exos, adaptation } = isLog
    ? adaptExercises(buildExercises({ type, training, hsrWeek }), { type, state, training, hsrWeek })
    : { exos: [], adaptation: { retires: [] } };
  const changements = adaptationChanges(exos, adaptation);
  const notes = sessionNotes(state, type); // l'avis « déconseillé » est déjà dit par le recommandeur
  if (!changements.length && !notes.length) return null;
  const mots = adaptation?.mots || painWords(state) || "Reprise en douceur";
  return { mots, changements, notes, resume: [changements.length ? `Séance adaptée (${mots}) : ${changements.map(changeWords).join(", ")}.` : null, ...notes].filter(Boolean).join(" ") };
}
