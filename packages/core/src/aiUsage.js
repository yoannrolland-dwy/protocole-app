// Consommation IA et services (14/12/2026, Réglages › Conso). Fonctions pures : le compteur par
// jour (`aiUsage`), sa reconstitution partielle depuis la conversation de Jeffrey, et le résumé
// affiché (moyenne des 4 dernières semaines complètes, détail par semaine, 7 derniers jours, jour
// le plus chargé, détail par modèle et par usage).
//
// Trois choses à ne jamais mélanger :
// - l'USAGE OBSERVÉ (requêtes, jetons), compté par l'app à chaque tentative HTTP ;
// - le COÛT ESTIMÉ au tarif API (table PRICING, ou coût renvoyé par LiteLLM) ;
// - le MONTANT FACTURÉ, que seule une facture connaît : « inconnu » tant qu'aucune source ne le donne.
// Une valeur inconnue reste `null` (jamais 0), et un total qui en contient une est signalé.
//
// Jours et semaines en Europe/Paris, quel que soit le fuseau de l'appareil. Semaine = lundi → dimanche.

export const USAGE_KEEP_DAYS = 100;
export const USAGE_SCHEMA = 1;

const PARIS = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" });

/** Jour « AAAA-MM-JJ » à Paris pour un instant (Date ou nombre). */
export const parisDay = (at) => PARIS.format(at instanceof Date ? at : new Date(at));

const toUTC = (key) => { const [y, m, d] = key.split("-").map(Number); return Date.UTC(y, m - 1, d); };
const fromUTC = (ms) => new Date(ms).toISOString().slice(0, 10);
/** Décale une clé de jour (arithmétique de calendrier pure, sans fuseau). */
export const addDays = (key, n) => fromUTC(toUTC(key) + n * 86400000);
/** Lundi de la semaine d'un jour. */
export const mondayOf = (key) => {
  const dow = (new Date(toUTC(key)).getUTCDay() + 6) % 7; // 0 = lundi
  return addDays(key, -dow);
};

// --- Ce qu'est une requête ------------------------------------------------------------------

/** Type d'usage d'une requête Messages, d'après son corps : image, lecture web ou texte. */
export function classifyBody(body) {
  const msgs = Array.isArray(body?.messages) ? body.messages : [];
  const hasImage = msgs.some((m) => Array.isArray(m?.content) && m.content.some((b) => b?.type === "image"));
  if (hasImage) return "image";
  if (Array.isArray(body?.tools) && body.tools.some((t) => /^web_fetch/.test(String(t?.type || t?.name || "")))) return "web";
  return "texte";
}

/** Fournisseur vu par l'app : LiteLLM, Anthropic en direct, ou inconnu. */
export const normProvider = (p) => (p === "litellm" ? "litellm" : p === "anthropic" ? "anthropic" : "inconnu");

const rowKey = (r) => [r.provider, r.model || "?", r.kind, r.feature, r.ctx].join("|");
// `net` : tentatives restées sans aucune réponse (hors ligne, délai) — à part, hors `n`.
const emptyCounters = () => ({ n: 0, ok: 0, err: 0, rep: 0, rel: 0, tin: 0, tout: 0, tokN: 0, cents: 0, centsN: 0, net: 0 });

/**
 * Ajoute UNE tentative HTTP au compteur et rend un nouvel état (l'ancien n'est pas modifié).
 * `rec` = { provider, model, kind, feature, ctx, outcome: "ok"|"erreur"|"reseau", reprise, relance, usage, cents }.
 * - reseau : aucune réponse reçue (hors ligne, délai dépassé) ; compté dans `net`, pas dans les
 *   requêtes (elle n'a peut-être jamais atteint le serveur) ;
 * - reprise : nouvel essai après une erreur passagère, ou bascule sur le modèle de secours ;
 * - relance : nouvelle demande payée après une réponse muette (Jeffrey) ;
 * - jetons comptés seulement s'ils sont connus (réponse réussie avec `usage`) ;
 * - coût compté seulement s'il est connu (`cents` nombre fini), sinon la requête reste « coût inconnu ».
 */
