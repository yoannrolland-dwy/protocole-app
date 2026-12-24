// Moteur de séance (chantier G4, étape C1, 05/11/2026) : la logique du carnet de musculation,
// sortie de `MuscuLogger.jsx` à l'identique, sans React ni stockage, pour que l'écran et (plus
// tard, C2/C3) l'appli JEFFREY travaillent sur la même séance. Aucun changement de comportement :
// chaque fonction est la copie de ce que faisait le composant (même ordre, mêmes valeurs par
// défaut), vérifiée par captures avant/après du carnet.
//
// Un exercice du carnet : { nom, mode ("temps" = secondes), perLeg, opt, rest (s), target, scheme,
// consigne, def, last, groupe, mouvement, materiel, tendon, famille, rir, origine?, added?,
// series: [{ poids, val, fait, leg }] }. Les champs de saisie gardent des chaînes vides tant que
// rien n'est tapé (« "" » = vide, pas 0).

import { TEMPLATES, DEFAULT_WEIGHTS, hsrForWeek, hsrParse, exoSeriesCount } from "./templates.js";
import { lastPerf, lastExerciseSets, seriesTarget } from "./perf.js";
import { EXERCISE_LIBRARY } from "./exercises.js";
import { catalogEntry } from "./exoCatalog.js";
import { round } from "../dateUtils.js";
import { beats } from "../training.js";

const hsrReps = (hsrWeek) => hsrParse(hsrForWeek(hsrWeek).scheme).reps;

/** Séries préremplies : la même série de la dernière séance, sinon la dernière perf, sinon le
 *  poids par défaut ; reps = médiane de la fourchette cible, durée = sa borne haute. */
function prefill({ training, nom, target, perLeg, nSeries, mode, adapted = false, soin = false }) {
  const last = lastPerf(training, nom, { adapted, soin });
  const lastSets = lastExerciseSets(training, nom, { adapted, soin });
  const def = soin ? undefined : DEFAULT_WEIGHTS[nom]; // soin jamais fait : Yoann choisit, léger
  const medVal = seriesTarget(target, mode); // durée : borne haute (planche 60 s, 11/11/2026)
  const mk = (leg, k) => {
    const pool = lastSets ? (leg == null ? lastSets : lastSets.filter((s) => s.leg === leg)) : null;
    const prev = pool?.[k] || null;
    return { poids: prev?.poids ?? last?.poids ?? def ?? "", val: prev?.val ?? (medVal === "" ? "" : medVal), fait: false, leg };
  };
  const series = perLeg
    ? [...Array(nSeries)].map((_, k) => mk("G", k)).concat([...Array(nSeries)].map((_, k) => mk("D", k)))
    : [...Array(nSeries)].map((_, k) => mk(null, k));
  return { last, def, series };
}

/** Exercice neuf. `tpl` : gabarit qui le prescrit (séries d'un HSR ou d'un superset), null pour
 *  une variante de la bibliothèque. `nSeries`, `adapted` : séance adaptée à une douleur (adaptation.js) ;
 *  `soin` : exercice de soin (soins.js). */
export function makeExercise(ex, tpl, { training = [], hsrWeek, nSeries = exoSeriesCount(tpl, ex, hsrWeek), adapted = false, soin = false } = {}) {
  const target = ex.hsr ? `${hsrReps(hsrWeek)}` : ex.r;
  const { last, def, series } = prefill({ training, nom: ex.n, target, perLeg: ex.perLeg, nSeries, mode: ex.mode, adapted, soin });
  return { nom: ex.n, mode: ex.mode, perLeg: !!ex.perLeg, opt: !!ex.opt, rest: ex.rest,
    target, scheme: ex.hsr ? hsrForWeek(hsrWeek).scheme : `${nSeries} × ${ex.r}`, consigne: ex.c, def, last,
    groupe: ex.groupe, mouvement: ex.mouvement, materiel: ex.materiel, tendon: ex.tendon, famille: ex.famille, zone: ex.zone, alerte: ex.alerte, rir: null, series };
}

/** Exercice ajouté en cours de séance (31/10/2026) : prescription de sa définition d'origine.
 *  `c` : entrée du catalogue (`catalogEntry`). */
export const makeAddedExercise = (c, ctx) => ({ ...makeExercise(c.ex, c.type ? TEMPLATES[c.type] : null, ctx), opt: false, added: true });

/** Exercice adapté à une douleur, rouvert en modification : prescription du remplaçant (pas celle du
 *  gabarit), séries enregistrées, marque gardée. */
