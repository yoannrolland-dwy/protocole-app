// Repas ouvert d'office dans Nutrition › Agir (piste B, lot 4, 23/12/2026). Lu dans MEAL_WINDOWS (cœur),
// les horaires de Yoann : le premier repas dont l'heure de fin n'est pas passée, le dîner ensuite.
// Un autre jour (repas prévu à l'avance, journée à compléter) : le premier des quatre encore vide.
import { MEAL_WINDOWS } from "@rawcare/core/nutrition/foodStore";

const MAIN = Object.keys(MEAL_WINDOWS);

/** `hm` : « 12:40 » ; `isToday` ; `filled` : clés des repas déjà remplis ce jour-là. */
export function mealNow({ hm, isToday, filled = [] }) {
  if (!isToday) return MAIN.find((k) => !filled.includes(k)) ?? MAIN[0];
  return MAIN.find((k) => hm < MEAL_WINDOWS[k].fin) ?? MAIN.at(-1);
}