export function addAttempt(state, rec, at = new Date(), keepDays = USAGE_KEEP_DAYS) {
  const base = state && typeof state === "object" && state.days && typeof state.days === "object"
    ? state : { v: USAGE_SCHEMA, since: new Date(at).toISOString(), days: {} };
  const day = parisDay(at);
  const r = {
    provider: normProvider(rec?.provider), model: String(rec?.model || "?"), kind: rec?.kind || "texte",
    feature: rec?.feature || "autre", ctx: rec?.ctx || "app",
  };
  const k = rowKey(r);
  const rows = { ...(base.days[day] || {}) };
  const c = { ...emptyCounters(), ...r, ...(rows[k] || {}) };
  if (rec?.outcome === "reseau") {
    c.net += 1;
    rows[k] = c;
    const oldest0 = addDays(day, -(keepDays - 1));
    const days0 = Object.fromEntries(Object.entries({ ...base.days, [day]: rows }).filter(([d]) => d >= oldest0));
    return { v: USAGE_SCHEMA, since: base.since || new Date(at).toISOString(), days: days0 };
  }
  c.n += 1;
  if (rec?.outcome === "ok") c.ok += 1; else c.err += 1;
  if (rec?.reprise) c.rep += 1;
  if (rec?.relance) c.rel += 1;
  const u = rec?.usage;
  if (rec?.outcome === "ok" && u && (Number.isFinite(u.input_tokens) || Number.isFinite(u.output_tokens))) {
    c.tin += (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
    c.tout += u.output_tokens || 0;
    c.tokN += 1;
  }
  if (Number.isFinite(rec?.cents) && rec.cents >= 0) { c.cents += rec.cents; c.centsN += 1; }
  rows[k] = c;
  const oldest = addDays(day, -(keepDays - 1));
  const days = Object.fromEntries(Object.entries({ ...base.days, [day]: rows }).filter(([d]) => d >= oldest));
  return { v: USAGE_SCHEMA, since: base.since || new Date(at).toISOString(), days };
}

/** État neuf qui ne compte encore rien : fixe le début de la période mesurée. */
export const startUsage = (at = new Date()) => ({ v: USAGE_SCHEMA, since: new Date(at).toISOString(), days: {} });

// --- Reconstitution partielle (avant le compteur) ------------------------------------------

/**
 * Reconstitue, jour par jour, les réponses de Jeffrey gardées dans `jeffreyLog` (30 jours) AVANT
 * `beforeDay` : modèle et coût de chaque réponse, sans jetons, sans erreurs ni reprises, sans la
 * photo d'un plat, la carte resto ni le versement au carnet demandé par JEFFREY. Partiel par nature.
 * Le fournisseur se déduit du nom du modèle (« fournisseur/modèle » = LiteLLM).
 * → { from, days: { [jour]: rows } } ; `from` = premier jour gardé dans la conversation (avant lui,
 * rien ne dit si Jeffrey a servi : indisponible), null s'il n'y en a aucun.
 */
export function reconstructFromJeffreyLog(jeffreyLog, beforeDay, todayKey, keepDays = 30) {
  const oldest = addDays(todayKey, -keepDays);
  const days = {};
  const kept = Object.keys(jeffreyLog || {}).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= oldest && d < (beforeDay || "")).sort();
  const from = kept[0] || null;
  if (!from) return { from: null, days };
  for (const [day, entries] of Object.entries(jeffreyLog || {})) {
    if (day < from || day >= beforeDay || !Array.isArray(entries)) continue;
    for (const e of entries) {
      if (e?.role !== "assistant" || !e.meta) continue;
      const model = String(e.meta.model || "?");
      const provider = model.includes("/") ? "litellm" : model === "?" ? "inconnu" : "anthropic";
      const r = { provider, model, kind: "texte", feature: "jeffrey", ctx: "?", src: "reconstitue" };
      const k = rowKey(r);
      days[day] = days[day] || {};
      const c = days[day][k] || { ...emptyCounters(), ...r };
      // Réussite, erreur, reprise, jetons : inconnus ici (`ok` reste 0, `rec` compte ces requêtes).
      c.n += 1; c.rec = (c.rec || 0) + 1;
      if (Number.isFinite(e.meta.cents)) { c.cents += e.meta.cents; c.centsN += 1; }
      days[day][k] = c;
    }
  }
  return { from, days };
}

