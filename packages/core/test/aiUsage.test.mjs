// Consommation IA et services (14/12/2026, Réglages › Conso) : compteur, reconstitution, résumé.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parisDay, mondayOf, addDays, classifyBody, addAttempt, startUsage, reconstructFromJeffreyLog,
  readServerUsage, summarizeUsage,
} from "../src/aiUsage.js";
import { callClaude, streamClaude, setUsageHook } from "../src/coach/claudeApi.js";

const at = (iso) => new Date(iso);
const sonnet = "anthropic/claude-sonnet-5-5";
const jeffreyOk = { provider: "litellm", model: sonnet, kind: "texte", feature: "jeffrey", ctx: "app", outcome: "ok", usage: { input_tokens: 1000, output_tokens: 200 }, cents: 0.4 };

test("Jours et semaines en Europe/Paris, quel que soit le fuseau de l'appareil", () => {
  assert.equal(parisDay(at("2026-12-14T23:30:00Z")), "2026-12-15", "minuit et demi à Paris (UTC+1)");
  assert.equal(parisDay(at("2026-07-01T22:30:00Z")), "2026-07-02", "été : UTC+2");
  assert.equal(mondayOf("2026-12-16"), "2026-12-14");
  assert.equal(mondayOf("2026-12-14"), "2026-12-14");
  assert.equal(mondayOf("2026-12-13"), "2026-12-07", "le dimanche appartient à la semaine qui finit");
  assert.equal(addDays("2026-03-28", 2), "2026-03-30", "passage à l'heure d'été sans décalage");
});

test("Type d'usage : image, lecture web, texte", () => {
  assert.equal(classifyBody({ messages: [{ role: "user", content: [{ type: "image" }, { type: "text", text: "x" }] }] }), "image");
  assert.equal(classifyBody({ messages: [{ role: "user", content: "x" }], tools: [{ type: "web_fetch_20250910", name: "web_fetch" }] }), "web");
  assert.equal(classifyBody({ messages: [{ role: "user", content: "x" }] }), "texte");
});

test("Compteur : réussites, erreurs, reprises, relances, jetons et coût inconnu jamais comptés pour 0", () => {
  let s = startUsage(at("2026-12-09T08:00:00Z"));
  s = addAttempt(s, jeffreyOk, at("2026-12-09T09:00:00Z"));
  s = addAttempt(s, { ...jeffreyOk, outcome: "erreur", usage: null, cents: null }, at("2026-12-09T09:01:00Z"));
  s = addAttempt(s, { ...jeffreyOk, reprise: true }, at("2026-12-09T09:02:00Z"));
  s = addAttempt(s, { ...jeffreyOk, relance: true, cents: null }, at("2026-12-09T09:03:00Z"));
  const rows = Object.values(s.days["2026-12-09"]);
  assert.equal(rows.length, 1, "même fournisseur, modèle, type, usage et contexte : une seule ligne");
  const r = rows[0];
  assert.deepEqual([r.n, r.ok, r.err, r.rep, r.rel], [4, 3, 1, 1, 1]);
  assert.equal(r.tin, 3000); assert.equal(r.tout, 600); assert.equal(r.tokN, 3);
  assert.equal(r.centsN, 2, "deux coûts connus seulement");
  assert.ok(Math.abs(r.cents - 0.8) < 1e-9);
  assert.equal(s.since, "2026-12-09T08:00:00.000Z", "le début de période ne bouge pas");
});

test("Sans aucune réponse (hors ligne) : compté à part, jamais comme une requête", () => {
  let s = startUsage(at("2026-12-09T08:00:00Z"));
  for (let i = 0; i < 3; i++) s = addAttempt(s, { ...jeffreyOk, outcome: "reseau", usage: null, cents: null, reprise: i > 0 }, at("2026-12-09T09:00:00Z"));
  const r = Object.values(s.days["2026-12-09"])[0];
  assert.deepEqual([r.n, r.err, r.net], [0, 0, 3]);
});

