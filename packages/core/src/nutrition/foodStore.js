// Journal alimentaire — fonctions pures du module Nutrition.
//
// Extrait de src/nutrition/foodStore.js (apps/perso) le 05/08/2026, chantier RawCare
// Phase 0. Seule la partie pure déménage ici : le hook `useFoodLog()` (React, dépend de
// `store.js` pour la persistance localStorage) reste côté app, qui ré-exporte tout ce
// fichier et ajoute le hook par-dessus — voir apps/perso/src/nutrition/foodStore.js.
//
// Isolation d'origine (M1, 01/08/2026) LEVÉE À M6 (02/08/2026) : `foodLog` est
// maintenant la source de vérité des macros. `deriveMacroLog()` pousse ses totaux
// quotidiens dans `macroLog` (voir NutritionTab.jsx), mais uniquement pour les dates où
// `foodLog` a réellement des entrées — l'historique Cronometer des jours antérieurs à
// l'existence du module n'est jamais touché. La lecture nutrition/eau depuis Health
// Connect est coupée (healthSync.js) : `foodLog` est désormais l'unique écrivain des
// macros au quotidien. L'eau reste une exception partagée (voir plus bas), inchangée.

import { today as todayKey, upsert } from "../dateUtils.js";

// Pré-training/post-training ajoutés le 04/09/2026 (whey/bonbons avant le petit-déj,
// collation après le basket) — clés nouvelles, aucune migration nécessaire. "autre" → "Extra"
// est un renommage d'AFFICHAGE seul : la clé interne reste "autre" (c'est elle qui est
// stockée dans chaque entrée de foodLog depuis M1) pour ne jamais casser le regroupement par
// repas de l'historique déjà saisi.
export const MEALS = [
  { key: "pretraining", label: "Pré-training" },
  { key: "petitdej", label: "Petit-déjeuner" },
  { key: "dejeuner", label: "Déjeuner" },
  { key: "gouter", label: "Goûter" },
  { key: "diner", label: "Dîner" },
  { key: "posttraining", label: "Post-training" },
  { key: "autre", label: "Extra" },
];

// Horaires habituels des repas de Yoann (23/11/2026, ses mots) : petit-déjeuner avant 10 h,
// déjeuner 12 h-14 h, goûter 16 h-17 h, dîner 19 h-20 h. Pré-training, post-training et Extra
// n'ont pas d'horaire fixe. `fin` exclue : à 14:00 le déjeuner est passé. Source unique du pont
// JEFFREY (`coach/bridgeHistory.js`) et de la consigne du Coach (`coach/prompt.js`).
export const MEAL_WINDOWS = {
  petitdej: { fin: "10:00", texte: "avant 10 h" },
  dejeuner: { debut: "12:00", fin: "14:00", texte: "12 h-14 h" },
  gouter: { debut: "16:00", fin: "17:00", texte: "16 h-17 h" },
  diner: { debut: "19:00", fin: "20:00", texte: "19 h-20 h" },
};

/** Repères horaires des repas pour la consigne du Coach (« avant 10h … entre 19h et 20h le dîner »). */
export function mealHoursSentence() {
  const h = (s) => `${Number(s.slice(0, 2))}h`;
  const { petitdej, dejeuner, gouter, diner } = MEAL_WINDOWS;
  return `avant ${h(petitdej.fin)} seul le petit-déjeuner est normalement pris, entre ${h(dejeuner.debut)} et ${h(dejeuner.fin)} le déjeuner s'ajoute, entre ${h(gouter.debut)} et ${h(gouter.fin)} le goûter, entre ${h(diner.debut)} et ${h(diner.fin)} le dîner`;
}

export const MACROS = ["kcal", "prot", "gluc", "lip", "fib"];

