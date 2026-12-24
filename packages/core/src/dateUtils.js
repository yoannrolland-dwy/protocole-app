// Utilitaires de date/format — extraits de src/ui.jsx (apps/perso) le 05/08/2026, chantier
// RawCare Phase 0. Purs (aucune dépendance React/DOM), donc partageables avec un futur
// apps/public. `ui.jsx` les ré-exporte pour que rien d'autre n'ait à changer d'import.

// Formate un objet Date en "YYYY-MM-DD" à partir de ses champs LOCAUX (année/mois/jour tels
// qu'affichés sur l'appareil) — jamais `.toISOString()`, qui bascule en UTC et décale la
// date de l'écart au fuseau local (+2h en France l'été) : entre minuit et 2h du matin, ça
// faisait passer "aujourd'hui" pour "hier" partout dans l'app, y compris le découpage des
// pas synchronisés depuis Health Connect. Corrigé le 03/08/2026, trouvé en creusant un écart
// entre le nombre de pas de Samsung Health et celui affiché par PROTOCOLE.
export const localDateKey = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
// Horloge injectable (chantier T1, 04/10/2026) — RÉSERVÉE AUX TESTS. `today()`/`nowHM()`
// lisent `_now()` au lieu de `new Date()` directement : un test appelle `setClock(() => new
// Date(2026, 9, 4, 10))` pour figer la date et obtenir des sorties (prompt Coach IA,
// recommandeur) déterministes, comparables à une capture datée. Sans appel à `setClock`, le
// comportement est strictement celui d'avant (`new Date()`). L'app ne l'appelle jamais.
let _now = () => new Date();
export const setClock = (fn) => { _now = typeof fn === "function" ? fn : () => new Date(); };
export const today = () => localDateKey(_now());
// Heure locale actuelle "HH:MM" (07/08/2026) — le Coach IA n'avait jusqu'ici que la date,
// jamais l'heure : il jugeait les données "aujourd'hui" (pas, macros, eau) par rapport à la
// cible du jour ENTIER, même lancé à 8h du matin. Sert à situer l'analyse dans la journée.
export const nowHM = () => {
  const d = _now();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
// Décale une clé "YYYY-MM-DD" de `days` jours, en arithmétique LOCALE pure (construction via
// `new Date(y, m, d)`, jamais un aller-retour par un instant UTC qui redécalerait la date
// près de minuit selon le fuseau).
export const shiftDateKey = (key, days) => {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return localDateKey(dt);
};
export const fmt = (d) => { const p = d.split("-"); return `${p[2]}/${p[1]}`; };
export const round = (x, d = 1) => (x == null ? null : Math.round(x * 10 ** d) / 10 ** d);
export const longDate = (d) => new Date(d + "T12:00:00")
  .toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
export const byDate = (a, b) => a.date.localeCompare(b.date);
export const upsert = (arr, entry) => {
  const i = arr.findIndex((e) => e.date === entry.date);
  const next = [...arr];
  if (i >= 0) next[i] = { ...next[i], ...entry }; else next.push(entry);
  return next.sort(byDate);
};

// Trois utilitaires génériques ajoutés le 05/08/2026 (jalon 5) : utilisés à la fois par du
// code UI (App.jsx) et par le recommandeur/l'état des zones douloureuses (pain.js,
// recommender.js), donc partagés ici plutôt que dupliqués.
export const lastN = (arr, n) => arr.slice(-n);
export const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);
// heures décimales (7.5) → "7h30"
export const fmtHM = (dec) => {
  if (dec == null || isNaN(dec)) return "—";
  let h = Math.floor(dec + 1e-9);
  let m = Math.round((dec - h) * 60);
  if (m === 60) { h += 1; m = 0; }
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
};

const dowOf = (key) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d).getDay(); };
/** Basket prévu ce jour-là (jour hebdo fixe ou date de match) : même règle partout. */
export const isBasketPlanned = (basketSchedule, dateKey) =>
  !!(basketSchedule?.matchDates?.includes(dateKey) || basketSchedule?.weekly?.includes(dowOf(dateKey)));