test("Jours seulement reconstitués : erreurs, reprises et jetons inconnus, pas 0", () => {
  const jeffreyLog = { "2026-11-20": [{ role: "assistant", meta: { model: sonnet, cents: 2 } }] };
  const sum = summarizeUsage({ local: startUsage(at("2026-12-16T08:00:00Z")), jeffreyLog, now: NOW });
  assert.equal(sum.average.exactDays, 0);
  assert.equal(sum.average.n, 7 / sum.average.covered);
  assert.deepEqual([sum.average.err, sum.average.rep, sum.average.tin, sum.average.tout], [null, null, null, null]);
  assert.equal(sum.byRoute[0].deduced, true, "fournisseur déduit du nom du modèle");
});

test("Compteur : 100 jours gardés, les plus anciens oubliés", () => {
  let s = addAttempt(null, jeffreyOk, at("2026-08-01T10:00:00Z"));
  s = addAttempt(s, jeffreyOk, at("2026-12-09T10:00:00Z"));
  assert.deepEqual(Object.keys(s.days), ["2026-12-09"]);
  assert.ok(s.since.startsWith("2026-08-01"), "un compteur absent démarre à sa première requête");
});

// Scénario commun : on est le mercredi 16/12/2026. Compteur installé le mercredi 09/12 ;
// conversation de Jeffrey gardée seulement depuis le 08/12. Semaines complètes : 16/11 → 13/12.
const NOW = at("2026-12-16T11:00:00Z");
function scenario() {
  let s = startUsage(at("2026-12-09T07:00:00Z"));
  for (let i = 0; i < 3; i++) s = addAttempt(s, jeffreyOk, at("2026-12-09T10:00:00Z"));
  s = addAttempt(s, { ...jeffreyOk, outcome: "erreur", usage: null, cents: null }, at("2026-12-09T10:05:00Z"));
  // Tâche automatique : brief écrit par la page sans écran, app fermée.
  s = addAttempt(s, { ...jeffreyOk, feature: "brief", ctx: "fond" }, at("2026-12-10T06:30:00Z"));
  // Photo d'un plat, coût inconnu.
  s = addAttempt(s, { ...jeffreyOk, kind: "image", feature: "photo", cents: null }, at("2026-12-11T12:00:00Z"));
  // Cette semaine (hors moyenne) : un pic de 6 requêtes.
  for (let i = 0; i < 6; i++) s = addAttempt(s, jeffreyOk, at("2026-12-15T10:00:00Z"));
  const jeffreyLog = {
    "2026-12-08": [{ role: "user", text: "?" }, { role: "assistant", meta: { model: sonnet, cents: 1.5 } }, { role: "assistant", meta: { model: sonnet, cents: 0.5 } }],
    // Le jour mesuré n'est jamais repris de la conversation (pas de double compte).
    "2026-12-09": [{ role: "assistant", meta: { model: sonnet, cents: 9 } }],
  };
  return { local: s, jeffreyLog };
}

test("Semaine aux données manquantes : période couverte affichée, moyenne sur les jours couverts", () => {
  const sum = summarizeUsage({ ...scenario(), now: NOW });
  assert.equal(sum.today, "2026-12-16");
  assert.equal(sum.measuredFrom, "2026-12-09");
  assert.equal(sum.reconstructedFrom, "2026-12-08");
  assert.deepEqual(sum.weeks.map((w) => w.start), ["2026-11-16", "2026-11-23", "2026-11-30", "2026-12-07"]);
  assert.deepEqual(sum.weeks.slice(0, 3).map((w) => w.covered), [0, 0, 0], "trois semaines indisponibles");
  const w4 = sum.weeks[3];
  assert.deepEqual(w4.counts, { serveur: 0, mesure: 5, partiel: 1, indispo: 1, futur: 0 });
  // 2 réponses reconstituées le 08 + 4 tentatives le 09 + brief le 10 + photo le 11.
  assert.equal(w4.totals.n, 8);
  assert.equal(w4.totals.err, 1);
  assert.equal(sum.average.covered, 6, "6 jours couverts sur 28");
  assert.equal(sum.average.exactDays, 5, "erreurs et jetons : sur les 5 jours mesurés seulement");
  assert.ok(Math.abs(sum.average.err - 7 / 5) < 1e-9);
  assert.equal(w4.totals.rec, 2, "2 requêtes reconstituées, ni réussies ni en erreur");
  assert.equal(w4.totals.ok + w4.totals.err + w4.totals.rec, w4.totals.n);
  assert.ok(Math.abs(sum.average.n - (8 * 7) / 6) < 1e-9, "ramené à une semaine de 7 jours");
  assert.equal(sum.average.centsPartial, true, "erreur et photo au coût inconnu signalés");
  // Coût connu : 2 (reconstitué) + 3 × 0,4 + 0,4 (brief) ; le 9 ¢ du jour mesuré n'est pas repris.
  assert.ok(Math.abs(sum.window.totals.cents - 3.6) < 1e-9);
});

