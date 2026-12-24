// Contexte permanent et carnet de bord du coach, côté stockage (28/11/2026, cadrage
// jeffrey-app/docs/cadrage/PROTOCOLE_COACH.md). Faux stockage, horloge figée, appel à l'IA simulé :
// aucun réseau. Le pont (lib/bridge.js) ne se charge pas sous Node (il tire des écrans .jsx) : ses
// branchements sont vérifiés dans le code source, en fin de fichier.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
  key: (i) => [...mem.keys()][i] ?? null,
  get length() { return mem.size; },
};
globalThis.window = new EventTarget();

const { setClock } = await import("@rawcare/core/dateUtils");
const { SEED_COACH_PROFILE } = await import("@rawcare/core/coach/prompt");
const { shortHash } = await import("@rawcare/core/coach/coachContext");
const ctx = await import("../src/lib/coachContext.js");
const { runVerse } = await import("../src/lib/carnetVerse.js");
const { DATA_KEYS, validateImport } = await import("../src/store.js");
const { BRIDGE_WRITE_OPS, dispatchBridge } = await import("../src/lib/restoreGuard.js");

const NOW = new Date(2026, 10, 28, 9, 30).getTime();
setClock(() => new Date(NOW));
const get = (k) => { const v = mem.get(`protocole:${k}`); return v == null ? null : JSON.parse(v); };
const put = (k, v) => mem.set(`protocole:${k}`, JSON.stringify(v));
const PROFIL = "Recomposition, sans poids cible. Escalade : pas de jour attitré.";

beforeEach(() => {
  mem.clear();
  put("coachProfile", PROFIL);
  put("phase", "recomposition");
  put("basketSchedule", { weekly: [3, 5], matchDates: [] });
  put("coachJournal", "Carnet : genou stable.");
});

// --- Contexte permanent ---------------------------------------------------------------------------

test("modification à la main (Réglages) : datée avec la photo des réglages ; un texte identique ne date rien", () => {
  assert.equal(ctx.writeProfile(PROFIL, { now: NOW }), false);
  assert.equal(get("coachProfileAt"), null);
  assert.equal(ctx.writeProfile(`${PROFIL} Objectif : 92 kg.`, { now: NOW }), true);
  assert.equal(get("coachProfile"), `${PROFIL} Objectif : 92 kg.`);
  assert.equal(get("coachProfileAt"), "2026-11-28T09:30");
  const base = get("coachProfileBase");
  assert.equal(base.at, "2026-11-28T09:30");
  assert.equal(base.phase, "recomposition");
  assert.deepEqual(base.basket, { jours: [3, 5], matchs: [] });
  assert.equal(base.programme, ctx.programmePrint());
});

test("contexte jamais amorcé (null) : le texte d'origine est celui qu'on lit et qu'on modifie", () => {
  mem.delete("protocole:coachProfile");
  assert.equal(ctx.readProfile(), SEED_COACH_PROFILE);
  assert.equal(ctx.contextInfo().texte, SEED_COACH_PROFILE);
  const r = ctx.contextEditCheck({ mode: "retirer", phrase: "Tenir compte des pas quotidiens dans l'analyse de tendance." }, { now: NOW });
  assert.equal(r.ok, true);
});

test("modifier_contexte : relecture sans écriture, puis écriture datée ; « garde » = empreinte du texte relu", () => {
  const r = ctx.contextEditCheck({ mode: "retirer", phrase: "Escalade : pas de jour attitré." }, { now: NOW });
  assert.equal(r.ok, true);
  assert.equal(r.avant, "Escalade : pas de jour attitré.");
  assert.equal(r.garde, shortHash(PROFIL));
  assert.equal(get("coachProfile"), PROFIL, "la relecture n'écrit rien");
  r.apply();
  assert.equal(get("coachProfile"), "Recomposition, sans poids cible.");
  assert.equal(get("coachProfileAt"), "2026-11-28T09:30");
  assert.equal(ctx.contextEditCheck({ mode: "retirer", phrase: "phrase absente du texte" }).ok, false);
});