function reopenAdapted(saved, ex, template, ctx) {
  const lib = saved.nom !== ex.n ? catalogEntry(saved.nom)?.ex : null;
  const nSeries = saved.perLeg ? saved.series.filter((s) => s.leg === "G").length : saved.series.length;
  return { ...makeExercise(lib ?? ex, lib ? null : template, { ...ctx, nSeries }), nom: saved.nom, mode: saved.mode ?? ex.mode, perLeg: !!saved.perLeg,
    origine: saved.nom !== ex.n ? ex.n : undefined, adapte: { zones: saved.adapte }, rir: saved.rir ?? null,
    series: saved.series.map((s) => ({ poids: s.poids, val: s.val, fait: s.fait, leg: s.leg })) };
}

/**
 * Exercices du carnet à l'ouverture. `initial` : séance déjà enregistrée rouverte en
 * modification — ses séries réelles sont réaffichées (pas des suggestions), une substitution est
 * retrouvée par `origine`, et les exercices ajoutés en cours de séance sont remis à la fin.
 */
export function buildExercises({ type, training = [], hsrWeek, initial }) {
  const template = TEMPLATES[type];
  const ctx = { training, hsrWeek };
  // Exercice enregistré hors gabarit : ajouté en cours de séance, ou soin (24/12/2026).
  const reopenOther = (se) => {
    const c = catalogEntry(se.origine && !catalogEntry(se.nom) ? se.origine : se.nom);
    const base = c ? makeAddedExercise(c, ctx) : { nom: se.nom, mode: se.mode, rest: 90, target: "", scheme: "", consigne: "", last: lastPerf(training, se.nom), added: true };
    const n = se.perLeg ? se.series.filter((s) => s.leg === "G").length : se.series.length;
    return { ...base, nom: se.nom, ...(base.target ? { scheme: `${n} × ${base.target}` } : {}), mode: se.mode ?? base.mode, perLeg: !!se.perLeg, origine: se.origine, rir: se.rir ?? null, ...(se.soin ? { soin: se.soin } : {}),
      series: se.series.map((s) => ({ poids: s.poids, val: s.val, fait: s.fait, leg: s.leg })) };
  };
  // Mobilité refaite un matin de douleur, ou d'avant le 24/12/2026 (gabarit de 20) : ses exercices, dans
  // leur ordre ; le gabarit ne revient pas.
  const own = new Set(template.exos.map((x) => x.n));
  const moved = (se) => !own.has(se.nom) && catalogEntry(se.nom)?.ex.groupe === "mobilite";
  if (initial && (initial.adapte?.refaite || (template.light && initial.exercices?.some(moved)))) {
    return (initial.exercices || []).map((se) => ({ ...reopenOther(se), added: !!se.soin || (!own.has(se.nom) && !moved(se)), zone: se.soin ? "douleur" : "general" }));
  }
  // Exercice retiré pour une douleur (23/12/2026) : il reste retiré quand on rouvre la séance.
  const removed = new Set(initial?.adapte?.retires || []);
  const planned = removed.size ? template.exos.filter((ex) => !removed.has(ex.n) || initial.exercices?.some((e) => e.nom === ex.n || e.origine === ex.n)) : template.exos;
  const fromTemplate = planned.map((ex) => {
    const target = ex.hsr ? `${hsrReps(hsrWeek)}` : ex.r;
    const last = lastPerf(training, ex.n);
    const def = DEFAULT_WEIGHTS[ex.n];
    // Un exercice substitué (01/09/2026) est enregistré sous un AUTRE nom que celui du gabarit :
    // `origine` porte le nom du gabarit, sinon la substitution disparaîtrait à la réouverture.
    const savedEx = initial?.exercices?.find((e) => !e.soin && (e.nom === ex.n || e.origine === ex.n));
    if (savedEx?.adapte) return reopenAdapted(savedEx, ex, template, ctx);
    if (savedEx) {
      const wasSubstituted = savedEx.nom !== ex.n;
      const lib = wasSubstituted ? EXERCISE_LIBRARY.find((l) => l.n === savedEx.nom) : null;
      const savedLast = wasSubstituted ? lastPerf(training, savedEx.nom) : last;
      const savedDef = wasSubstituted ? DEFAULT_WEIGHTS[savedEx.nom] : def;
      return { nom: savedEx.nom, mode: savedEx.mode ?? ex.mode, perLeg: !!savedEx.perLeg, opt: !!ex.opt, rest: ex.rest,
        target, scheme: ex.hsr ? hsrForWeek(hsrWeek).scheme : `${exoSeriesCount(template, ex, hsrWeek)} × ${ex.r}`,
        consigne: lib ? lib.c : ex.c, def: savedDef, last: savedLast,
        groupe: lib ? lib.groupe : ex.groupe, mouvement: lib ? lib.mouvement : ex.mouvement,
        materiel: lib ? lib.materiel : ex.materiel, tendon: lib ? lib.tendon : ex.tendon,
        famille: ex.famille, zone: ex.zone, alerte: wasSubstituted ? undefined : ex.alerte,
        origine: wasSubstituted ? ex.n : undefined, rir: savedEx.rir ?? null,
        series: savedEx.series.map((s) => ({ poids: s.poids, val: s.val, fait: s.fait, leg: s.leg })) };
    }
    return makeExercise(ex, template, ctx);
  });
  // Exercices enregistrés qui ne viennent pas du gabarit (ni directement ni par substitution) :
  // ajoutés en cours de séance, remis à la fin.
  const names = new Set(template.exos.map((x) => x.n));
  const added = (initial?.exercices || []).filter((e) => e.soin || (!names.has(e.nom) && !names.has(e.origine))).map(reopenOther);
  return fromTemplate.concat(added);
}