test("Tâche automatique comptée une fois, et à part", () => {
  const sum = summarizeUsage({ ...scenario(), now: NOW });
  assert.equal(sum.automatic.n, 1);
  const brief = sum.byFeature.find((f) => f.key === "brief");
  assert.equal(brief.n, 1);
  // Détails : 4 semaines + semaine en cours (les 6 requêtes du 15/12 comprises).
  assert.deepEqual(sum.detail, { from: "2026-11-16", to: "2026-12-16" });
  assert.equal(sum.byFeature.reduce((a, f) => a + f.n, 0), sum.window.totals.n + 6, "chaque requête dans un seul usage");
  const image = sum.byRoute.find((r) => r.key === `litellm|${sonnet}|image`);
  assert.equal(image.n, 1);
});

test("Sept derniers jours et jour le plus chargé", () => {
  const sum = summarizeUsage({ ...scenario(), now: NOW });
  assert.equal(sum.last7.from, "2026-12-10");
  assert.equal(sum.last7.totals.n, 8, "brief + photo + 6 cette semaine");
  assert.deepEqual(sum.peak, { day: "2026-12-15", n: 6, voix: null, voixStatus: "indispo", status: "mesure" });
});

// Relevé partiel (format du 14/12/2026) : `couvre` à null, voix observée certains jours seulement.
// Chiffres et dates inventés.
const partialVoice = () => readServerUsage({
  schema: 1, fuseau: "Europe/Paris", genere: "2026-12-16T06:00:00+00:00",
  couvre: { du: null, au: null }, couverture: "observations_partielles_voix_seulement",
  periode_demandee: { du: "2026-11-11", au: "2026-12-16" }, derniere_entree: "2026-12-11",
  jours: [
    { date: "2026-11-17", cle: "voix", type: "voix", modele: "protocole/jeffrey", fournisseur: "Voix maison", requetes: 2, reussies: 2, erreurs: 0, caracteres: null, cout_estime_usd: null },
    { date: "2026-12-11", cle: "voix", type: "voix", modele: "protocole/jeffrey", fournisseur: "Voix maison", requetes: 5, reussies: 4, erreurs: 1, caracteres: null, cout_estime_usd: null },
    // Texte hors couverture : ni substitué au compteur du téléphone, ni ajouté.
    { date: "2026-12-11", cle: "texte", type: "texte", modele: sonnet, fournisseur: "anthropic", requetes: 40, reussies: 40, erreurs: 0 },
  ],
  quotas: [], facture: [],
});

test("Relevé partiel : voix observée à part, texte du téléphone intact, pas de moyenne inventée", () => {
  const server = partialVoice();
  assert.equal(server.from, null);
  assert.deepEqual(server.observed.voix, ["2026-11-17", "2026-12-11"]);
  assert.deepEqual(server.asked, { from: "2026-11-11", to: "2026-12-16" });
  assert.equal(server.lastEntry, "2026-12-11");
  const base = scenario();
  const withS = summarizeUsage({ ...base, server, now: NOW });
  const without = summarizeUsage({ ...base, server: null, now: NOW });
  // Tout le texte est celui du téléphone, à l'identique.
  assert.deepEqual(withS.window.totals, without.window.totals);
  assert.deepEqual(withS.last7.totals, without.last7.totals);
  assert.deepEqual(withS.average, without.average);
  assert.deepEqual(withS.weeks.map((w) => [w.counts, w.totals]), without.weeks.map((w) => [w.counts, w.totals]));
  assert.ok(withS.weeks.every((w) => w.counts.serveur === 0), "aucun jour ne devient « serveur »");
  // Voix : observée, jamais ramenée à une semaine.
  assert.equal(withS.voiceAverage, null);
  assert.equal(withS.voiceSeen.n, 7);
  assert.deepEqual([withS.voiceSeen.ok, withS.voiceSeen.err, withS.voiceSeen.covered, withS.voiceSeen.observed], [6, 1, 0, 2]);
  assert.deepEqual(withS.weeks.map((w) => [w.voice.covered, w.voice.observed, w.voice.totals.n]), [[0, 1, 2], [0, 0, 0], [0, 0, 0], [0, 1, 5]]);
  const d11 = withS.weeks[3].views.find((v) => v.day === "2026-12-11");
  assert.equal(d11.status, "mesure");
  assert.equal(d11.voice.status, "observe");
  const d12 = withS.weeks[3].views.find((v) => v.day === "2026-12-12");
  assert.equal(d12.voice.status, "indispo", "jour sans observation : indisponible, pas 0");
  assert.equal(withS.last7.voice.observed, 1);
  // Le pic reste le texte ; sa voix est indisponible ce jour-là.
  assert.deepEqual([withS.peak.day, withS.peak.n, withS.peak.voix, withS.peak.voixStatus], ["2026-12-15", 6, null, "indispo"]);
  assert.equal(withS.byFeature.find((f) => f.key === "voix").n, 7, "détails : 4 semaines + semaine en cours");
  assert.ok(!withS.byRoute.some((r) => r.n === 40), "le texte du serveur hors couverture n'est pas compté");
  assert.deepEqual(withS.upstream, { "Voix maison": { n: 7 } }, "service derrière LiteLLM : lignes retenues seulement");
});

