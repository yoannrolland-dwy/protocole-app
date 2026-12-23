// Séance « un exercice à la fois » (piste B, lot 2b, 23/12/2026) : quel exercice montrer, sans affichage.
// La liste des exercices n'est jamais réordonnée ; le superset vient du gabarit (`supersetAvec`).
import { TEMPLATES } from "@rawcare/core/session/templates";

const planned = (e) => e.origine ?? e.nom;
export const doneCount = (e) => e.series.filter((s) => s.fait).length;
export const isComplete = (e) => e.series.every((s) => s.fait);

/** Indice du partenaire de superset de l'exercice `ei`, ou -1. */
export function partnerOf(type, exos, ei) {
  const list = TEMPLATES[type]?.exos || [];
  const name = planned(exos[ei]);
  const mate = list.find((x) => x.n === name)?.supersetAvec ?? list.find((x) => x.supersetAvec === name)?.n;
  return mate ? exos.findIndex((e) => planned(e) === mate) : -1;
}

/** Exercice à montrer après `ei` : le suivant pas fini, options comprises (elles se passent d'une touche).
 *  En repartant du début, une option jamais commencée n'est plus reproposée. null = fini. */
export function nextExo(exos, ei) {
  for (let k = 1; k <= exos.length; k++) {
    const i = (ei + k) % exos.length;
    if (i <= ei && exos[i].opt && !doneCount(exos[i])) continue;
    if (!isComplete(exos[i])) return i;
  }
  return null;
}

/** Exercice à montrer une fois une série de `ei` validée (`exos` : après la coche). Superset : l'autre
 *  exercice, s'il n'a pas plus de séries faites. Séance simple : le suivant dès que celui-ci est fini. */
export function afterSet({ type, exos, ei, light }) {
  const p = partnerOf(type, exos, ei);
  if (p >= 0 && !isComplete(exos[p]) && doneCount(exos[p]) <= doneCount(exos[ei])) return p;
  return light && isComplete(exos[ei]) ? nextExo(exos, ei) ?? ei : ei;
}

/** Exercice montré à l'ouverture : celui ouvert dans la liste s'il est entamé, sinon le dernier entamé et
 *  pas fini, sinon celui qui suit le dernier fait. Séance neuve : le premier, même en option. */
export function focusStart(exos, open) {
  const going = (e) => doneCount(e) > 0 && !isComplete(e);
  if (exos[open] && (going(exos[open]) || (open > 0 && !isComplete(exos[open])))) return open;
  const last = exos.findLastIndex(going);
  if (last >= 0) return last;
  const done = exos.findLastIndex((e) => doneCount(e) > 0);
  return done >= 0 ? nextExo(exos, done) ?? done : 0;
}

/** « − » et « + » : 2,5 kg (1 kg en haltères), 1 rep, 5 s. Le clavier reste là pour le reste. */
export const stepOf = (e, field) => (field === "poids" ? (e.materiel === "halteres" ? 1 : 2.5) : e.mode === "temps" ? 5 : 1);
export const bump = (value, delta) => String(Math.max(0, Math.round(((parseFloat(value) || 0) + delta) * 100) / 100));