// ---- Opérations sur les séries (chacune rend une nouvelle liste, rien n'est modifié) ----

const mapExo = (exos, ei, f) => exos.map((e, i) => (i !== ei ? e : f(e)));

/** Poids (`poids`) ou reps/secondes (`val`) d'une série, tels que tapés. */
export const updateSet = (exos, ei, si, field, value) =>
  mapExo(exos, ei, (e) => ({ ...e, series: e.series.map((s, j) => (j !== si ? s : { ...s, [field]: value })) }));

/** Coche / décoche une série. */
export const toggleSet = (exos, ei, si) =>
  mapExo(exos, ei, (e) => ({ ...e, series: e.series.map((s, j) => (j !== si ? s : { ...s, fait: !s.fait })) }));

/** « + série » : copie la dernière série de la même jambe (ou de la liste), non cochée. */
export const addSet = (exos, ei, leg) => mapExo(exos, ei, (e) => {
  const sameLeg = e.series.filter((s) => s.leg === leg);
  const proto = sameLeg[sameLeg.length - 1] || {};
  return { ...e, series: [...e.series, { poids: proto.poids ?? "", val: proto.val ?? seriesTarget(e.target, e.mode), fait: false, leg }] };
});

/** Indice de la DERNIÈRE série non cochée de la jambe (ou de la liste), -1 si aucune : « − série »
 *  ne retire jamais une série déjà faite (U3, choix de Yoann). */
export function lastRemovable(e, leg) {
  for (let j = e.series.length - 1; j >= 0; j--) {
    const s = e.series[j];
    if ((leg == null || s.leg === leg) && !s.fait) return j;
  }
  return -1;
}

/** « − série ». */
export const removeLastSet = (exos, ei, leg) => mapExo(exos, ei, (e) => {
  const j = lastRemovable(e, leg);
  return j < 0 ? e : { ...e, series: e.series.filter((_, k) => k !== j) };
});

/** Reps en réserve (T4) : 0, 1, 2 ou 3 (= 3+) ; la même valeur une seconde fois la retire. */
export const setRir = (exos, ei, v) => mapExo(exos, ei, (e) => ({ ...e, rir: e.rir === v ? null : v }));

/** Ajout d'un exercice en fin de liste / retrait (tant qu'aucune série n'est cochée : règle de l'écran). */
export const appendExercise = (exos, item) => [...exos, item];
export const removeExercise = (exos, ei) => exos.filter((_, i) => i !== ei);

/** Remplaçants proposés : même `famille` (mouvement précis, autre équipement), plus le retour à
 *  l'exercice d'origine du gabarit s'il a déjà été remplacé. */
export function substitutionCandidates(e, template) {
  const candidates = e.famille
    ? EXERCISE_LIBRARY.filter((l) => l.famille === e.famille && l.n !== e.nom && l.n !== e.origine)
    : [];
  const original = e.origine ? (template.exos.find((x) => x.n === e.origine) ?? catalogEntry(e.origine)?.ex) : null;
  if (original) candidates.unshift({ ...original, isOriginal: true });
  return candidates;
}