test("Couverture par type : texte couvert par le serveur, voix seulement observée", () => {
  const server = readServerUsage({
    schema: 1, couvre: { du: null, au: null },
    couvre_par_type: { texte: { du: "2026-12-09", au: "2026-12-13" }, voix: { du: null, au: null } },
    jours: [
      { date: "2026-12-09", cle: "texte", type: "texte", modele: sonnet, fournisseur: "anthropic", requetes: 4, reussies: 3, erreurs: 1, jetons_entree: 3000, jetons_sortie: 600, cout_estime_usd: 0.012 },
      // La photo du 11, rangée en texte par le serveur.
      { date: "2026-12-11", cle: "texte", type: "texte", modele: sonnet, requetes: 1, reussies: 1, erreurs: 0 },
      { date: "2026-12-10", cle: "voix", type: "voix", modele: "protocole/jeffrey", requetes: 6, reussies: 6, erreurs: 0 },
      // Jour en cours, hors plage : le téléphone reste la référence.
      { date: "2026-12-15", cle: "texte", type: "texte", modele: sonnet, requetes: 2, reussies: 2, erreurs: 0 },
    ],
  });
  assert.deepEqual(server.ranges, { texte: { from: "2026-12-09", to: "2026-12-13" }, voix: null });
  const sum = summarizeUsage({ ...scenario(), server, now: NOW });
  const w4 = sum.weeks[3];
  assert.deepEqual(w4.counts, { serveur: 5, mesure: 0, partiel: 1, indispo: 1, futur: 0 });
  const day = (d) => w4.views.find((v) => v.day === d);
  const textN = (v) => v.rows.filter((r) => r.kind !== "voix").reduce((a, r) => a + r.n, 0);
  assert.deepEqual([textN(day("2026-12-09")), day("2026-12-09").control], [4, 4]);
  // Jour couvert sans ligne texte : vraiment 0 (le brief compté par le téléphone reste en contrôle).
  assert.deepEqual([textN(day("2026-12-10")), day("2026-12-10").control], [0, 1]);
  assert.equal(day("2026-12-10").voice.status, "observe", "voix hors plage : observée, pas couverte");
  assert.deepEqual([textN(day("2026-12-11")), day("2026-12-11").control], [1, 1]);
  assert.equal(textN(day("2026-12-12")), 0);
  const d15 = sum.last7.views.find((v) => v.day === "2026-12-15");
  assert.deepEqual([d15.status, textN(d15)], ["mesure", 6], "après « au » : compteur du téléphone");
  // Texte vu par le serveur hors couverture (16/12/2026) : montré à part, jamais additionné.
  assert.deepEqual([d15.serverText.status, d15.serverText.rows.reduce((a, r) => a + r.n, 0), d15.serverText.partial], ["observe", 2, false]);
  const d16 = sum.last7.views.find((v) => v.day === "2026-12-16");
  assert.deepEqual([d16.serverText.status, d16.serverText.partial], ["indispo", true], "jour courant : partiel");
  const d14 = sum.last7.views.find((v) => v.day === "2026-12-14");
  assert.deepEqual([d14.serverText.status, d14.serverText.partial], ["indispo", false], "hors plage sans ligne : indisponible");
  assert.equal(day("2026-12-09").serverText.status, "serveur");
  const t7 = sum.last7.serverText;
  assert.deepEqual([t7.outside, t7.observed, t7.indispo, t7.todayPartial, t7.totals.n], [3, 1, 2, false, 2]);
  assert.deepEqual(t7.observedDays, ["2026-12-15"]);
  assert.deepEqual([w4.serverText.outside, w4.serverText.observed, w4.serverText.indispo], [2, 0, 2], "07 et 08/12 avant la plage, sans ligne");
  assert.equal(sum.last7.totals.n, sum.last7.views.reduce((a, v) => a + textN(v), 0), "totaux = texte retenu seulement");
  const sansServeur = summarizeUsage({ ...scenario(), server: null, now: NOW });
  assert.equal(sansServeur.last7.serverText, null, "sans relevé : rien à montrer");
  assert.equal(sum.voiceAverage, null);
  assert.deepEqual([sum.voiceSeen.n, sum.voiceSeen.covered, sum.voiceSeen.observed], [6, 0, 1]);
  assert.deepEqual(sum.server.ranges.texte, { from: "2026-12-09", to: "2026-12-13" });
});