test("signal : jamais revu → présent ; après une modification → absent ; changement de calendrier → présent", () => {
  assert.deepEqual(ctx.reviewNow().raisons, ["jamais_date"]);
  ctx.writeProfile(`${PROFIL} Basket mercredi et vendredi.`, { now: NOW });
  assert.equal(ctx.reviewNow(), null);
  put("basketSchedule", { weekly: [3, 4], matchDates: ["2026-12-06"] });
  const r = ctx.reviewNow();
  assert.deepEqual(r.raisons, ["changements"]);
  assert.deepEqual(r.changements.map((c) => c.phrase), ["Jours de basket : mercredi, vendredi → mercredi, jeudi", "Match de basket ajouté : 2026-12-06"]);
});

test("scénario 2 : palier du samedi appliqué par PROTOCOLE lui-même → repéré à la lecture suivante", () => {
  ctx.writeProfile(`${PROFIL} 2 700 kcal.`, { now: new Date(2026, 10, 20, 8, 0).getTime() });
  const before = get("coachProfileBase").cibles.kcal;
  put("targets", { protein: 215, carbs: 230, fat: 80, fiber: 35, water: 2000 });
  put("targetHistory", [{ date: "2026-11-21", kcal: before + 100, prevKcal: before, source: "palier" }]);
  const r = ctx.reviewNow();
  assert.equal(r.changements[0].quoi, "palier");
  assert.match(r.changements[0].phrase, /^Palier du samedi appliqué le 2026-11-21/);
});

test("contexte_vu : empreinte périmée refusée ; bonne empreinte → signal éteint, texte et date de modification intacts", () => {
  ctx.writeProfile(`${PROFIL} v2.`, { now: new Date(2026, 10, 1, 8, 0).getTime() });
  put("phase", "seche");
  const r = ctx.reviewNow();
  assert.equal(ctx.markContextSeen({ empreinte: "autre" }, { now: NOW }).code, "empreinte_perimee");
  assert.ok(ctx.reviewNow(), "toujours à revoir");
  assert.deepEqual(ctx.markContextSeen({ empreinte: r.empreinte }, { now: NOW }), { fait: true, resume: "C'est noté : le contexte du coach reste tel quel." });
  assert.equal(ctx.reviewNow(), null);
  assert.equal(get("coachProfile"), `${PROFIL} v2.`);
  assert.equal(get("coachProfileAt"), "2026-11-01T08:00", "la date de modification ne bouge pas");
  assert.equal(ctx.contextInfo().revu_le, "2026-11-28 09:30");
  assert.equal(ctx.markContextSeen({ empreinte: r.empreinte }, { now: NOW }).code, "rien_a_revoir");
});

test("scénario 8 : jamais de signal pendant une séance en cours, même avec revue: true ; sinon seulement sur demande", () => {
  assert.deepEqual(ctx.reviewNow().raisons, ["jamais_date"], "il y a bien un signal à donner");
  assert.deepEqual(ctx.reviewFor({ sujet: "brief", revue: true }, null).raisons, ["jamais_date"]);
  assert.equal(ctx.reviewFor({ sujet: "brief" }, null), null, "pas demandé");
  assert.equal(ctx.reviewFor({ sujet: "brief", revue: "oui" }, null), null, "seulement true");
  assert.equal(ctx.reviewFor({ sujet: "sport_du_jour", revue: true }, { type: "Upper A", exos: [] }), null, "séance de musculation ouverte");
  assert.equal(ctx.reviewFor({ sujet: "macros", revue: true }, { type: "Basket" }), null, "toute séance ouverte");
  assert.ok(ctx.reviewFor({ sujet: "brief", revue: true }, { type: null }), "brouillon vide : pas de séance");
});

// --- Carnet versé par JEFFREY ---------------------------------------------------------------------

