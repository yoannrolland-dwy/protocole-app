// Les quatre douleurs à la voix (24/12/2026), par le VRAI pont (lib/bridge.js, handleBridgeRequest), chargé
// avec Vite : relecture, écriture, brief, alerte. Faux stockage, notes inventées, horloge figée. Les réponses
// sont aussi les exemples remis à JEFFREY : snapshots/exemples-pont-quatre-douleurs.json (UPDATE_SNAPSHOTS=1
// pour acter un changement, puis en redonner une copie à la session JEFFREY).
import { test, before, after, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k),
  key: (i) => [...mem.keys()][i] ?? null, get length() { return mem.size; },
};
globalThis.window = new EventTarget();
let signals = [], briefOn = true;
window.JeffreyBridgePage = { signalSante: (json) => signals.push(JSON.parse(json)), briefEnabled: () => briefOn };

const J = "2026-12-28", HIER = "2026-12-27"; // un lundi
let vite, bridge;
before(async () => {
  vite = await createServer({ root: fileURLToPath(new URL("..", import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true } });
  bridge = await vite.ssrLoadModule("/src/lib/bridge.js");
  mock.timers.enable({ apis: ["Date"], now: new Date(2026, 11, 28, 7, 30) });
});
after(async () => { mock.timers.reset(); await vite.close(); });
const clock = (h, m = 0) => mock.timers.setTime(new Date(2026, 11, 28, h, m).getTime());
beforeEach(() => { mem.clear(); signals = []; briefOn = true; clock(7, 30); });

const get = (k) => JSON.parse(mem.get(`protocole:${k}`) ?? "null");
const put = (k, v) => mem.set(`protocole:${k}`, JSON.stringify(v));
const call = async (op, args) => { const r = await bridge.handleBridgeRequest(op, JSON.stringify(args)); await new Promise((f) => setImmediate(f)); assert.equal(r.ok, true, JSON.stringify(r)); return r.json; };
const relire = (action, parametres) => call("agir", { action, parametres, verifier: true });
/** Relecture puis « oui ». */
const oui = async (action, parametres) => {
  const r = await relire(action, parametres);
  assert.equal(r.ok, true, JSON.stringify(r));
  return { relecture: r, ecriture: await call("agir", { action, parametres, verifier: false, jeton: r.jeton }) };
};
const ligne = (date, notes, extra = {}) => ({ date, zones: Object.fromEntries(Object.entries(notes).filter(([, n]) => n).map(([k, n]) => [k, n >= 7 ? 3 : n >= 4 ? 2 : 1])), notes, ...extra });

test("§5, le genou seul : aucune question sur le reste, le brief part, aucun bilan inventé", async () => {
  const { relecture, ecriture } = await oui("noter_douleurs", { genou: 2, retour_base: true });
  assert.equal(relecture.resume, "Noter le genou à 2 sur 10 (revenu à la base) aujourd'hui ; pas noté : le dos, le tendon d'Achille et le coude");
  assert.equal(ecriture.brief_du_jour, "a_faire");
  assert.deepEqual(get("kneeLog"), [{ date: J, pain: 2, baseline: true }]);
  assert.equal(get("painLog"), null);
});

test("§5, le genou avec d'autres zones : pas de question ; la base est demandée, oui ou non lance le brief", async () => {
  const sans = await relire("noter_douleurs", { genou: 3, dos: 5 });
  assert.deepEqual([sans.ok, sans.besoin], [false, "retour_base"]);
  const { ecriture } = await oui("noter_douleurs", { genou: 3, retour_base: false, dos: 5 });
  assert.equal(ecriture.brief_du_jour, "a_faire");
  assert.deepEqual(get("painLog"), [ligne(J, { dos: 5 }, { partiel: true })]);
});

test("§5, d'autres zones sans le genou : le reste demandé une fois, genou en dernier, puis sa base", async () => {
  const q = await relire("noter_douleurs", { dos: 4, coude: 2 });
  assert.deepEqual([q.ok, q.besoin, q.zones], [false, "reste", ["achille", "genou"]]);
  assert.equal(get("painLog"), null, "rien n'est écrit");
  assert.equal((await relire("noter_douleurs", { dos: 4, coude: 2, achille: 0, genou: 1 })).besoin, "retour_base");
  const { ecriture } = await oui("noter_douleurs", { dos: 4, coude: 2, reste: "rien" });
  assert.equal(ecriture.brief_du_jour, "a_faire");
  assert.deepEqual(get("painLog"), [ligne(J, { dos: 4, coude: 2 })], "bilan complet");
  assert.deepEqual(get("kneeLog"), [{ date: J, pain: 0, baseline: true }]);
});

test("§5, « je ne sais pas » : le brief part, les zones restent pas notées, jamais 0", async () => {
  const { relecture, ecriture } = await oui("noter_douleurs", { dos: 4, coude: 2, reste: "inconnu" });
  assert.match(relecture.resume, / ; pas noté : le tendon d'Achille et le genou$/);
  assert.equal(ecriture.brief_du_jour, "a_faire");
  assert.deepEqual(get("painLog"), [ligne(J, { dos: 4, coude: 2 }, { partiel: true })]);
  assert.equal(get("kneeLog"), null);
  const lu = await call("lire", { sujet: "brief" });
  assert.equal(lu.faits.douleurs_zones.achille.aujourdhui, null);
  assert.equal(lu.faits.genou.aujourdhui, null);
  assert.ok(lu.manque.includes("genou") && !lu.manque.some((m) => /dos|achille|coude/i.test(m)));
});

test("§5, « rien ne fait mal » : quatre zones à 0, le brief part ; contredit par une douleur : refusé", async () => {
  put("painLog", [ligne(J, { dos: 5 }, { partiel: true })]);
  const { relecture, ecriture } = await oui("noter_douleurs", { rien: true });
  assert.match(relecture.resume, /à la place de 5 sur 10 pour le dos$/);
  assert.equal(ecriture.brief_du_jour, "a_faire");
  assert.deepEqual(get("painLog"), [{ date: J, zones: {}, notes: {} }]);
  assert.deepEqual(get("kneeLog"), [{ date: J, pain: 0, baseline: true }]);
  assert.equal((await relire("noter_douleurs", { rien: true, dos: 3 })).ok, false);
});

test("§5, genou déjà noté, brief déjà fait, brief désactivé ou après midi : jamais de question sur le reste", async () => {
  put("kneeLog", [{ date: J, pain: 1, baseline: true }]);
  assert.equal((await relire("noter_douleurs", { dos: 4 })).ok, true);
  mem.clear(); put("jeffreyBrief", { doneDate: J });
  assert.ok(!("brief_du_jour" in (await oui("noter_douleurs", { dos: 4 })).ecriture), "brief déjà fait : pas relancé");
  mem.clear(); briefOn = false;
  assert.ok(!("brief_du_jour" in (await oui("noter_douleurs", { dos: 4 })).ecriture));
  mem.clear(); briefOn = true; clock(15);
  const { ecriture } = await oui("noter_douleurs", { dos: 4 });
  assert.ok(!("brief_du_jour" in ecriture) && !("signes_a_surveiller" in ecriture));
});

test("refus : zone, note, zone inconnue ; un jeton ne sert qu'à la demande relue", async () => {
  assert.equal((await relire("noter_douleurs", {})).besoin, "zones");
  assert.equal((await relire("noter_douleurs", { reste: "inconnu" })).besoin, "zones");
  for (const v of [4.5, 11, -1, "4 ou 5", true]) {
    const r = await relire("noter_douleurs", { dos: v });
    assert.deepEqual([r.besoin, r.zones], ["note", ["dos"]], String(v));
  }
  assert.equal((await relire("noter_douleurs", { epaule: 3 })).ok, false);
  clock(15);
  const r = await relire("noter_douleurs", { dos: 4 });
  assert.equal((await call("agir", { action: "noter_douleurs", parametres: { dos: 5 }, verifier: false, jeton: r.jeton })).fait, false);
  assert.equal(get("painLog"), null);
});

test("« le reste, ça va » plus tard : complète ce qui est déjà noté", async () => {
  clock(15); put("painLog", [ligne(J, { dos: 4 }, { partiel: true })]);
  await oui("noter_douleurs", { reste: "rien" });
  assert.deepEqual(get("painLog"), [ligne(J, { dos: 4 })]);
  assert.equal((await relire("noter_douleurs", { reste: "rien" })).ok, false, "plus rien à noter");
});

test("corriger ou effacer : jour incomplet, ancien matin en mots, jamais le brief", async () => {
  put("painLog", [{ date: "2026-12-23", zones: { dos: 2 } }, ligne(HIER, { dos: 5 })]);
  const r = await oui("corriger_douleur", { zone: "dos", douleur: 3, jour: "hier" });
  assert.equal(r.relecture.resume, "Corriger le dos hier : 3 sur 10, au lieu de 5 sur 10");
  assert.deepEqual(r.ecriture, { fait: true, resume: "C'est corrigé dans PROTOCOLE" });
  assert.match((await relire("corriger_douleur", { zone: "dos", douleur: 3, jour: "2026-12-23" })).resume, /au lieu de moyen$/);
  await oui("corriger_douleur", { zone: "dos", effacer: true, jour: "hier" });
  assert.deepEqual(get("painLog")[1], { date: HIER, zones: {}, notes: { achille: 0, coude: 0 }, partiel: true });
  assert.equal((await relire("corriger_douleur", { zone: "dos", effacer: true, jour: "hier" })).ok, false);
  await oui("corriger_douleur", { zone: "coude", douleur: 2, jour: "2026-12-25" });
  assert.deepEqual(get("painLog")[1], ligne("2026-12-25", { coude: 2 }, { partiel: true }));
  assert.equal((await relire("corriger_douleur", { zone: "genou", douleur: 2 })).ok, false);
  assert.equal((await relire("corriger_douleur", { douleur: 2 })).besoin, "zones");
  assert.equal((await relire("corriger_douleur", { zone: "dos" })).besoin, "note");
  assert.equal((await relire("corriger_douleur", { zone: "dos", douleur: 2, jour: "2026-12-10" })).ok, false);
});

test("alerte : à 7 et pas à 6, une par zone ; le matin elle porte le brief ; une correction n'en lance pas", async () => {
  clock(15);
  await oui("noter_douleurs", { coude: 6 });
  assert.equal(signals.length, 0);
  const { ecriture } = await oui("noter_douleurs", { coude: 7, dos: 8 });
  assert.deepEqual(signals.map((s) => [s.zone, s.douleur, s.douleur_precedente_du_jour]), [["dos", 8, null], ["coude", 7, 6]]);
  assert.ok(signals.every((s) => !("base_ok" in s) && !("brief_du_jour" in s) && s.etat === "rouge"));
  assert.ok(!("signes_a_surveiller" in ecriture), "ni médecin ni 15 sous 9");
  mem.clear(); signals = []; clock(7, 30);
  await oui("noter_douleurs", { achille: 9, reste: "inconnu" });
  assert.deepEqual(signals.map((s) => [s.zone, s.brief_du_jour]), [["achille", "a_faire"]]);
  signals = [];
  const c = await oui("corriger_douleur", { zone: "achille", douleur: 10 });
  assert.ok(!("brief_du_jour" in c.ecriture) && !("brief_du_jour" in signals[0]));
  assert.match(c.ecriture.signes_a_surveiller, /^Tendon d'Achille à 10 sur 10\. Va voir un médecin aujourd'hui/);
});

test("alarme : médecin et 15 à partir de 9 seulement, les quatre zones, jamais pour un autre jour", async () => {
  clock(15);
  const dit = async (action, p) => (await oui(action, p)).ecriture.signes_a_surveiller;
  assert.equal(await dit("noter_douleurs", { dos: 8, coude: 7, achille: 8 }), undefined);
  assert.match(await dit("corriger_douleur", { zone: "dos", douleur: 9 }), /^Bas du dos à 9 sur 10\. Va voir un médecin .*Appelle le 15 /);
  assert.equal(await dit("corriger_douleur", { zone: "dos", douleur: 9, jour: "hier" }), undefined);
  assert.equal(await dit("noter_genou", { douleur: 8, retour_base: true }), undefined);
  assert.equal(await dit("corriger_genou", { douleur: 9, retour_base: false }), "Genou à 9 sur 10. Va voir un médecin aujourd'hui, ou aux urgences s'il ne peut pas te recevoir.");
  mem.clear();
  assert.match(await dit("noter_genou", { douleur: 9, retour_base: true }), /^Genou à 9 sur 10\. Va voir un médecin/);
  mem.clear();
  assert.match(await dit("noter_douleurs", { genou: 10, retour_base: false }), /^Genou à 10 sur 10\. Va voir un médecin/);
  mem.clear();
  const deux = await dit("noter_douleurs", { dos: 9, coude: 10, achille: 8 });
  assert.match(deux, /^Bas du dos à 9 sur 10, Coude à 10 sur 10\. Va voir .* Bas du dos : Appelle le 15 .* Coude : Vas-y/);
  assert.equal(deux.match(/Va voir un médecin/g).length, 1);
  assert.doesNotMatch(deux, /Achille/);
});

test("ancien JEFFREY : noter_genou, corriger_genou et le signal du genou inchangés", async () => {
  put("kneeLog", [{ date: HIER, pain: 2, baseline: true }]);
  assert.equal((await relire("noter_genou", { douleur: 7 })).besoin, "retour_base");
  const { relecture, ecriture } = await oui("noter_genou", { douleur: 7, retour_base: true });
  assert.equal(relecture.resume, "Noter le genou à 7 sur 10 aujourd'hui, revenu à la base");
  assert.deepEqual(ecriture, { fait: true, resume: "Genou noté à 7 sur 10, revenu à la base", brief_du_jour: "a_faire" });
  assert.equal(get("painLog"), null);
  assert.equal(signals.length, 1);
  assert.deepEqual(Object.keys(signals[0]), ["date", "heure", "zone", "douleur", "base_ok", "douleur_precedente_du_jour", "base_ok_precedente_du_jour", "etat", "raison", "consequence", "brief_du_jour"]);
  assert.equal(signals[0].zone, "genou");
  const c = await oui("corriger_genou", { douleur: 3, retour_base: true });
  assert.equal(c.relecture.resume, "Corriger le genou d'aujourd'hui : 3 sur 10, revenu à la base, au lieu de 7 sur 10");
  assert.deepEqual(Object.keys((await call("lire", { sujet: "forme" })).faits.genou), ["aujourdhui", "hier", "resume"]);
});

test("genou par noter_douleurs : « le reste, ça va » ne le touche pas s'il est noté ; à 6, un seul signal du genou", async () => {
  put("kneeLog", [{ date: J, pain: 4, baseline: false }]);
  await oui("noter_douleurs", { dos: 3, reste: "rien" });
  assert.deepEqual(get("kneeLog"), [{ date: J, pain: 4, baseline: false }]);
  assert.deepEqual(get("painLog"), [ligne(J, { dos: 3 })]);
  assert.equal(signals.length, 0, "genou pas réécrit : pas de signal");
  mem.clear(); signals = [];
  await oui("noter_douleurs", { genou: 6, retour_base: true, dos: 6 });
  assert.deepEqual(signals.map((x) => [x.zone, x.douleur, x.base_ok, x.brief_du_jour]), [["genou", 6, true, "a_faire"]]);
  mem.clear(); signals = [];
  await oui("noter_douleurs", { genou: 7, retour_base: false, dos: 8 });
  assert.deepEqual(signals.map((x) => x.zone).sort(), ["dos", "genou"], "un signal par zone, jamais deux pour le genou");
});

test("jour de basket : la séance déconseillée aujourd'hui est dans l'alerte (sinon le basket n'est pas cité)", async () => {
  put("basketSchedule", { weekly: [1], matchDates: [] });
  await oui("noter_douleurs", { dos: 8, reste: "inconnu" });
  assert.ok(signals[0].consequence.aujourdhui.a_eviter.some((a) => a.type === "Basket" && /^Dos 8\/10 : .*déconseillés\.$/.test(a.raison)));
});

test("tailles : dans une semaine chargée, chaque lecture reste sous ce que JEFFREY garde", async () => {
  // JEFFREY (ProtocoleRecall.kt) garde une lecture si faits ≤ 12 000 et consignes + faits ≤ 16 000 ; au-delà il relit.
  const { TEMPLATES, exoSeriesCount } = await vite.ssrLoadModule("@rawcare/core/session/templates");
  const { shiftDateKey } = await vite.ssrLoadModule("@rawcare/core/dateUtils");
  const jour = (n) => shiftDateKey(J, -n);
  const suite = (n, f) => Array.from({ length: n }, (_, i) => ({ date: jour(n - 1 - i), ...f }));
  const muscu = (n, type) => ({ date: jour(n), type, start: "07:40", duration: 75, rpe: 8, exercices: TEMPLATES[type].exos.map((x) => ({ nom: x.n, mode: x.mode, series: Array.from({ length: exoSeriesCount(TEMPLATES[type], x, 4) }, () => ({ poids: 62.5, val: 10, fait: true, rir: 2 })) })) });
  // Huit séances en sept jours : cinq de musculation, deux de basket, une d'escalade.
  put("trainingLog", [muscu(6, "Upper A"), muscu(5, "Lower A"), { date: jour(5), type: "Basket", duration: 90, rpe: 7 }, muscu(4, "Upper B"), muscu(3, "Lower B"), { date: jour(3), type: "Basket", duration: 90, rpe: 7 }, muscu(2, "Upper A"), { date: jour(1), type: "Escalade", duration: 90, rpe: 7 }]);
  put("sleepLog", suite(14, { hours: 7.2, quality: 3 })); put("weightLog", suite(14, { kg: 80.5 })); put("kneeLog", suite(14, { pain: 3, baseline: true }));
  put("macroLog", suite(14, { kcal: 2450, p: 180, g: 220, l: 75, f: 32 })); put("stepsLog", suite(14, { count: 11234 }));
  put("noteLog", suite(4, { text: "Bonne journée, un peu fatigué le soir après le basket." }));
  put("basketSchedule", { weekly: [3, 5], matchDates: [] });
  put("painLog", suite(14, { zones: { dos: 3, coude: 1 }, notes: { dos: 7, coude: 3 } }));
  for (const sujet of ["sport_du_jour", "forme", "brief", "semaine", "point", "jour"]) {
    const r = await call("lire", { sujet });
    const faits = JSON.stringify(r.faits).length, total = faits + r.regles.length;
    if (process.env.TAILLES) console.log(sujet, "consignes", r.regles.length, "faits", faits, "total", total);
    assert.ok(faits <= 11000 && total <= 16000, `${sujet} : faits ${faits}, total ${total}`);
    assert.ok(sujet === "jour" || r.faits.douleurs_zones.a_consulter, `${sujet} : douleurs_zones présent et entier`);
  }
});

test("exemples remis à JEFFREY : réponses réelles, tous les cas du contrat", async () => {
  const out = [];
  const net = (r) => (r.jeton ? { ...r, jeton: "JETON" } : r);
  const relu = async (cas, action, parametres) => out.push({ cas, question: { action, parametres, verifier: true }, reponse: net(await relire(action, parametres)) });
  const ecrit = async (cas, action, parametres) => {
    signals = [];
    const r = await oui(action, parametres);
    out.push({ cas, question: { action, parametres, verifier: true }, reponse: net(r.relecture), puis_oui: r.ecriture, ...(signals.length ? { signaux: signals } : {}) });
  };
  const vide = () => { mem.clear(); clock(7, 30); };
  await relu("besoin zones", "noter_douleurs", {});
  await relu("besoin note", "noter_douleurs", { dos: 4.5 });
  await relu("besoin reste (matin, genou pas dit)", "noter_douleurs", { dos: 4, coude: 2 });
  await relu("besoin retour_base", "noter_douleurs", { dos: 4, genou: 3 });
  await ecrit("matin, le reste inconnu", "noter_douleurs", { dos: 4, coude: 2, reste: "inconnu" });
  vide(); await ecrit("matin, le genou seul", "noter_douleurs", { genou: 2, retour_base: true });
  vide(); await ecrit("matin, le reste va bien", "noter_douleurs", { dos: 4, reste: "rien" });
  vide(); await ecrit("matin, rien ne fait mal", "noter_douleurs", { rien: true });
  vide(); await ecrit("matin, dos à 8 et le genou : le signal porte brief_du_jour", "noter_douleurs", { dos: 8, genou: 1, retour_base: true });
  vide(); clock(15, 2); put("painLog", [ligne(J, { dos: 4 })]);
  await ecrit("après-midi, dos de 4 à 8 : signal", "noter_douleurs", { dos: 8 });
  await ecrit("après-midi, coude à 6 : pas de signal", "noter_douleurs", { coude: 6 });
  await ecrit("après-midi, deux zones : deux signaux", "noter_douleurs", { achille: 7, coude: 9 });
  vide(); put("basketSchedule", { weekly: [1], matchDates: [] });
  await ecrit("matin d'un jour de basket, dos à 8 : le basket d'aujourd'hui est déconseillé", "noter_douleurs", { dos: 8, reste: "inconnu" });
  vide(); clock(15, 2);
  put("painLog", [{ date: "2026-12-23", zones: { dos: 2 } }, ligne(HIER, { dos: 5 })]);
  await ecrit("corriger hier", "corriger_douleur", { zone: "dos", douleur: 3, jour: "hier" });
  await ecrit("corriger un ancien matin en mots", "corriger_douleur", { zone: "dos", douleur: 3, jour: "2026-12-23" });
  await ecrit("effacer hier", "corriger_douleur", { zone: "dos", effacer: true, jour: "hier" });
  await relu("rien à effacer", "corriger_douleur", { zone: "dos", effacer: true, jour: "hier" });
  put("painLog", [ligne("2026-12-20", { dos: 5 }), { date: "2026-12-26", zones: { dos: 3 }, notes: { dos: 7 } }, { date: HIER, zones: { dos: 3, coude: 2 }, notes: { dos: 7 } }, ligne(J, { dos: 7, achille: 0 }, { partiel: true })]);
  const lectures = {};
  for (const sujet of ["sport_du_jour", "forme", "brief", "semaine", "point", "jour"]) lectures[sujet] = { douleurs_zones: (await call("lire", { sujet })).faits.douleurs_zones };
  const per = (await call("lire", { sujet: "periode", du: "2026-12-26", au: J })).faits;
  const only = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => /^(date|dos|achille|coude)/.test(k)));
  lectures.periode = { totaux_et_moyennes: only(per.totaux_et_moyennes), jours: per.jours.map(only) };
  const value = { note: "Réponses réelles de PROTOCOLE (apps/perso/test/pontDouleurs.test.mjs), valeurs inventées. « JETON » remplace le jeton. « lectures » ne montre que les champs des douleurs.", version: await call("version", {}), agir: out, lectures, regle_douleurs: (await call("lire", { sujet: "forme" })).regles.split("\n\n").find((p) => p.startsWith("DOULEURS :")) };
  delete value.version.appli;
  const file = fileURLToPath(new URL("./snapshots/exemples-pont-quatre-douleurs.json", import.meta.url));
  if (!existsSync(file) || process.env.UPDATE_SNAPSHOTS) writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
  assert.deepEqual(JSON.parse(JSON.stringify(value)), JSON.parse(readFileSync(file, "utf8")));
});