test("Texte du serveur observé le jour même : signalé partiel, jamais additionné", () => {
  const jours = [{ date: "2026-12-16", cle: "texte", type: "texte", modele: sonnet, requetes: 3, reussies: 3, erreurs: 0 }];
  const server = readServerUsage({ schema: 1, couvre_par_type: { texte: { du: "2026-12-09", au: "2026-12-13" }, voix: null }, jours });
  const sum = summarizeUsage({ ...scenario(), server, now: NOW });
  const sans = summarizeUsage({ ...scenario(), server: null, now: NOW });
  const t7 = sum.last7.serverText;
  assert.deepEqual([t7.observed, t7.todayPartial, t7.totals.n], [1, true, 3]);
  const d16 = (x) => x.last7.views.find((v) => v.day === "2026-12-16");
  assert.deepEqual(d16(sum).rows, d16(sans).rows, "le téléphone reste le chiffre retenu");
});

test("Couverture par type : plage sans « au » ignorée, et prioritaire sur l'ancien « couvre »", () => {
  const jours = [{ date: "2026-12-09", type: "texte", modele: sonnet, requetes: 40, reussies: 40, erreurs: 0 }];
  const sansAu = readServerUsage({ couvre_par_type: { texte: { du: "2026-12-09", au: null }, voix: { du: null, au: null } }, jours });
  assert.deepEqual(sansAu.ranges, { texte: null, voix: null });
  const prioritaire = readServerUsage({ couvre: { du: "2026-12-09", au: "2026-12-13" }, couvre_par_type: { texte: null, voix: null }, jours });
  assert.deepEqual(prioritaire.ranges, { texte: null, voix: null });
  const ancien = readServerUsage({ couvre: { du: "2026-12-09", au: "2026-12-13" }, jours });
  assert.deepEqual(ancien.ranges.texte, { from: "2026-12-09", to: "2026-12-13" });
  const base = scenario();
  assert.deepEqual(summarizeUsage({ ...base, server: sansAu, now: NOW }).window.totals, summarizeUsage({ ...base, server: null, now: NOW }).window.totals);
});

test("Plage couverte + voix observée avant : la moyenne de la voix ne prend que les jours couverts", () => {
  const server = readServerUsage({
    schema: 1, couvre: { du: "2026-12-09", au: "2026-12-13" },
    jours: [
      { date: "2026-11-20", type: "voix", modele: "protocole/jeffrey", requetes: 30, reussies: 30, erreurs: 0 },
      { date: "2026-12-10", type: "voix", modele: "protocole/jeffrey", requetes: 10, reussies: 10, erreurs: 0 },
    ],
  });
  const sum = summarizeUsage({ ...scenario(), server, now: NOW });
  assert.equal(sum.voiceAverage.covered, 5);
  assert.ok(Math.abs(sum.voiceAverage.n - (10 * 7) / 5) < 1e-9, "les 30 observées le 20/11 n'entrent pas dans la moyenne");
  assert.equal(sum.voiceSeen.n, 40);
  assert.deepEqual([sum.voiceSeen.covered, sum.voiceSeen.observed], [5, 1]);
});

