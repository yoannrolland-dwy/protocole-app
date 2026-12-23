// Navigation de l'app (piste B, lot 1, 23/12/2026) : quatre onglets, et deux faces, « Agir » et
// « Analyser », dans Séance et Nutrition. Fichier pur, testé par test/navigation.test.mjs.
//
// Les clés d'écran d'avant restent toutes valables : les tuiles du Bord et celles du widget Android
// (DashboardWidgetProvider.kt, extra « open_tab ») les envoient encore.
export const FACES = [{ key: "agir", label: "Agir" }, { key: "analyser", label: "Analyser" }];

/** Une page par face depuis la vague 2 (23/12/2026) : la première s'ouvre d'abord, les suivantes
 *  s'ouvrent par une ligne de la première, avec un retour en haut. */
export const TRAIN_SUBS = {
  agir: [{ key: "seance", label: "Séance" }],
  analyser: [
    { key: "bilan", label: "Séance" },
    { key: "progression", label: "Progrès par exercice" },
    { key: "force", label: "Force et volume" },
    { key: "historique", label: "Journal des séances" },
    { key: "reperes", label: "Repères" },
  ],
};
export const NUTRITION_SUBS = {
  agir: [
    { key: "journal", label: "Journal" },
    { key: "recettes", label: "Recettes" },
    { key: "aliments", label: "Mes aliments" },
  ],
  // L'ancien onglet Analyse.
  analyser: [
    { key: "bilan", label: "Bilan" },
    { key: "depense", label: "Dépense en détail" },
    { key: "calories", label: "Calories en détail" },
  ],
};
export const CORPS_SUBS = {
  agir: [{ key: "saisie", label: "Corps" }],
  analyser: [
    { key: "weight", label: "Poids" },
    { key: "sleep", label: "Énergie" },
    { key: "steps", label: "Pas" },
    { key: "pain", label: "Douleurs" },
  ],
};

export const faceOf = (subs, key) => (subs.analyser.some((s) => s.key === key) ? "analyser" : "agir");
/** Page ouverte par une ligne : { key, label, home }, ou null sur la première page d'une face. */
export function detailOf(subs, key) {
  const list = subs[faceOf(subs, key)];
  const i = list.findIndex((s) => s.key === key);
  return i > 0 ? { ...list[i], home: list[0].key } : null;
}

const TABS = ["dash", "train", "macro", "corps"];
const CORPS = ["weight", "sleep", "steps", "pain"];

/**
 * Écran demandé par une tuile (Bord, widget) → { tab, sub? }. « perf » (ancien onglet Analyse) ouvre
 * Nutrition › Analyser ; « macro » ouvre toujours le journal du jour, jamais une page d'analyse
 * laissée ouverte. Clé inconnue : le Bord, plutôt qu'un écran vide.
 */
export function resolveScreen(key) {
  if (CORPS.includes(key)) return { tab: "corps", sub: key };
  if (key === "perf") return { tab: "macro", sub: "bilan" };
  if (key === "macro") return { tab: "macro", sub: "journal" };
  return { tab: TABS.includes(key) ? key : "dash" };
}