const AI = { provider: "anthropic", apiKey: "cle-de-test", model: "claude-opus-5-5" };
const facts = () => ({ facts: { system: "Coach.", realtime: {}, summary: {}, exoProgress: [], journal: get("coachJournal") || "" }, allowed: { aujourdhui: [], demain: [] } });
const reply = (text, cents = 2) => async (req) => { reply.last = req; return { message: { content: [{ type: "text", text }] }, cents }; };
const deps = (call, over = {}) => ({ ai: AI, aiMissing: () => false, coachFacts: facts, call, now: NOW, ...over });

test("scénario 6 : verser réécrit le carnet une fois pour la date ; le second envoi est refusé sans appel", async () => {
  const spent = [];
  const r = await runVerse({ date: "2026-11-27", echanges: "Monsieur : genou 3/10 après le basket." }, deps(reply("Genou 3/10 après basket, à surveiller."), { recordSpend: (c) => spent.push(c), transport: "relais" }));
  assert.deepEqual(r, { fait: true, date: "2026-11-27", carnet: "Genou 3/10 après basket, à surveiller.", caracteres: 38 });
  assert.equal(get("coachJournal"), "Genou 3/10 après basket, à surveiller.");
  assert.deepEqual(get("jeffreyVerse"), { derniere: "2026-11-27", dates: { "2026-11-27": "2026-11-28T09:30" } });
  assert.deepEqual(spent, [2]);
  assert.equal(reply.last.streamTransport, "relais", "relais HTTP de la page");
  assert.equal(reply.last.model, "claude-opus-5-5");
  assert.match(reply.last.messages[0].content[0].text, /Monsieur : genou 3\/10/);
  let called = false;
  const again = await runVerse({ date: "2026-11-27", echanges: "encore" }, deps(async () => { called = true; return {}; }));
  assert.equal(again.code, "deja_verse");
  assert.equal(called, false);
});

test("verser : échec ou réponse vide de l'IA → ia_echec, carnet et marqueur intacts (nouvel essai permis)", async () => {
  await assert.rejects(runVerse({ date: "2026-11-27", echanges: "x" }, deps(async () => { throw new Error("réseau"); })), (e) => e.bridgeCode === "ia_echec");
  await assert.rejects(runVerse({ date: "2026-11-27", echanges: "x" }, deps(reply("   "))), (e) => e.bridgeCode === "ia_echec");
  assert.equal(get("coachJournal"), "Carnet : genou stable.");
  assert.equal(get("jeffreyVerse"), null);
  await assert.rejects(runVerse({ date: "2026-11-27", echanges: "x" }, deps(reply("ok"), { aiMissing: () => true })), (e) => e.bridgeCode === "ia_absente");
  assert.equal((await runVerse({ date: "2026-11-27", echanges: "x" }, deps(reply("Nouveau carnet.")))).fait, true);
});

test("verser : les changements du signal partent avec les échanges (le carnet en tient compte)", async () => {
  put("phase", "seche");
  ctx.writeProfile(`${PROFIL} x`, { now: new Date(2026, 10, 1, 8, 0).getTime() });
  put("phase", "recomposition");
  await runVerse({ date: "2026-11-28", echanges: "Monsieur : ça va." }, deps(reply("Carnet.")));
  assert.match(reply.last.messages[0].content[0].text, /Phase : Sèche → Recomposition/);
});

// --- Sauvegarde, restauration, branchements -------------------------------------------------------

test("sauvegarde : coachProfileAt et coachProfileBase exportés et vérifiés ; jeffreyVerse jamais exporté", () => {
  assert.ok(DATA_KEYS.includes("coachProfileAt") && DATA_KEYS.includes("coachProfileBase"));
  assert.ok(!DATA_KEYS.includes("jeffreyVerse"));
  assert.deepEqual(validateImport({ coachProfileAt: "2026-11-28T09:30", coachProfileBase: { at: "x" } }).problems, []);
  assert.deepEqual(validateImport({ coachProfileAt: null, coachProfileBase: null }).problems, []);
  assert.equal(validateImport({ coachProfileAt: 12, coachProfileBase: [] }).problems.length, 2);
});