test("Requête vue par LiteLLM et chez le fournisseur : jamais comptée deux fois", () => {
  const { local } = scenario();
  // Requête Anthropic en direct le 10 (hors LiteLLM, invisible pour le serveur).
  const withDirect = addAttempt(local, { ...jeffreyOk, provider: "anthropic", model: "claude-sonnet-5-5" }, at("2026-12-10T15:00:00Z"));
  const server = readServerUsage({
    schema: 1, couvre: { du: "2026-12-09", au: "2026-12-13" },
    jours: [
      // Les 4 tentatives du 09, vues par le serveur, chacune passée chez Anthropic.
      { date: "2026-12-09", cle: "texte", modele: sonnet, type: "texte", fournisseur: "anthropic", requetes: 4, reussies: 3, erreurs: 1, jetons_entree: 3000, jetons_sortie: 600, cout_estime_usd: 0.012 },
      { date: "2026-12-10", cle: "voix", modele: "protocole/jeffrey", type: "voix", requetes: 12, reussies: 12, erreurs: 0, caracteres: 1800, cout_estime_usd: null },
    ],
    quotas: [], facture: [],
  });
  assert.equal(server.upstream.anthropic.n, 4, "vu chez le fournisseur, pour information");
  assert.equal(summarizeUsage({ local: withDirect, jeffreyLog: {}, server, now: NOW }).upstream.anthropic.n, 4);
  const sum = summarizeUsage({ local: withDirect, jeffreyLog: {}, server, now: NOW });
  const d9 = sum.weeks[3].views.find((v) => v.day === "2026-12-09");
  assert.equal(d9.status, "serveur");
  assert.equal(d9.rows.reduce((a, r) => a + r.n, 0), 4, "4, pas 8 : le serveur remplace le compteur local");
  assert.equal(d9.control, 4, "le compteur local reste en contrôle");
  const d10 = sum.weeks[3].views.find((v) => v.day === "2026-12-10");
  // Voix (serveur) 12 + Anthropic direct 1 ; le brief passé par LiteLLM vient du serveur, qui ne l'a pas vu ce jour-là.
  assert.equal(d10.rows.reduce((a, r) => a + r.n, 0), 13);
  assert.ok(d10.rows.some((r) => r.provider === "anthropic"), "Anthropic direct garde son compteur local");
  const voix = sum.byRoute.find((r) => r.key === "litellm|protocole/jeffrey|voix");
  assert.equal(voix.centsMissing, 12, "coût de la voix inconnu, pas 0");
  // La voix ne gonfle pas les requêtes aux modèles : comptée à part, sur les jours du serveur.
  const w4 = sum.weeks[3];
  assert.equal(w4.voice.totals.n, 12);
  assert.equal(w4.voice.covered, 5);
  assert.ok(w4.rows.some((r) => r.kind === "voix"), "la voix est bien dans les lignes de la semaine");
  assert.equal(w4.totals.n, w4.rows.filter((r) => r.kind !== "voix").reduce((a, r) => a + r.n, 0));
  assert.ok(Math.abs(sum.voiceAverage.n - (12 * 7) / 5) < 1e-9, "moyenne de la voix sur les 5 jours vus par le serveur");
  assert.equal(sum.voiceAverage.chars, (1800 * 7) / 5);
  // Par usage : détail du téléphone (le serveur ne sait pas pourquoi une requête est partie), plus la voix.
  assert.equal(sum.byFeature.find((f) => f.key === "brief").n, 1);
  assert.equal(sum.byFeature.find((f) => f.key === "voix").n, 12);
  assert.equal(sum.automatic.n, 1);
});

