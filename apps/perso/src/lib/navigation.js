// Navigation de l'app (piste B, lot 1, 23/12/2026) : quatre onglets, et deux faces, « Agir » et
// « Analyser », dans Séance et Nutrition. Fichier pur, testé par test/navigation.test.mjs.
//
// Les clés d'écran d'avant restent toutes valables : les tuiles du Bord et celles du widget Android
// (DashboardWidgetProvider.kt, extra « open_tab ») les envoient encore.
export const FACES = [{ key: "agir", label: "Agir" }, { key: "analyser", label: "Analyser" }];

/** Sous-onglets par face ; le premier est celui qui s'ouvre d'abord. */
export const TRAIN_SUBS = {
  agir: [{ key: "seance", label: "Séance" }],
  analyser: [
    { key: "progression", label: "Progrès" },
    { key: "force", label: "Force" },
    { key: "historique", label: "Journal" },
    { key: "reperes", label: "Repères" },
  ],
};
export const NUTRITION_SUBS = {
  agir: [
    { key: "journal", label: "Journal" },
    { key: "recettes", label: "Recettes" },
    { key: "aliments", label: "Aliments" },
  ],
  // L'ancien onglet Analyse.
  analyser: [
    { key: "depense", label: "Dépense" },
    { key: "calories", label: "Calories" },
  ],
};

export const faceOf = (subs, key) => (subs.analyser.some((s) => s.key === key) ? "analyser" : "agir");

const TABS = ["dash", "train", "macro", "corps"];
const CORPS = ["weight", "sleep", "steps", "pain"];

/**
 * Écran demandé par une tuile (Bord, widget) → { tab, sub? }. « perf » (ancien onglet Analyse) ouvre
 * Nutrition › Analyser ; « macro » ouvre toujours le journal du jour, jamais une page d'analyse
 * laissée ouverte. Clé inconnue : le Bord, plutôt qu'un écran vide.
 */
export function resolveScreen(key) {
  if (CORPS.includes(key)) return { tab: "corps", sub: key };
  if (key === "perf") return { tab: "macro", sub: "depense" };
  if (key === "macro") return { tab: "macro", sub: "journal" };
  return { tab: TABS.includes(key) ? key : "dash" };
}
