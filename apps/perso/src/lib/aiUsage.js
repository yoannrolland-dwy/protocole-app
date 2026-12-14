// Compteur de consommation IA (14/12/2026, Réglages › Conso). Chaque page installe l'enregistreur
// au démarrage avec son contexte : "app" (l'app à l'écran), "fond" (page sans écran du brief et des
// réponses depuis la notification, app fermée possible), "jeffrey" (pont : demande de l'appli JEFFREY).
// Calcul pur : packages/core/src/aiUsage.js. Clé `aiUsage` (DATA_KEYS) : { v, since, days }.
import { setUsageHook } from "@rawcare/core/coach/claudeApi";
import { addAttempt, startUsage } from "@rawcare/core/aiUsage";
import { getSync, store } from "../store.js";

/** Branche le compteur pour cette page. Relit le stockage à chaque requête (plusieurs pages écrivent). */
export function installUsageRecorder(ctx) {
  setUsageHook((rec) => {
    store.set("aiUsage", addAttempt(getSync("aiUsage", null), { ...rec, ctx }));
  });
}

/** Fixe le début de la période mesurée si le compteur n'existe pas encore (premier lancement). */
export function ensureUsageStarted() {
  const cur = getSync("aiUsage", null);
  if (!cur || typeof cur !== "object" || !cur.since) store.set("aiUsage", startUsage());
}