// randomUUID exige un contexte sécurisé. La WebView Capacitor sert bien depuis un origine
// sécurisée, mais un repli coûte trois lignes et évite un plantage silencieux à la saisie.
export const newId = () =>
  (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`);

// Préfixe des saisies libres / ajouts rapides. CHAQUE entrée doit avoir un `ref` UNIQUE
// (jamais le littéral "quick") : `suggestions()`/`usageStats()` regroupent les lignes du
// journal par `ref` pour bâtir "Vos aliments habituels" — un ref partagé aurait fusionné
// "Whey vanille 30g" et un simple "ajout rapide de macros" en une seule entrée fantôme
// (la plus récente écrasant les autres), et masquer l'une depuis la liste des habituels
// (foodMuted) aurait alors masqué TOUTES les saisies libres futures. Trouvé le 02/08/2026.
export const QUICK_PREFIX = "quick:";
// "quick" (sans suffixe) reste reconnu pour les entrées déjà enregistrées avant ce
// correctif (02/08/2026) — elles gardent leur ref littérale telle quelle, seules les
// nouvelles saisies obtiennent un identifiant unique.
export const isQuickRef = (ref) => ref === "quick" || (typeof ref === "string" && ref.startsWith(QUICK_PREFIX));
export const newQuickRef = () => QUICK_PREFIX + newId();

/**
 * Une ligne de journal.
 *
 * `per100` est FIGÉ à la saisie (snapshot), pas résolu à la lecture : un produit Open Food
 * Facts peut être corrigé ou disparaître, et l'historique doit rester reproductible.
 * On ne fige que les 5 macros.
 *
 * Poids réel MESURÉ le 01/08/2026 : 236 octets par ligne une fois sérialisée (l'id UUID
 * et l'horodatage ISO pèsent à eux seuls 60 caractères). Soit ~2,4 Ko/jour à 10 lignes,
 * donc ~860 Ko par an — tenable sous le quota localStorage (5-10 Mo), mais plus le
 * poste négligeable qu'est `macroLog` (1 ligne/jour). C'est ce chiffre, et pas une
 * estimation, qui doit servir à décider d'un éventuel passage à SQLite.
 *
 * `ref` porte la source (`ciqual:` / `off:` / `custom:` / `quick`), ce qui rend la ligne
 * auto-suffisante pour être rejouée, dédupliquée et scorée.
 */
export function makeEntry({ date, meal, food, q }) {
  return {
    id: newId(),
    date,
    meal,
    ref: food.ref,
    name: food.name,
    q: Number(q),
    per100: {
      kcal: food.per100.kcal, prot: food.per100.prot,
      gluc: food.per100.gluc, lip: food.per100.lip, fib: food.per100.fib,
      // Alcool en g/100 g (T5, 04/10/2026) — optionnel. Porté par la saisie libre, et depuis le
      // 26/11/2026 par un produit scanné (degré Open Food Facts), une photo (estimation IA) et la
      // table CIQUAL une fois reconstruite. Jamais une macro cible ni une colonne des totaux : sert
      // au Coach IA (`alcool_g`) et à la ligne « Alcool » d'une boisson dans le Journal.
      ...(food.per100.alcool != null && food.per100.alcool != 0 ? { alcool: food.per100.alcool } : {}),
    },
    // Correction (07/10/2026) : ligne NÉGATIVE saisie depuis « Macro rapide » pour retirer ce qui a
    // été surestimé plus tôt dans la journée. Les totaux additionnent, donc elle se soustrait
    // naturellement ; le marqueur sert à l'exclure des « aliments habituels ».
    ...(food.correction ? { correction: true } : {}),
    at: new Date().toISOString(),
  };
}

/** Ligne de correction (valeurs négatives, voir `makeEntry`). */
export const isCorrection = (e) => !!e?.correction;

/**
 * Alcool d'une ligne du journal (26/11/2026, demande de Yoann) : { g, kcal } (7 kcal/g, déjà
 * comprises dans les kcal de la ligne, jamais ajoutées), ou `null` sans alcool — rien à afficher.
 */
export function alcoholOf(e) {
  const a = Number(e?.per100?.alcool);
  if (!Number.isFinite(a) || a <= 0) return null;
  const g = Math.round(((a * (Number(e.q) || 0)) / 100) * 10) / 10;
  return g > 0 ? { g, kcal: Math.round(g * 7) } : null;
}

/** Grammes d'alcool loggés à une date (somme per100.alcool × q/100, 1 décimale), 0 si aucun. */
export function alcoholGramsFor(log, date) {
  const g = entriesFor(log || [], date).reduce((sum, e) => sum + ((e.per100?.alcool || 0) * (e.q || 0)) / 100, 0);
  return Math.round(g * 10) / 10;
}

// --- Corrections de valeurs (V6, 03/08/2026) -------------------------------------
//
// Répond au « +? » : un produit Open Food Facts sans teneur en fibres affichait un total
// honnête mais définitivement incomplet, sans aucun moyen de le corriger.
//
// Une correction est une COUCHE SÉPARÉE (`foodOverrides`, clé → `{kcal?, prot?, ...}`
// partielle), appliquée À LA LECTURE et jamais écrite dans les lignes du journal. Donc :
// - **rétroactive** (choix confirmé par Yoann le 03/08/2026) : les totaux passés qui
//   contiennent l'aliment deviennent justes, le « +? » disparaît de tout l'historique ;
// - **réversible** : retirer la correction rend leur valeur d'origine à toutes les lignes,
//   puisque leur `per100` d'origine n'a jamais été touché.
//
// Ce n'est pas un reniement du snapshot figé à la saisie (M1) : celui-ci existe pour se
// protéger d'une source EXTERNE qui change sous les pieds, pas pour empêcher Yoann de
// corriger sa propre donnée quand il sait qu'elle est fausse.

/** Champs réellement corrigés pour un `ref` (pour le marqueur visuel). */
export function correctedFields(overrides, ref) {
  const ov = overrides?.[ref];
  return ov ? MACROS.filter((m) => ov[m] !== undefined && ov[m] !== null) : [];
}

/** `per100` d'origine + corrections. Une valeur non corrigée reste celle du snapshot. */
export function applyOverride(per100, ov) {
  if (!ov) return per100;
  const out = { ...per100 };
  for (const m of MACROS) if (ov[m] !== undefined && ov[m] !== null) out[m] = ov[m];
  return out;
}

/**
 * Journal résolu : les corrections sont appliquées à la volée, les lignes stockées ne
 * changent jamais. Tout ce qui LIT le journal (totaux, dérivation vers `macroLog`,
 * habituels, copie de repas) doit passer par ce journal-là ; tout ce qui l'ÉCRIT doit
 * partir des lignes brutes. C'est `useFoodLog` qui garantit cette séparation.
 */
export function resolveLog(log, overrides) {
  if (!overrides || !Object.keys(overrides).length) return log;
  return log.map((e) => (overrides[e.ref] ? { ...e, per100: applyOverride(e.per100, overrides[e.ref]) } : e));
}

// Valeurs réelles d'une ligne = per100 × quantité / 100. `null` reste `null` : une donnée
// absente de la table ne doit jamais être présentée comme un zéro mesuré.
// Les calories sont arrondies à l'entier (une décimale de kcal n'a aucun sens et créait
// un écart visible entre le total d'un repas et la ligne qui le compose), les macros au
// dixième de gramme.
export function amounts(e) {
  const k = e.q / 100;
  const out = {};
  for (const m of MACROS) {
    const v = e.per100?.[m];
    out[m] = v === null || v === undefined ? null
      : m === "kcal" ? Math.round(v * k)
      : Math.round(v * k * 10) / 10;
  }
  return out;
}

export function entriesFor(log, date) {
  return log.filter((e) => e.date === date);
}

/**
 * Totaux d'un ensemble de lignes.
 * `missing` compte, par macro, les lignes dont la donnée est absente — pour que l'UI
 * puisse afficher un total honnête (« 148 g + ? ») plutôt qu'un chiffre faussement exact.
 */
export function totals(entries) {
  const t = { kcal: 0, prot: 0, gluc: 0, lip: 0, fib: 0 };
  const missing = { kcal: 0, prot: 0, gluc: 0, lip: 0, fib: 0 };
  for (const e of entries) {
    const a = amounts(e);
    for (const m of MACROS) {
      if (a[m] === null) missing[m]++;
      else t[m] += a[m];
    }
  }
  for (const m of MACROS) t[m] = m === "kcal" ? Math.round(t[m]) : Math.round(t[m] * 10) / 10;
  return { ...t, missing };
}

// --- Dérivation vers macroLog (M6) ------------------------------------------------
//
// `macroLog` suit des noms de champs différents de `foodLog` (hérités de MacroTab, très
// antérieur au module Nutrition) : protein/carbs/fat/fiber, pas prot/gluc/lip/fib.
// Même correspondance que `TARGET_KEY` dans NutritionTab.jsx pour les cibles.
const MACRO_FIELD = { prot: "protein", gluc: "carbs", lip: "fat", fib: "fiber" };

/**
 * Calcule, pour CHAQUE date présente dans `log`, les totaux macroLog dérivés de
 * `foodLog`. Ne retourne QUE les dates qui ont au moins une entrée — jamais la liste
 * complète de `macroLog`, pour ne jamais menacer les jours antérieurs à l'existence du
 * module (historique Cronometer). L'appelant (NutritionTab) est responsable de fusionner
 * ces totaux dans `macroLog` via `upsert`, qui préserve les champs non fournis (`water`
 * en particulier — cette fonction ne le touche jamais).
 */
export function deriveMacroLog(log) {
  const dates = [...new Set(log.map((e) => e.date))];
  return dates.map((date) => {
    const t = totals(entriesFor(log, date));
    // `kcal` porte la vraie somme mesurée (chaque aliment, pas une approximation 4/4/9) —
    // c'est ce qui permet à l'onglet Macros d'afficher exactement le même chiffre que
    // l'onglet Repas au lieu de recalculer une estimation qui ignore les fibres (05/08/2026).
    const fields = { date, source: "foodlog", kcal: t.kcal };
    for (const [k, name] of Object.entries(MACRO_FIELD)) fields[name] = t[k];
    return fields;
  });
}

const DERIVED_FIELDS = ["kcal", ...Object.values(MACRO_FIELD)];

/**
 * `macroLog` remis en accord avec `foodLog` (audit du 10/11/2026, point 6).
 * - Chaque date du journal reçoit ses totaux (comme avant, `upsert` garde l'eau).
 * - Une date de `clearDates` qui n'a PLUS aucune ligne dans le journal (dernier aliment supprimé,
 *   ajout annulé sur un jour vide) perd ses totaux dérivés : avant, ils restaient, et le Bord, le
 *   widget, la dépense et le palier comptaient encore ce jour. L'eau reste (ligne
 *   `{ date, water, source: "manual" }`, comme l'écrivent les boutons d'eau) ; sans eau, la
 *   ligne disparaît.
 * Garde-fous : seules les lignes `source: "foodlog"` sont touchées (jamais l'historique d'avant
 * le module ni une saisie manuelle), et seulement pour les dates que l'appelant a VUES dans le
 * journal (`clearDates`) — un journal illisible ou vide au chargement ne vide donc rien.
 * → `{ macros, changed }` ; `macros` est la liste d'origine si rien ne change.
 */
export function syncMacroLog(macros, log, clearDates = []) {
  let next = macros || [];
  let changed = false;
  for (const d of deriveMacroLog(log || [])) {
    const cur = next.find((m) => m.date === d.date);
    if (!cur || cur.source !== "foodlog" || DERIVED_FIELDS.some((f) => cur[f] !== d[f])) {
      next = upsert(next, d);
      changed = true;
    }
  }
  const present = new Set((log || []).map((e) => e.date));
  for (const date of clearDates) {
    if (present.has(date)) continue;
    const cur = next.find((m) => m.date === date);
    if (!cur || cur.source !== "foodlog") continue;
    const rest = { ...cur, source: "manual" };
    DERIVED_FIELDS.forEach((f) => { delete rest[f]; });
    next = rest.water != null ? next.map((m) => (m === cur ? rest : m)) : next.filter((m) => m !== cur);
    changed = true;
  }
  return { macros: changed ? next : macros, changed };
}

// --- Copier un repas (M4) ------------------------------------------------------
//
// Distinct des "aliments habituels" : ici on rejoue TOUT un repas déjà loggé en une
// fois (utile en sèche répétitive — mêmes 3-4 aliments enchaînés), plutôt que de les
// rajouter un par un depuis la recherche.

/**
 * Jours candidats pour "copier un repas" : les jours passés (ou futurs déjà planifiés)
 * qui ont au moins une entrée sur CE repas précis, les plus récents en premier.
 */
export function copySourceCandidates(log, { meal, excludeDate, limit = 10 } = {}) {
  const byDate = new Map();
  for (const e of log) {
    if (e.meal !== meal || e.date === excludeDate) continue;
    let d = byDate.get(e.date);
    if (!d) byDate.set(e.date, (d = { date: e.date, count: 0, kcal: 0, missing: 0 }));
    d.count++;
    const a = amounts(e);
    if (a.kcal === null) d.missing++; else d.kcal += a.kcal;
  }
  return [...byDate.values()]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit)
    .map((d) => ({ ...d, kcal: Math.round(d.kcal) }));
}

/** Rejoue un ensemble d'entrées vers une autre date/repas : nouveaux id/horodatage,
 * `ref`/`per100` intacts (même snapshot, pas de re-résolution). */
export function copyEntries(entries, { date, meal }) {
  return entries.map((e) => ({
    ...e, id: newId(), date, meal, at: new Date().toISOString(),
  }));
}

// --- Portions nommées (M4) ------------------------------------------------------
//
// "1 pot = 125 g" plutôt que de retaper les grammes à chaque fois. Rangées par `ref`
// (pas par jour) : une portion apprise pour un aliment vaut pour toutes ses saisies
// futures, dans n'importe quel repas.

export function portionsFor(portions, ref) {
  return portions?.[ref] || [];
}

// --- Recettes (M4) ---------------------------------------------------------------
//
// Une recette compile une liste d'ingrédients en UN aliment (per100 sur le poids
// total), avec son propre `ref` stable (`recipe:<id>`) — elle traverse tout le reste
// du pipeline (recherche, QtyPanel, journal) exactement comme un aliment CIQUAL ou
// OFF, sans code dédié supplémentaire. Les ingrédients sont conservés dans l'objet
// pour référence mais ne sont PAS des lignes de journal : seule la recette compilée
// en est une une fois ajoutée à un repas.
//
// Chaque ingrédient garde SON PROPRE `per100` figé (V8, 05/08/2026) — indispensable
// pour pouvoir recalculer le total en modifiant la recette plus tard (ajout/retrait/
// changement de quantité) sans redemander à CIQUAL/OFF, et cohérent avec le principe
// M1 (per100 figé à la saisie, pas résolu à la lecture) : une recette n'est pas censée
// changer de composition silencieusement si la table source est mise à jour.
//
// Valeur absente sur un ingrédient (26/11/2026) : comptée pour 0, signalée « +? » à l'écran
// (voir `recipeMissing`). Jusque-là elle vidait la valeur de toute la recette.
// `existing` (V8, 05/08/2026) : passé lors d'une MODIFICATION de recette déjà enregistrée —
// on garde son `id`/`createdAt` d'origine (le `ref` `recipe:<id>` reste stable, comme un
// aliment CIQUAL dont la fiche serait corrigée) plutôt que d'en générer une nouvelle. Les
// entrées de journal déjà loguées avec cette recette gardent leur `per100` figé à la saisie
// (M1) : modifier une recette ne réécrit jamais rétroactivement ce qui a déjà été mangé.
// `portions` (30/10/2026) : en combien de portions la recette se partage (« 800 g en 4 » →
// 1 portion = 200 g). Absent : on garde celui de la recette modifiée, sinon 1 (recette entière,
// comportement d'avant). Seule une quantité proposée en dépend, jamais les valeurs pour 100 g.
// `description` (26/11/2026, demande de Yoann) : texte libre facultatif (préparation, astuces).
// Absent (`undefined`) : on garde celle de la recette modifiée. Vide : pas de champ du tout, une
// recette sans description garde exactement sa forme d'avant. Jamais recopiée dans le journal
// (`recipeAsFood` ne la reprend pas).
export function compileRecipe(name, ingredients, existing, portions, description) {
  const desc = String(description ?? existing?.description ?? "").trim();
  const totalWeight = ingredients.reduce((s, i) => s + i.q, 0);
  const per100 = {};
  for (const m of MACROS) {
    let sum = 0, known = false;
    for (const i of ingredients) {
      const v = i.per100?.[m];
      if (v === null || v === undefined) continue;
      sum += v * (i.q / 100);
      if (i.q > 0) known = true;
    }
    // Règle changée le 26/11/2026 à la demande de Yoann (« c'est stupide ») : une valeur absente
    // sur UN ingrédient ne vide plus la recette, elle compte pour 0 et les autres s'additionnent,
    // comme le total du jour (`totals`, « +? »). L'écran signale le total incomplet avec
    // `recipeMissing`. `null` seulement si aucun ingrédient n'a cette valeur.
    per100[m] = !known || totalWeight === 0 ? null
      : m === "kcal" ? Math.round((sum / totalWeight) * 100)
      : Math.round((sum / totalWeight) * 100 * 10) / 10;
  }
  return {
    id: existing?.id ?? newId(),
    name: name.trim(),
    totalWeight,
    ingredients: ingredients.map((i) => ({ ref: i.ref, name: i.name, q: i.q, per100: i.per100 })),
    per100,
    portions: Math.max(1, Math.round(portions ?? existing?.portions ?? 1)),
    ...(desc ? { description: desc } : {}),
    createdAt: existing?.createdAt ?? new Date().toISOString(),
  };
}

/** Ingrédients (quantité > 0) qui vident une valeur de la recette : `[{ name, macros }]`, `macros`
 * dans l'ordre de MACROS. Vide si tout est renseigné. (26/11/2026 : le Honey Cornbread de Yoann
 * n'affichait que ses kcal à cause d'un miel Open Food Facts sans valeurs, sans dire lequel.) */
export function recipeMissing(ingredients) {
  return (ingredients || [])
    .filter((i) => i.q > 0)
    .map((i) => ({ name: i.name, macros: MACROS.filter((m) => i.per100?.[m] === null || i.per100?.[m] === undefined) }))
    .filter((x) => x.macros.length > 0);
}

/** Nombre de portions d'une recette stockée (1 pour une recette d'avant le 30/10/2026). */
export const recipePortions = (r) => Math.max(1, Math.round(r?.portions ?? 1));

/** Poids d'une portion, en grammes entiers. */
export const recipePortionGrams = (r) => Math.round((r?.totalWeight ?? 0) / recipePortions(r));

/** Forme "aliment" d'une recette stockée, pour l'utiliser dans la recherche/QtyPanel
 * exactement comme un résultat CIQUAL/OFF. `defaultQ` = une portion (tout le lot pour une
 * recette en 1 portion) : une recette se mange par portion, pas par tranche de 100 g. */
export function recipeAsFood(r) {
  const portions = recipePortions(r);
  const portionGrams = recipePortionGrams(r);
  const grp = portions > 1 ? `Recette · ${r.totalWeight} g · ${portions} portions` : `Recette · ${r.totalWeight} g`;
  return { ref: `recipe:${r.id}`, name: r.name, grp, per100: r.per100, defaultQ: portionGrams, portions, portionGrams, totalWeight: r.totalWeight };
}

export const isRecipeRef = (ref) => typeof ref === "string" && ref.startsWith("recipe:");

// --- Onglets Recettes et Aliments de Nutrition (31/10/2026) --------------------

/** Valeurs d'un aliment pour `g` grammes (kcal entières, macros au dixième ; null si absente). */
export const macrosAt = (per100, g) => Object.fromEntries(MACROS.map((m) => {
  const v = per100?.[m];
  if (v === null || v === undefined) return [m, null];
  const x = (v * g) / 100;
  return [m, m === "kcal" ? Math.round(x) : Math.round(x * 10) / 10];
}));
const at = macrosAt;

/** Fiche d'une recette : valeurs du lot entier et d'une portion, et de chaque ingrédient pour sa
 * quantité (kcal, P, G, L, Fib : 06/12/2026, Yoann voulait les macros de tous les aliments). */
export function recipeSheet(r) {
  const portions = recipePortions(r);
  const portionGrams = recipePortionGrams(r);
  return {
    portions, portionGrams, totalWeight: r.totalWeight,
    whole: at(r.per100, r.totalWeight),
    portion: at(r.per100, portionGrams),
    ingredients: (r.ingredients || []).map((i) => ({ name: i.name, q: i.q, ...at(i.per100, i.q) })),
    // Valeurs dont le total est incomplet (un ingrédient au moins sans cette valeur) : « +? ».
    missing: Object.fromEntries(MACROS.map((m) => [m, recipeMissing(r.ingredients).some((x) => x.macros.includes(m))])),
  };
}

/** Dernière utilisation de chaque aliment du journal : Map ref → { date, count }. */
export function lastUseByRef(log) {
  const m = new Map();
  for (const e of log || []) {
    if (!e.ref || isCorrection(e)) continue;
    const cur = m.get(e.ref);
    if (!cur) m.set(e.ref, { date: e.date, count: 1 });
    else { cur.count++; if (e.date > cur.date) cur.date = e.date; }
  }
  return m;
}

/** Recettes de la plus récemment mangée à la plus ancienne, puis jamais mangées par nom. */
export function sortRecipes(recipes, log) {
  const use = lastUseByRef(log);
  return [...(recipes || [])].sort((a, b) => {
    const da = use.get(`recipe:${a.id}`)?.date ?? "";
    const db = use.get(`recipe:${b.id}`)?.date ?? "";
    return da === db ? a.name.localeCompare(b.name, "fr") : da < db ? 1 : -1;
  });
}

/** Nom affichable d'un aliment par son ref : la recette, sinon la dernière ligne du journal. */
export function refNames(log, recipes) {
  const names = new Map();
  for (const e of log || []) if (e.ref && e.name) names.set(e.ref, e.name);
  for (const r of recipes || []) names.set(`recipe:${r.id}`, r.name);
  return names;
}

// --- Favoris et historique intelligent ---------------------------------------
//
// Rien n'est stocké : tout se DÉRIVE de `foodLog`. Une liste de favoris entretenue en
// parallèle finirait forcément par diverger du journal (aliment supprimé, renommé,
// import JSON partiel) ; dérivée, elle est juste par construction et coûte zéro octet.

const WINDOW_DAYS = 60;

const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

/**
 * Statistiques d'usage par `ref` sur les 60 derniers jours.
 * @returns {Map<string, {ref, name, per100, freq, mealFreq, days}>}
 */
export function usageStats(log, { meal, date = todayKey() } = {}) {
  const stats = new Map();
  for (const e of log) {
    if (isCorrection(e)) continue; // une correction n'est pas un aliment qu'on remange
    const age = daysBetween(e.date, date);
    if (age < 0 || age > WINDOW_DAYS) continue;
    let s = stats.get(e.ref);
    if (!s) stats.set(e.ref, (s = { ref: e.ref, name: e.name, per100: e.per100, freq: 0, mealFreq: 0, days: age, lastQ: e.q }));
    s.freq++;
    if (meal && e.meal === meal) s.mealFreq++;
    if (age <= s.days) { s.days = age; s.name = e.name; s.per100 = e.per100; s.lastQ = e.q; }
  }
  return stats;
}

// Fréquence + spécificité au repas + récence. Le facteur 2 sur `mealFreq` fait qu'un
// aliment mangé tous les matins domine la liste du petit-déjeuner sans polluer celle du
// dîner, ce qui est le comportement recherché.
const score = (s) => s.freq + 2 * s.mealFreq + Math.max(0, 14 - s.days);

/**
 * Aliments à proposer avant toute frappe (l'écran d'ajout ouvre là-dessus).
 * `muted` retire un aliment de CETTE liste — pas de foodLog : demandé pour désencombrer
 * "Vos aliments habituels" (un essai raté, un aliment qu'on ne mange plus), sans jamais
 * toucher à l'historique réel des jours déjà enregistrés.
 *
 * Trois correctifs du 07/08/2026 (retour direct de Yoann, « des favoris disparaissent ») :
 * - **Pas de limite** (`limit` par défaut infini) : l'ancien plafond de 25 pouvait couper
 *   des aliments réellement logués souvent dès que plus de 25 refs distincts apparaissaient
 *   dans la fenêtre de 60 j — `usageStats` la borne déjà, un second plafond était de trop.
 * - **Un aliment ÉPINGLÉ ne doit jamais disparaître**, même sans occurrence dans les 60
 *   derniers jours : `usageStats` (fenêtrée) l'aurait sinon simplement omis, comme
 *   n'importe quel aliment ancien — c'était la cause la plus probable de la disparition
 *   observée. L'épinglage est une intention manuelle et durable, pas un signal de
 *   fréquence récente : on va chercher sa dernière occurrence dans TOUT l'historique.
 * - **Tri par repas** (point b, même retour) : les aliments épinglés d'abord, puis ceux
 *   déjà logués À CE repas précis (`mealFreq > 0`), puis le reste.
 *
 * **Correctif du 17/09/2026** (retour de Yoann : une fève de soja jamais mangée en
 * "Extra"/"Petit-déjeuner" remontait quand même en tête de la liste pour ces repas-là) :
 * le tri par repas ci-dessus atténuait le problème sans le résoudre — un aliment jamais
 * logué À CE repas pouvait encore dominer le niveau "le reste" (par pure fréquence
 * globale) dès que ce repas n'avait lui-même aucun historique, et un aliment ÉPINGLÉ
 * passait même AVANT le tri par repas, en tête de TOUS les repas sans distinction.
 * Quand `meal` est fourni (ajout depuis une carte repas), la liste ne montre désormais
 * QUE les aliments avec `mealFreq > 0` pour CE repas précis — épinglage compris : un
 * aliment épinglé mais jamais mangé à ce repas n'y apparaît plus du tout, il reste
 * disponible via la recherche classique. Sans `meal` (sélecteur d'ingrédients de
 * recette, `IngredientPicker` — un ingrédient n'est pas lié à un repas), comportement
 * strictement inchangé : épinglés d'abord, puis le reste par fréquence globale.
 *
 * **Favoris et masqués par repas (04/11/2026, demande de Yoann)** : l'appelant passe les
 * favoris et masqués DU repas (`pinsForMeal`/`mutedForMeal`). Un favori de ce repas y
 * apparaît même s'il n'y a jamais été mangé (une étoile posée au goûter suffit). Un favori
 * est un `ref` ou un `{ ref, name, per100 }` : la copie sert quand l'aliment n'est pas (ou
 * plus) dans le journal, sinon c'est la dernière ligne du journal qui fait foi.
 */
export function suggestions(log, { meal, pins = [], muted = [], limit = Infinity, date = todayKey() } = {}) {
  const stats = usageStats(log, { meal, date });
  const pinned = new Set(pins.map(pinRef));
  const hidden = new Set(muted);
  for (const p of pins) {
    const ref = pinRef(p);
    if (stats.has(ref) || hidden.has(ref)) continue;
    const last = [...log].reverse().find((e) => e.ref === ref);
    const src = last ? { name: last.name, per100: last.per100, lastQ: last.q } : typeof p === "object" && p.per100 ? { name: p.name, per100: p.per100, lastQ: p.lastQ } : null;
    if (src) stats.set(ref, { ref, ...src, freq: 0, mealFreq: 0, days: Infinity });
  }
  return [...stats.values()]
    .filter((s) => !hidden.has(s.ref))
    .filter((s) => !meal || s.mealFreq > 0 || pinned.has(s.ref))
    .map((s) => ({ ...s, _s: score(s) + (pinned.has(s.ref) ? 1000 : 0) }))
    .sort((a, b) => {
      const tier = (s) => (pinned.has(s.ref) ? 0 : meal && s.mealFreq > 0 ? 1 : 2);
      const ta = tier(a), tb = tier(b);
      return ta !== tb ? ta - tb : b._s - a._s;
    })
    .slice(0, limit)
    .map((s) => ({ ref: s.ref, name: s.name, per100: s.per100, lastQ: s.lastQ, pinned: pinned.has(s.ref) }));
}

// Favoris et masqués par repas (04/11/2026) : `foodMealPins` = { [repas]: [{ ref, name, per100 }] },
// `foodMealMuted` = { [repas]: [ref] }. Masquer ou épingler au goûter ne touche que le goûter.
const pinRef = (p) => (typeof p === "string" ? p : p?.ref);
export const pinsForMeal = (byMeal, meal) => (byMeal && byMeal[meal]) || [];
export const mutedForMeal = (byMeal, meal) => (byMeal && byMeal[meal]) || [];
/** Sans repas (ingrédients d'une recette) : tous les favoris, une fois chacun ; rien de masqué. */
export function allMealPins(byMeal) {
  const seen = new Map();
  for (const list of Object.values(byMeal || {})) for (const p of list) if (!seen.has(pinRef(p))) seen.set(pinRef(p), p);
  return [...seen.values()];
}
/**
 * Ingrédients proposés dans une recette (26/11/2026, demande de Yoann) : deux listes, les favoris
 * (étoiles de tous les repas) puis les habituels (le plus mangé), sans repas précis. `exclude` :
 * la `ref` de la recette en cours de modification, qui ne se propose jamais comme son propre
 * ingrédient.
 */
export function ingredientChoices(log, { pins = [], exclude = null, date } = {}) {
  const all = suggestions(log || [], { pins, ...(date ? { date } : {}) }).filter((f) => f.ref !== exclude);
  return { favoris: all.filter((f) => f.pinned), habituels: all.filter((f) => !f.pinned) };
}
/** Étoile d'un repas : ajoute la copie de l'aliment, ou la retire si elle y est déjà. */
export function togglePinIn(byMeal, meal, food) {
  const list = pinsForMeal(byMeal, meal);
  const on = list.some((p) => pinRef(p) === food.ref);
  const next = on ? list.filter((p) => pinRef(p) !== food.ref) : [...list, { ref: food.ref, name: food.name, per100: food.per100 }];
  return { ...byMeal, [meal]: next };
}
/** Corbeille d'un repas : masque l'aliment dans CE repas, et le retire de ses favoris. */
export function muteIn(mutedByMeal, pinsByMeal, meal, ref) {
  const m = mutedForMeal(mutedByMeal, meal);
  return {
    muted: m.includes(ref) ? mutedByMeal : { ...mutedByMeal, [meal]: [...m, ref] },
    pins: { ...pinsByMeal, [meal]: pinsForMeal(pinsByMeal, meal).filter((p) => pinRef(p) !== ref) },
  };
}
export const unmuteIn = (mutedByMeal, meal, ref) => ({ ...mutedByMeal, [meal]: mutedForMeal(mutedByMeal, meal).filter((r) => r !== ref) });

/**
 * Bonus à injecter dans searchCiqual : fait remonter ce que l'utilisateur mange vraiment.
 * Plafonné à 30 points — de quoi départager des résultats proches (les scores textuels
 * tournent autour de 90-200), jamais de quoi imposer un aliment hors sujet.
 */
export function searchBoost(log, { meal, date = todayKey() } = {}) {
  const stats = usageStats(log, { meal, date });
  const byCode = new Map();
  for (const s of stats.values()) {
    const m = /^ciqual:(\d+)$/.exec(s.ref);
    if (m) byCode.set(Number(m[1]), Math.min(30, score(s)));
  }
  return (code) => byCode.get(code) || 0;
}
