// Historique de performance par exercice — mémoire série par série pour préremplir le
// carnet de musculation. Extrait de src/App.jsx (apps/perso) le 05/08/2026, chantier
// RawCare Phase 0. Pur, zéro changement de contenu.

export const refSet = (ex) => (ex.series || []).reduce((a, b) => ((b.poids ?? 0) > (a?.poids ?? -1) ? b : a), null);

/** Dernière séance où l'exercice a des séries → { s, ex } ou null. Un exercice adapté à une douleur
 *  (`adapte`, 23/12/2026) est sauté tant qu'une séance normale existe : ses charges ne servent pas de
 *  « dernière fois » au retour. `adapted` : séance elle-même adaptée, la plus récente gagne. Un soin
 *  (`soin`, 24/12/2026, dose légère) est sauté de la même façon ; `soin: true` : exercice de soin, qui
 *  reprend le dernier soin, sinon la dernière Mobilité, jamais la charge d'une séance de musculation. */
function lastEntry(training, nom, { adapted, soin }) {
  let fallback = null;
  for (let i = training.length - 1; i >= 0; i--) {
    const s = training[i];
    const ex = s.exercices?.find((e) => e.nom === nom);
    if (!ex?.series?.length) continue;
    if (soin) {
      if (ex.soin) return { s, ex };
      if (s.type === "Mobilité") fallback ??= { s, ex };
      continue;
    }
    if (!ex.soin && (!ex.adapte || adapted)) return { s, ex };
    fallback ??= { s, ex };
  }
  return fallback;
}

export function lastPerf(training, nom, { adapted = false, soin = false } = {}) {
  const f = lastEntry(training, nom, { adapted, soin });
  if (!f) return null;
  const ref = refSet(f.ex) || f.ex.series[f.ex.series.length - 1];
  return { poids: ref.poids ?? 0, val: ref.val ?? 0, mode: f.ex.mode, date: f.s.date };
}

export function perfHistory(training, nom, n = 6) {
  const out = [];
  for (const s of training) {
    const ex = s.exercices?.find((e) => e.nom === nom);
    if (ex && ex.series?.length) {
      const ref = refSet(ex) || ex.series[ex.series.length - 1];
      out.push({ date: s.date, poids: ref.poids ?? 0, val: ref.val ?? 0, mode: ex.mode });
    }
  }
  return out.slice(-n);
}

export function lastExerciseSets(training, nom, { adapted = false, soin = false } = {}) {
  return lastEntry(training, nom, { adapted, soin })?.ex.series ?? null;
}

// Gère "min" (04/09/2026, échauffement basket/mobilité : "5 min" plutôt que "300 s" pour
// rester lisible côté carnet) — même conversion que `parseSecs` (templates.js), pour que le
// préremplissage de la série (ici) et le bouton "maintien" (parseSecs) affichent le même
// nombre de secondes. Sans "min" dans la chaîne (reps, HSR, secondes déjà en l'état),
// comportement strictement inchangé.
/**
 * Valeur proposée pour une série : la médiane de la fourchette en répétitions (`medianTarget`), la
 * BORNE HAUTE en durée (mode « temps »). Choix de Yoann du 11/11/2026 : la planche « 45-60 s »
 * vaut 60 s partout (série préremplie et bouton « Maintien »), la consigne reste « 45-60 s ».
 * Seule la planche a une fourchette en durée ; une durée unique (« 45 s », « 3 min ») ne change pas.
 */
export const seriesTarget = (r, mode) => {
  if (mode !== "temps") return medianTarget(r);
  const s = String(r);
  const nums = s.match(/\d+/g);
  if (!nums) return "";
  const val = +nums[nums.length - 1];
  return /min/i.test(s) ? val * 60 : val;
};

export const medianTarget = (r) => {
  const s = String(r);
  const nums = s.match(/\d+/g);
  if (!nums) return "";
  const val = nums.length === 1 ? +nums[0] : Math.round((+nums[0] + +nums[nums.length - 1]) / 2);
  return /min/i.test(s) ? val * 60 : val;
};