/**
 * Remplace un exercice pour CETTE séance (jamais le gabarit). Nom, consigne et étiquettes viennent
 * du remplaçant ; le PROTOCOLE (mode, jambe par jambe, option, repos, nombre de séries, cible
 * HSR) reste celui prescrit. Séries remises à zéro, préremplies sous le nouveau nom. `origine`
 * garde le nom du gabarit à travers plusieurs remplacements et disparaît au retour à l'original.
 * Exercice adapté à une douleur : le retour à l'original rend l'exercice prévu tel quel (le
 * remplaçant a sa propre prescription).
 */
export const substituteExercise = (exos, ei, lib, { training = [] } = {}) => mapExo(exos, ei, (e) => {
  if (e.adapte?.prevu?.nom === lib.n) return e.adapte.prevu;
  const nSeries = e.perLeg ? e.series.filter((s) => s.leg === "G").length : e.series.length;
  const { last, def, series } = prefill({ training, nom: lib.n, target: e.target, perLeg: e.perLeg, nSeries, mode: e.mode, adapted: !!e.adapte, soin: !!e.soin });
  const origin = e.origine ?? e.nom;
  return { ...e, rir: null, nom: lib.n, consigne: lib.c, groupe: lib.groupe, mouvement: lib.mouvement,
    materiel: lib.materiel, tendon: lib.tendon, famille: lib.famille, def, last, series,
    origine: lib.n === origin ? undefined : origin };
});

// ---- Où en est la séance ----

/**
 * Ce qui vient après la série `si` de l'exercice `ei` (considérée comme faite ; `si` = -1 : aucune).
 * → { kind: "set", nom, n, leg } | { kind: "exercise", nom } | { kind: "done" }.
 * Sert à la phrase de fin de repos (lib/restSpeech.js).
 */
export function nextAfter(exos, ei, si) {
  const done = (e, i, j) => e.series[j].fait || (i === ei && j === si);
  const e = exos[ei];
  if (e) {
    const j = e.series.findIndex((s, k) => !done(e, ei, k));
    if (j >= 0) {
      const leg = e.series[j].leg ?? null;
      const n = e.series.slice(0, j + 1).filter((s) => (s.leg ?? null) === leg).length;
      return { kind: "set", nom: e.nom, n, leg };
    }
  }
  // Exercice suivant : le premier, après celui-ci, qui reste à faire (une option pas encore
  // commencée est sautée), en repartant du début si besoin.
  for (let k = 1; k < exos.length; k++) {
    const i = (ei + k) % exos.length;
    const x = exos[i];
    const started = x.series.some((s, j) => done(x, i, j));
    if (x.opt && !started) continue;
    if (x.series.some((s, j) => !done(x, i, j))) return { kind: "exercise", nom: x.nom };
  }
  return { kind: "done" };
}

/**
 * Série en cours, pour l'appli JEFFREY (C3). Choix de Yoann (05/11/2026) : « toujours dans
 * l'ordre ». C'est la prochaine série non cochée du premier exercice pas fini, dans l'ordre de la
 * liste. Un exercice optionnel jamais commencé est sauté (choix de Yoann, comme l'annonce de fin
 * de repos). `ei` : exercice que Monsieur a nommé (« passe au rowing ») ; il prime tant qu'il lui
 * reste une série. → { ei, si, nom, n, leg } ou null si tout est fait.
 */
export function currentSet(exos, { ei } = {}) {
  const firstOpen = (i) => exos[i].series.findIndex((s) => !s.fait);
  const describe = (i) => {
    const si = firstOpen(i);
    const e = exos[i];
    const leg = e.series[si].leg ?? null;
    const n = e.series.slice(0, si + 1).filter((s) => (s.leg ?? null) === leg).length;
    return { ei: i, si, nom: e.nom, n, leg };
  };
  if (ei != null && exos[ei] && firstOpen(ei) >= 0) return describe(ei);
  for (let i = 0; i < exos.length; i++) {
    const started = exos[i].series.some((s) => s.fait);
    if (exos[i].opt && !started) continue;
    if (firstOpen(i) >= 0) return describe(i);
  }
  return null;
}

/** Exercices avec au moins une série cochée (« 3/9 exos »). */
export const doneExercises = (exos) => exos.filter((e) => e.series.some((s) => s.fait)).length;

/** Séance simple (Mobilité, 24/11/2026, demande de Yoann) : ni reps en réserve, ni records, ni
 *  indicateur de progression, et JEFFREY ne dit rien au cochage. Gabarit marqué `light`. */