test("Reconstitution : seulement avant le compteur, partielle, fournisseur lu dans le nom du modèle", () => {
  const r = reconstructFromJeffreyLog({
    "2026-12-01": [{ role: "assistant", meta: { model: "claude-opus-5-5", cents: 2 } }],
    "2026-12-05": [{ role: "assistant", meta: { model: sonnet } }],
    "2026-12-09": [{ role: "assistant", meta: { model: sonnet, cents: 1 } }],
  }, "2026-12-09", "2026-12-16");
  assert.equal(r.from, "2026-12-01");
  assert.deepEqual(Object.keys(r.days).sort(), ["2026-12-01", "2026-12-05"]);
  assert.equal(Object.values(r.days["2026-12-01"])[0].provider, "anthropic");
  const d5 = Object.values(r.days["2026-12-05"])[0];
  assert.equal(d5.provider, "litellm");
  assert.equal(d5.centsN, 0, "coût absent : inconnu");
});

test("Aucune donnée : rien d'inventé", () => {
  const sum = summarizeUsage({ local: null, jeffreyLog: {}, now: NOW });
  assert.equal(sum.average, null);
  assert.equal(sum.peak, null);
  assert.equal(sum.measuredFrom, null);
});

// --- Branchement dans le client IA ---------------------------------------------------------

const fakeTransport = (replies) => async () => {
  const r = replies.shift();
  return { ok: r.status === 200, status: r.status, data: r.data, header: () => undefined };
};

test("callClaude signale chaque tentative : erreur passagère puis réussite = 2 requêtes, une reprise", async () => {
  const seen = [];
  setUsageHook((rec) => seen.push(rec));
  try {
    await callClaude({
      provider: "litellm", baseUrl: "http://x", apiKey: "k", model: sonnet, system: "s",
      user: [{ type: "image", source: {} }, { type: "text", text: "plat" }], maxTokens: 10, retryDelays: [0],
      usageTag: { feature: "photo" },
      transport: fakeTransport([
        { status: 529, data: { type: "error", error: { message: "overloaded" } } },
        { status: 200, data: { content: [{ type: "text", text: "ok" }], usage: { input_tokens: 10, output_tokens: 5 } } },
      ]),
    });
  } finally { setUsageHook(null); }
  assert.equal(seen.length, 2);
  assert.deepEqual(seen.map((r) => [r.outcome, r.reprise, r.kind, r.feature]), [["erreur", false, "image", "photo"], ["ok", true, "image", "photo"]]);
  // Relais natif sans réponse (statut -1) : « reseau ».
  const seen2 = [];
  setUsageHook((rec) => seen2.push(rec));
  try {
    await assert.rejects(callClaude({ provider: "litellm", baseUrl: "http://x", apiKey: "k", model: "openai/gpt-5", system: "s", user: "x", maxTokens: 10, retryDelays: [],
      transport: fakeTransport([{ status: -1, data: null }]) }));
  } finally { setUsageHook(null); }
  assert.equal(seen2[0].outcome, "reseau");
  assert.equal(seen[1].usage.input_tokens, 10);
  assert.ok(Number.isFinite(seen[1].cents));
});

test("streamClaude signale la réussite avec ses jetons ; un enregistreur en panne ne casse pas l'appel", async () => {
  const seen = [];
  const streamTransport = async ({ onEvent }) => {
    onEvent("message_start", { type: "message_start", message: { usage: { input_tokens: 7, output_tokens: 1 } } });
    onEvent("content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } });
    onEvent("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "bonjour" } });
    onEvent("content_block_stop", { type: "content_block_stop", index: 0 });
    onEvent("message_delta", { type: "message_delta", delta: {}, usage: { output_tokens: 3 } });
    return { ok: true, status: 200, header: () => undefined };
  };
  setUsageHook((rec) => seen.push(rec));
  try {
    await streamClaude({ provider: "litellm", baseUrl: "http://x", apiKey: "k", model: sonnet, system: "s", messages: [{ role: "user", content: "x" }], maxTokens: 10, streamTransport, usageTag: { feature: "brief", relance: true } });
  } finally { setUsageHook(null); }
  assert.equal(seen.length, 1);
  assert.equal(seen[0].outcome, "ok");
  assert.equal(seen[0].relance, true);
  assert.equal(seen[0].feature, "brief");
  setUsageHook(() => { throw new Error("panne"); });
  try {
    const r = await streamClaude({ provider: "litellm", baseUrl: "http://x", apiKey: "k", model: sonnet, system: "s", messages: [{ role: "user", content: "x" }], maxTokens: 10, streamTransport });
    assert.ok(r.message);
  } finally { setUsageHook(null); }
});
