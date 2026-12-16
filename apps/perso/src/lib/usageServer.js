// Relevé de consommation du serveur LiteLLM (16/12/2026) pour Réglages › Conso. Route fournie par
// Codex : GET /protocole-usage/v1/daily?du=AAAA-MM-JJ&au=AAAA-MM-JJ (bornes incluses, heure de
// Paris, 100 jours au plus), jeton de consultation en `Authorization: Bearer`. Schéma 1, lu par
// readServerUsage (packages/core/src/aiUsage.js).
//
// Les requêtes passent par le client HTTP natif de la sauvegarde (`request` injecté,
// lib/backupNative.js) : pas de CORS, TLS vérifié. Ni le jeton ni la réponse brute ne sont jamais
// écrits dans un journal ni affichés.
//
// Clés, toutes deux HORS DATA_KEYS :
// - `usageKey` : jeton de consultation, secret, saisi à la main, jamais exporté ;
// - `usageServer` : dernier relevé valide { at, json } et dernier échec { errorAt, error }. C'est un
//   cache qui se relit sur le serveur : le restaurer ferait afficher un vieux relevé comme récent
//   (même raison que `serverBackup`). Un échec ne remplace jamais un relevé valide.
import { getSync, store } from "../store.js";
import { readServerUsage, serverRequestRange } from "@rawcare/core/aiUsage";

export const USAGE_URL = "https://141.253.109.120/protocole-usage/v1/daily";
/** Un relevé plus récent que ça n'est pas redemandé à l'ouverture de Conso (export à 6 h). */
export const USAGE_REFRESH_MS = 60 * 60 * 1000;

export const usageKey = () => (getSync("usageKey", "") || "").trim();
export const usageCache = () => getSync("usageServer", null) || {};

/** Message lisible pour un code de réponse de la route. */
export function usageError(status) {
  if (status === -1) return "serveur injoignable";
  if (status === 401 || status === 403) return "jeton refusé";
  if (status === 400) return "période refusée par le serveur";
  if (status === 429) return "trop de demandes, réessayez plus tard";
  if (status === 503) return "relevé indisponible sur le serveur";
  return `erreur ${status}`;
}

/** Le relevé tel que l'écran le lit, ou null (pas de relevé valide gardé). */
export const cachedServerUsage = () => {
  const json = usageCache().json;
  return json ? readServerUsage(json) : null;
};

/** À redemander ? Jeton présent et relevé absent ou plus vieux qu'une heure. */
export function usageStale(now = new Date()) {
  if (!usageKey()) return false;
  const at = usageCache().at;
  return !at || now - new Date(at) > USAGE_REFRESH_MS;
}

/**
 * Demande le relevé au serveur. → { ok, skipped?, error? }.
 * Réponse retenue seulement si 200, JSON lisible, schéma 1 et liste `jours`.
 */
export async function fetchServerUsage(request, now = new Date()) {
  const key = usageKey();
  if (!key) return { ok: false, skipped: true };
  const { du, au } = serverRequestRange(now);
  const r = await request({
    method: "GET", url: `${USAGE_URL}?du=${du}&au=${au}`,
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
  });
  const fail = (error) => {
    store.set("usageServer", { ...usageCache(), errorAt: now.toISOString(), error });
    return { ok: false, error };
  };
  if (r.status !== 200) return fail(usageError(r.status));
  let json;
  try { json = JSON.parse(r.text); } catch { return fail("relevé illisible"); }
  if (json?.schema !== 1 || !readServerUsage(json)) return fail("relevé illisible (format inattendu)");
  store.set("usageServer", { at: now.toISOString(), json, errorAt: null, error: null });
  return { ok: true };
}

export const saveUsageKey = (key) => { if (key.trim()) store.set("usageKey", key.trim()); };
/** Retirer le jeton efface aussi le relevé gardé : plus de serveur, l'écran revient au téléphone. */
export const removeUsageKey = () => { store.set("usageKey", ""); store.set("usageServer", null); };