// --- Données du serveur LiteLLM (format demandé à Codex, voir docs/suivi-serveur) ---------------

/**
 * Lit la réponse agrégée du serveur → { from, to, days: { [jour]: rows }, observed, quotas, invoices,
 * upstream, generatedAt, asked, lastEntry, coverage }.
 * Chaque ligne du serveur devient une ligne `provider: "litellm"` ; le fournisseur derrière LiteLLM
 * (`fournisseur`) est gardé à part, pour information : la même requête n'est jamais comptée deux fois.
 *
 * Couverture, par type d'usage (relevé de Codex du 14/12/2026, `ranges`) :
 * - `couvre_par_type.texte` / `.voix` (`du`, `au`) : ce type est COUVERT ces jours-là (un jour sans ligne
 *   y vaut vraiment 0) ; ancien relevé sans `couvre_par_type` : `couvre` vaut pour tous les types ;
 * - hors de cette plage (ou plage à null) : un type n'est qu'OBSERVÉ les jours où il a une ligne
 *   (`observed[type]`), et INDISPONIBLE les autres jours. `periode_demandee` n'est PAS une couverture :
 *   un jour examiné sans entrée ne prouve pas qu'il n'y a pas eu d'usage.
 */
/**
 * Dates à demander à la route du serveur (16/12/2026, bornes incluses, heure de Paris) : du lundi
 * d'il y a quatre semaines (début de la moyenne) à aujourd'hui, jamais plus de 100 jours (limite
 * de la route).
 */
export function serverRequestRange(now = new Date()) {
  const au = parisDay(now);
  const start = addDays(mondayOf(au), -28);
  const floor = addDays(au, -(USAGE_KEEP_DAYS - 1));
  return { du: start > floor ? start : floor, au };
}