test("restauration en cours : verser et contexte_vu sont gelés comme les autres écritures ; lire non", async () => {
  for (const op of ["verser", "contexte_vu", "agir"]) assert.ok(BRIDGE_WRITE_OPS.includes(op), op);
  assert.ok(!BRIDGE_WRITE_OPS.includes("lire"));
  let ran = false;
  const r = await dispatchBridge("verser", async () => { ran = true; return { ok: true }; }, { frozen: () => true });
  assert.deepEqual(r, { ok: false, erreur: "restauration" });
  assert.equal(ran, false);
});

test("branchements du pont : opérations, signal dans lire (jamais pour la séance), garde de modifier_contexte", () => {
  const b = readFileSync(new URL("../src/lib/bridge.js", import.meta.url), "utf8");
  assert.match(b, /if \(op === "contexte_vu"\) return \{ ok: true, json: markContextSeen\(args\) \};/);
  assert.match(b, /if \(op === "verser"\) return \{ ok: true, json: await runVerseOp\(args, transport\) \};/);
  assert.match(b, /revue: reviewFor\(args, readDraft\(\)\),/, "signal sur demande, jamais en séance (reviewFor)");
  // Scénario 8 : la lecture de la séance en cours rend avant tout calcul du signal.
  const read = b.slice(b.indexOf("export function readSubject"));
  assert.ok(read.indexOf('if (sujet === "seance") return') < read.indexOf("reviewFor("));
  assert.match(b, /action === "modifier_contexte" \? \(\) => contextEditCheck\(parametres, \{ now \}\)/);
  assert.match(b, /\.\.\.\(res\.garde \? \{ garde: res\.garde \} : \{\}\)/);
  assert.match(b, /capacites: BRIDGE_CAPACITES/);
  const page = readFileSync(new URL("../src/bridgePage.js", import.meta.url), "utf8");
  assert.match(page, /if \(req\.op === "analyse" \|\| req\.op === "verser"\) bridge\?\.keepAlive\(\);/);
  const kt = readFileSync(new URL("../android/app/src/main/java/com/yoannrolland/protocole/bridge/JeffreyBridgeService.kt", import.meta.url), "utf8");
  assert.match(kt, /val OPS = setOf\("version", "lire", "analyse", "brief_fait", "agir", "contexte_vu", "verser"\)/);
  assert.match(kt, /val limit = BridgeOps\.limitMs\(op\)/);
});

test("app ouverte : le contexte modifié à la voix est relu, les Réglages ne réécrivent pas l'ancien texte", () => {
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.match(app, /const EXTERNAL_KEYS = \[[^\]]*"coachProfile", "painLog"\]/);
  assert.match(app, /const setCoachProfile = \(v\) => \{ setCoachProfileState\(v\); writeProfile\(v\); \};/);
  assert.match(app, /if \(storedProfile != null\) setCoachProfileState\(storedProfile\);/);
  const settings = readFileSync(new URL("../src/screens/settings/SettingsPanel.jsx", import.meta.url), "utf8");
  assert.match(settings, /useEffect\(\(\) => \{ setProf\(coachProfile\); \}, \[coachProfile\]\);/);
});

// En dernier : une restauration fige le stockage de ce fichier de test.
test("restauration d'une sauvegarde sans date du contexte : date et photo de l'appareil effacées (« jamais revu »)", async () => {
  const { importData } = await import("../src/store.js");
  ctx.writeProfile(`${PROFIL} récent.`, { now: NOW });
  assert.ok(get("coachProfileAt"));
  const r = importData({ data: { coachProfile: "Vieux texte d'août.", weightLog: [] } });
  assert.ok(r.keys.includes("coachProfileAt") && r.keys.includes("coachProfileBase"));
  assert.equal(get("coachProfile"), "Vieux texte d'août.");
  assert.equal(get("coachProfileAt"), null);
  assert.equal(get("coachProfileBase"), null);
  assert.deepEqual(ctx.reviewNow().raisons, ["jamais_date"]);
});