export const isLightSession = (type) => !!TEMPLATES[type]?.light;

/**
 * Le champ poids est-il montré pour cet exercice ? Toujours, sauf en séance simple : là, seuls les
 * exercices marqués `poids` dans le gabarit (retrouvés aussi après une substitution, par `origine`)
 * et les exercices ajoutés en cours de séance le gardent. Un soin (douleur) le montre selon sa
 * définition, quelle que soit la séance : `poids` s'il est écrit, sinon tout sauf le poids du corps.
 */
export function showsWeight(type, e) {
  if (e?.soin) { const ex = catalogEntry(e.nom)?.ex; return !ex || (ex.poids ?? ex.materiel !== "aucun"); }
  const tpl = TEMPLATES[type];
  if (!tpl?.light || e?.added) return true;
  const ex = tpl.exos.find((x) => x.n === (e?.origine ?? e?.nom));
  return !!ex?.poids;
}

/**
 * Ligne `trainingLog` de la séance validée — exactement ce qu'enregistre « Valider la séance ».
 * Séries vides retirées (ni poids, ni reps, ni cochée), exercice sans série retiré ; RIR et
 * `origine` seulement s'ils existent ; durée et RPE pour les gabarits `withMeta` (Basket).
 * Douleurs (23/12/2026) : `adapte` = zones, sur l'exercice adapté ; sur la séance, zones et exercices
 * retirés. Un soin proposé et pas fait n'est pas enregistré ; fait, il porte `soin` = sa zone
 * (24/12/2026). Mobilité refaite pour une douleur : `refaite` = nombre d'exercices prévus.
 */
export function sessionRecord({ id, date, type, start, duration, rpe, exos, adaptation = null }) {
  const template = TEMPLATES[type];
  const retires = (adaptation?.retires || []).map((r) => r.nom);
  const refaite = adaptation?.refaite;
  const adapted = refaite || retires.length || exos.some((e) => e.adapte);
  return {
    id, date, type, start,
    ...(template.withMeta ? { duration: round(Number(duration) || 0), rpe: Number(rpe) || 0 } : {}),
    ...(adapted ? { adapte: { zones: [...new Set([...(adaptation?.zones || []).map((z) => z.zone), ...exos.flatMap((e) => e.adapte?.zones || [])])], retires, ...(refaite ? { refaite } : {}) } } : {}),
    exercices: exos.filter((e) => !e.soin || e.series.some((s) => s.fait)).map((e) => ({
      nom: e.nom, mode: e.mode, perLeg: e.perLeg, origine: e.origine,
      ...(e.rir != null ? { rir: e.rir } : {}),
      ...(e.adapte ? { adapte: e.adapte.zones } : {}),
      ...(e.soin ? { soin: e.soin } : {}),
      series: e.series
        .filter((s) => s.poids !== "" || s.val !== "" || s.fait)
        .map((s) => ({ poids: s.poids === "" ? 0 : +s.poids, val: s.val === "" ? 0 : +s.val, fait: s.fait, leg: s.leg })),
    })).filter((e) => e.series.length),
  };
}

/** Séries qui battent le record au moment où elles sont cochées : la référence (`ref`, meilleure
 *  série de l'historique hors séance en cours) avance au fil des séries. Aucune la 1re fois.
 *  (Sorti du carnet en C3, même calcul que l'étoile ★ à l'écran.) */
export function recordSetIndexes(e, ref) {
  let run = ref;
  const out = new Set();
  if (!run) return out;
  e.series.forEach((s, i) => {
    if (!s.fait) return;
    const cur = { poids: +s.poids || 0, val: +s.val || 0 };
    if (!(cur.poids > 0 || cur.val > 0)) return;
    if (beats(cur, run, e.mode)) { run = cur; out.add(i); }
  });
  return out;
}

/** Nom d'exercice lisible à voix haute : sans parenthèses, « @60° » → « à 60° », tiret → virgule.
 *  (Déplacé de lib/restSpeech.js en C3.) */
export function spokenName(nom) {
  const s = String(nom || "")
    .replace(/\s*\([^)]*\)/g, "")
    .replace(/@\s*/g, "à ")
    .replace(/\s+[—–-]\s+/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
  return s ? s[0].toLowerCase() + s.slice(1) : s;
}

/** « de développé incliné » / « d'élévations latérales ». */
export const ofName = (nom) => {
  const x = spokenName(nom);
  return /^[aeiouyàâéèêëîïôûü]/i.test(x) ? `d'${x}` : `de ${x}`;
};