export function readServerUsage(json) {
  if (!json || typeof json !== "object" || !Array.isArray(json.jours)) return null;
  const days = {};
  const upstream = {};
  const observed = {};
  const num = (v) => (Number.isFinite(v) ? v : null);
  for (const j of json.jours) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(j?.date || ""))) continue;
    const kind = j.type === "voix" ? "voix" : j.type === "image" ? "image" : j.type === "web" ? "web" : "texte";
    const r = { provider: "litellm", model: String(j.modele || "?"), kind, feature: kind === "voix" ? "voix" : "serveur", ctx: "serveur" };
    const k = rowKey(r);
    days[j.date] = days[j.date] || {};
    const c = days[j.date][k] || { ...emptyCounters(), ...r };
    const n = num(j.requetes) || 0;
    c.n += n;
    c.ok += num(j.reussies) ?? n - (num(j.erreurs) || 0);
    c.err += num(j.erreurs) || 0;
    if (num(j.jetons_entree) != null || num(j.jetons_sortie) != null) {
      c.tin += num(j.jetons_entree) || 0; c.tout += num(j.jetons_sortie) || 0; c.tokN += num(j.reussies) ?? n;
    }
    if (num(j.cout_estime_usd) != null) { c.cents += j.cout_estime_usd * 100; c.centsN += n; }
    if (num(j.caracteres) != null) c.chars = (c.chars || 0) + j.caracteres;
    // Service derrière LiteLLM, porté par la ligne : le résumé ne l'annonce que pour les lignes retenues.
    if (j.fournisseur) c.up = { ...(c.up || {}), [j.fournisseur]: ((c.up || {})[j.fournisseur] || 0) + n };
    days[j.date][k] = c;
    observed[kind] = observed[kind] || [];
    if (!observed[kind].includes(j.date)) observed[kind].push(j.date);
    if (j.fournisseur) {
      const u = upstream[j.fournisseur] || { n: 0 };
      u.n += n;
      upstream[j.fournisseur] = u;
    }
  }
  for (const k of Object.keys(observed)) observed[k].sort();
  const dayOrNull = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? v : null);
  // Couverture par type (format validé par Codex le 14/12/2026) : `couvre_par_type.texte` et
  // `couvre_par_type.voix`, bornes incluses, heure de Paris, `au` = dernier jour clos et vérifié.
  // Une plage n'est retenue que si ses deux bornes sont là (pas de « jusqu'à aujourd'hui » implicite,
  // qui donnerait de faux zéros sur un jour en cours). Ancien relevé sans `couvre_par_type` : `couvre`,
  // s'il est renseigné, vaut pour tous les types (comportement d'avant, `au` absent = aujourd'hui).
  const legacy = dayOrNull(json.couvre?.du) ? { from: json.couvre.du, to: dayOrNull(json.couvre?.au) } : null;
  const perType = json.couvre_par_type && typeof json.couvre_par_type === "object" ? json.couvre_par_type : null;
  const rangeOf = (t) => {
    const du = dayOrNull(t?.du), au = dayOrNull(t?.au);
    return du && au && du <= au ? { from: du, to: au } : null;
  };
  const ranges = perType ? { texte: rangeOf(perType.texte), voix: rangeOf(perType.voix) } : { texte: legacy, voix: legacy };
  return {
    from: legacy?.from || null, to: legacy?.to || null, ranges, days, upstream, observed,
    quotas: Array.isArray(json.quotas) ? json.quotas : [],
    invoices: Array.isArray(json.facture) ? json.facture : [],
    // Pour l'affichage seulement (jamais pour décider d'une couverture).
    generatedAt: typeof json.genere === "string" ? json.genere : null,
    asked: { from: dayOrNull(json.periode_demandee?.du), to: dayOrNull(json.periode_demandee?.au) },
    lastEntry: dayOrNull(json.derniere_entree),
    coverage: typeof json.couverture === "string" ? json.couverture : null,
  };
}

// --- Résumé ---------------------------------------------------------------------------------

export function sumRows(rows) {
  const t = emptyCounters();
  for (const r of rows) for (const f of Object.keys(t)) t[f] += r[f] || 0;
  // Requêtes reconstituées : comptées dans `n`, mais ni réussies ni en erreur (inconnu).
  t.rec = rows.reduce((a, r) => a + (r.rec || 0), 0);
  // Caractères lus par la voix (serveur seulement) : null tant qu'aucune ligne ne les donne.
  t.chars = rows.some((r) => Number.isFinite(r.chars)) ? rows.reduce((a, r) => a + (r.chars || 0), 0) : null;
  // Requêtes au coût inconnu, et réussies sans jetons connus : signalées, jamais comptées pour 0.
  t.centsMissing = Math.max(0, t.n - t.centsN);
  t.tokMissing = Math.max(0, t.ok - t.tokN);
  return t;
}

/**
 * Lignes retenues pour un jour, sans double compte :
 * - jour couvert par le serveur : LiteLLM vient du serveur (le compteur local reste en contrôle) ;
 *   Anthropic en direct vient toujours du compteur local (le serveur LiteLLM ne le voit pas) ;
 * - jour mesuré par l'app : compteur local ;
 * - sinon, reconstitution partielle de Jeffrey s'il y en a une ;
 * - sinon : indisponible.
 * La voix a son propre statut (`voice`), car le téléphone ne la compte pas : « serveur » (jour couvert,
 * 0 possible), « observe » (jour hors couverture où le serveur a vu de la voix) ou « indispo ». Un jour
 * où la voix est seulement observée ne devient jamais « serveur » pour le texte, et les lignes texte
 * du serveur hors couverture ne sont ni substituées ni ajoutées (pas de faux zéro, pas de double compte).
 * Elles restent visibles à part (16/12/2026, demande de Codex validée par Yoann) : `serverText` =
 * « observe » (lignes texte du serveur ce jour-là, le téléphone reste le chiffre retenu), « indispo »
 * (aucune ligne) ou « serveur » (jour couvert) ; null sans relevé. Le jour courant est `partial`.
 * → { status: "serveur"|"mesure"|"partiel"|"indispo"|"futur", rows, control, voice: { status, rows },
 *     serverText: { status, rows, partial } | null }
 * (`rows` = texte retenu + voix retenue.)
 */
export function dayView(day, { local, measuredFrom, reconstructed, server, todayKey }) {
  if (day > todayKey) return { status: "futur", rows: [], voice: { status: "futur", rows: [] }, serverText: null };
  const localRows = measuredFrom && day >= measuredFrom ? Object.values(local?.days?.[day] || {}) : null;
  const sRows = Object.values(server?.days?.[day] || {});
  const sVoice = sRows.filter((r) => r.kind === "voix");
  const covers = (rg) => !!(rg && day >= rg.from && day <= (rg.to || todayKey));
  const textIn = covers(server?.ranges?.texte);
  const voiceIn = covers(server?.ranges?.voix);
  const voice = voiceIn ? { status: "serveur", rows: sVoice }
    : sVoice.length ? { status: "observe", rows: sVoice }
      : { status: "indispo", rows: [] };
  const sText = sRows.filter((r) => r.kind !== "voix");
  const serverText = !server ? null
    : { status: textIn ? "serveur" : sText.length ? "observe" : "indispo", rows: textIn ? [] : sText, partial: day === todayKey };
  const withVoice = (status, rows, extra) => ({ status, rows: [...rows, ...voice.rows], ...extra, voice, serverText });
  if (textIn) {
    // Texte couvert : le relevé serveur fait référence pour LiteLLM (photo et lecture web y sont rangées
    // avec le texte), le compteur du téléphone reste en contrôle ; Anthropic en direct reste au téléphone.
    const direct = (localRows || []).filter((r) => r.provider !== "litellm");
    const control = localRows ? sumRows(localRows.filter((r) => r.provider === "litellm")).n : null;
    return withVoice("serveur", [...sText, ...direct], { control });
  }
  if (localRows) return withVoice("mesure", localRows);
  if (reconstructed?.from && day >= reconstructed.from) {
    return withVoice("partiel", Object.values(reconstructed.days[day] || {}));
  }
  return withVoice("indispo", []);
}

const COVERED = new Set(["serveur", "mesure", "partiel"]);

function periodOf(days, ctx) {
  const views = days.map((d) => ({ day: d, ...dayView(d, ctx) }));
  const counts = { serveur: 0, mesure: 0, partiel: 0, indispo: 0, futur: 0 };
  for (const v of views) counts[v.status] += 1;
  const rows = views.flatMap((v) => v.rows);
  const covered = views.filter((v) => COVERED.has(v.status)).length;
  // La voix n'est vue que par le serveur : comptée à part. `totals` = tout ce qui a été vu (couvert +
  // observé) ; `coveredTotals` = jours couverts seulement, les seuls qui permettent une moyenne (un
  // jour observé est par construction un jour d'usage : le ramener à 7 jours gonflerait le chiffre).
  const isVoice = (r) => r.kind === "voix";
  const vCovered = views.filter((v) => v.voice.status === "serveur");
  const vObserved = views.filter((v) => v.voice.status === "observe");
  const voice = {
    covered: vCovered.length, observed: vObserved.length, observedDays: vObserved.map((v) => v.day),
    totals: sumRows(rows.filter(isVoice)),
    coveredTotals: sumRows(vCovered.flatMap((v) => v.voice.rows)),
  };
  // Texte vu par le serveur hors de sa couverture (16/12/2026) : affiché à part, jamais additionné.
  const past = views.filter((v) => v.serverText);
  const sObs = past.filter((v) => v.serverText.status === "observe");
  const serverText = past.length ? {
    outside: past.filter((v) => v.serverText.status !== "serveur").length,
    observed: sObs.length, observedDays: sObs.map((v) => v.day),
    indispo: past.filter((v) => v.serverText.status === "indispo").length,
    todayPartial: sObs.some((v) => v.serverText.partial),
    totals: sumRows(sObs.flatMap((v) => v.serverText.rows)),
  } : null;
  return { from: days[0], to: days[days.length - 1], counts, covered, totals: sumRows(rows.filter((r) => !isVoice(r))), voice, serverText, rows, views };
}

function groupBy(rows, keyOf) {
  const m = new Map();
  for (const r of rows) {
    const k = keyOf(r);
    m.set(k, [...(m.get(k) || []), r]);
  }
  // `deduced` : au moins une ligne reconstituée, dont le fournisseur est déduit du nom du modèle.
  return [...m.entries()].map(([key, rs]) => ({ key, sample: rs[0], deduced: rs.some((r) => r.src === "reconstitue"), ...sumRows(rs) }))
    .sort((a, b) => b.n - a.n);
}

/** Vrai pour une requête lancée sans que Monsieur la demande à l'écran, ou app fermée. */
export const isAutomatic = (r) => r.ctx === "fond" || r.ctx === "jeffrey" || r.feature === "brief" || r.feature === "memoire";

/**
 * Résumé affiché dans Réglages › Conso.
 * `local` : état `aiUsage` ; `jeffreyLog` : pour la reconstitution ; `server` : réponse lue par
 * `readServerUsage`, ou null tant que le serveur n'est pas branché.
 */
export function summarizeUsage({ local, jeffreyLog, server = null, now = new Date() }) {
  const todayKey = parisDay(now);
  const keepFrom = addDays(todayKey, -(USAGE_KEEP_DAYS - 1));
  const since = local?.since ? parisDay(new Date(local.since)) : null;
  const measuredFrom = since ? (since > keepFrom ? since : keepFrom) : null;
  const reconstructed = reconstructFromJeffreyLog(jeffreyLog, measuredFrom || addDays(todayKey, 1), todayKey);
  const ctx = { local, measuredFrom, reconstructed, server, todayKey };

  const monday = mondayOf(todayKey);
  const weeks = [4, 3, 2, 1].map((k) => {
    const start = addDays(monday, -7 * k);
    return { start, end: addDays(start, 6), ...periodOf(Array.from({ length: 7 }, (_, i) => addDays(start, i)), ctx) };
  });
  const four = periodOf(Array.from({ length: 28 }, (_, i) => addDays(addDays(monday, -28), i)), ctx);
  const perWeek = (f) => (four.covered ? (four.totals[f] * 7) / four.covered : null);
  // Réussites, erreurs, reprises, relances et jetons ne sont connus que les jours mesurés ou vus par
  // le serveur (la reconstitution ne les a pas) : moyennés sur ces jours-là seulement, et inconnus
  // (null) s'il n'y en a aucun.
  const exactDays = four.counts.mesure + four.counts.serveur;
  const exact = (f) => (exactDays ? (four.totals[f] * 7) / exactDays : null);
  const average = four.covered ? {
    covered: four.covered, counts: four.counts, exactDays,
    n: perWeek("n"), ok: exact("ok"), err: exact("err"), rep: exact("rep"), rel: exact("rel"), net: exact("net"),
    tin: four.totals.tokN ? exact("tin") : null, tout: four.totals.tokN ? exact("tout") : null,
    cents: four.totals.centsN ? perWeek("cents") : null,
    centsPartial: four.totals.centsMissing > 0,
    tokPartial: four.totals.tokMissing > 0,
  } : null;
  // Voix : moyenne sur les jours COUVERTS par le serveur seulement (null sinon, même s'il y a des jours
  // observés : ceux-là sont donnés en total, sans moyenne).
  const voiceAverage = four.voice.covered ? {
    covered: four.voice.covered,
    n: (four.voice.coveredTotals.n * 7) / four.voice.covered,
    chars: four.voice.coveredTotals.chars == null ? null : (four.voice.coveredTotals.chars * 7) / four.voice.covered,
  } : null;

  const last7 = periodOf(Array.from({ length: 7 }, (_, i) => addDays(todayKey, i - 6)), ctx);

  // Jour le plus chargé, sur toute la période couverte (mesurée, serveur ou reconstituée).
  const firstDay = [measuredFrom, reconstructed.from, server?.ranges?.texte?.from].filter(Boolean).sort()[0] || todayKey;
  let peak = null;
  for (let d = firstDay; d <= todayKey; d = addDays(d, 1)) {
    const v = dayView(d, ctx);
    if (!COVERED.has(v.status)) continue;
    // Requêtes aux modèles (texte, image, lecture web) ; la voix est donnée à côté.
    const n = sumRows(v.rows.filter((r) => r.kind !== "voix")).n;
    // Voix du même jour : connue s'il est couvert (0 possible) ou observé, sinon null (indisponible).
    const voix = v.voice.status === "serveur" || v.voice.status === "observe" ? sumRows(v.voice.rows).n : null;
    if (n > 0 && (!peak || n >= peak.n)) peak = { day: d, n, voix, voixStatus: v.voice.status, status: v.status };
  }

  // Détails (par modèle, par usage) : 4 semaines complètes ET semaine en cours, pour qu'ils ne
  // restent pas vides la première semaine du compteur.
  const detailDays = [];
  for (let d = addDays(monday, -28); d <= todayKey; d = addDays(d, 1)) detailDays.push(d);
  const detail = periodOf(detailDays, ctx);
  const byRoute = groupBy(detail.rows, (r) => `${r.provider}|${r.model}|${r.kind}`);
  // Par usage : le serveur ne sait pas pourquoi une requête est partie ; ce détail vient donc du
  // compteur du téléphone (et de la reconstitution), plus la voix vue par le serveur.
  const phone = periodOf(detailDays, { ...ctx, server: null });
  const featureRows = [...phone.rows, ...detail.rows.filter((r) => r.kind === "voix")];
  const byFeature = groupBy(featureRows, (r) => r.feature);
  const automatic = sumRows(phone.rows.filter(isAutomatic));

  return {
    today: todayKey, measuredFrom, reconstructedFrom: reconstructed.from,
    server: server ? {
      from: server.from, to: server.to, generatedAt: server.generatedAt || null,
      ranges: server.ranges || { texte: null, voix: null },
      asked: server.asked || null, lastEntry: server.lastEntry || null,
      observed: server.observed || {}, coverage: server.coverage || null,
    } : null,
    // Voix vue par le serveur sur la période des détails : couverte et/ou seulement observée.
    voiceSeen: {
      ...detail.voice.totals, covered: detail.voice.covered, observed: detail.voice.observed, observedDays: detail.voice.observedDays,
      observedN: detail.voice.totals.n - detail.voice.coveredTotals.n,
    },
    average, voiceAverage, weeks, last7, peak, byRoute, byFeature, automatic,
    window: { from: four.from, to: four.to, counts: four.counts, totals: four.totals },
    detail: { from: detail.from, to: detail.to },
    // Service derrière LiteLLM : seulement pour les lignes retenues sur la période des détails (une
    // ligne texte hors couverture, ou un jour sorti de la fenêtre, n'y figure pas).
    upstream: detail.rows.reduce((acc, r) => {
      for (const [p, n] of Object.entries(r.up || {})) acc[p] = { n: (acc[p]?.n || 0) + n };
      return acc;
    }, {}),
    quotas: server?.quotas || [], invoices: server?.invoices || [],
  };
}
