// Relevé de consommation du serveur LiteLLM (16/12/2026) : requête, erreurs, relevé gardé.
// Requêtes simulées et chiffres inventés : aucun réseau, aucun relevé réel.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};
const put = (k, v) => localStorage.setItem(`protocole:${k}`, JSON.stringify(v));
const read = (k) => JSON.parse(localStorage.getItem(`protocole:${k}`));

const {
  fetchServerUsage, cachedServerUsage, usageStale, removeUsageKey, USAGE_URL,
} = await import("../src/lib/usageServer.js");

const fakeServer = (reply) => {
  const calls = [];
  const request = async (o) => { calls.push(o); return reply(o); };
  return { calls, request };
};

const RELEVE = {
  schema: 1, fuseau: "Europe/Paris", genere: "2026-03-10T05:00:00+00:00", couverture: "par_type",
  couvre: { du: null, au: null },
  couvre_par_type: { texte: { du: "2026-03-02", au: "2026-03-09" }, voix: { du: null, au: null } },
  jours: [{ cle: "texte", date: "2026-03-05", type: "texte", modele: "modele-fictif", requetes: 3, reussies: 3, erreurs: 0, caracteres: null, fournisseur: "anthropic", jetons_entree: 100, jetons_sortie: 10, cout_estime_usd: 0.01 }],
  quotas: [], facture: [], derniere_entree: "2026-03-05",
};
const now = new Date("2026-03-10T09:00:00.000Z"); // mardi 10/03, 10 h à Paris

beforeEach(() => { mem.clear(); put("usageKey", "jeton-fictif"); });

test("sans jeton : rien ne part, rien n'est gardé", async () => {
  put("usageKey", "");
  const s = fakeServer(() => ({ status: 200, text: JSON.stringify(RELEVE) }));
  assert.deepEqual(await fetchServerUsage(s.request, now), { ok: false, skipped: true });
  assert.equal(s.calls.length, 0);
  assert.equal(usageStale(now), false);
});

test("requête : GET sur la route, du lundi d'il y a 4 semaines à aujourd'hui, jeton en en-tête", async () => {
  const s = fakeServer(() => ({ status: 200, text: JSON.stringify(RELEVE) }));
  assert.deepEqual(await fetchServerUsage(s.request, now), { ok: true });
  const [c] = s.calls;
  assert.equal(c.method, "GET");
  assert.equal(c.url, `${USAGE_URL}?du=2026-02-09&au=2026-03-10`);
  assert.equal(c.headers.Authorization, "Bearer jeton-fictif");
  assert.equal(c.body, undefined);
  const kept = read("usageServer");
  assert.equal(kept.at, now.toISOString());
  assert.equal(kept.error, null);
  assert.deepEqual(cachedServerUsage().ranges.texte, { from: "2026-03-02", to: "2026-03-09" });
});

test("échecs : message lisible, le dernier relevé valide reste affiché", async () => {
  put("usageServer", { at: "2026-03-09T05:00:00.000Z", json: RELEVE, errorAt: null, error: null });
  const cases = [
    [{ status: 401, text: "" }, "jeton refusé"],
    [{ status: -1, text: "timeout" }, "serveur injoignable"],
    [{ status: 400, text: "" }, "période refusée par le serveur"],
    [{ status: 200, text: "<html>" }, "relevé illisible"],
    [{ status: 200, text: JSON.stringify({ ...RELEVE, schema: 2 }) }, "relevé illisible (format inattendu)"],
    [{ status: 200, text: JSON.stringify({ schema: 1 }) }, "relevé illisible (format inattendu)"],
  ];
  for (const [reply, error] of cases) {
    const s = fakeServer(() => reply);
    assert.deepEqual(await fetchServerUsage(s.request, now), { ok: false, error });
    const kept = read("usageServer");
    assert.equal(kept.at, "2026-03-09T05:00:00.000Z", error);
    assert.deepEqual(kept.json, RELEVE, error);
    assert.equal(kept.error, error);
    assert.ok(cachedServerUsage(), error);
  }
});

test("échec sans relevé gardé : rien à afficher, l'écran reste sur le téléphone", async () => {
  const s = fakeServer(() => ({ status: 401, text: "" }));
  await fetchServerUsage(s.request, now);
  assert.equal(cachedServerUsage(), null);
  assert.equal(read("usageServer").error, "jeton refusé");
});

test("relevé de moins d'une heure : pas redemandé ; plus vieux : redemandé", () => {
  put("usageServer", { at: "2026-03-10T08:30:00.000Z", json: RELEVE });
  assert.equal(usageStale(now), false);
  put("usageServer", { at: "2026-03-10T07:30:00.000Z", json: RELEVE });
  assert.equal(usageStale(now), true);
});

test("retirer le jeton efface aussi le relevé gardé", () => {
  put("usageServer", { at: "2026-03-10T08:30:00.000Z", json: RELEVE });
  removeUsageKey();
  assert.equal(read("usageKey"), "");
  assert.equal(read("usageServer"), null);
  assert.equal(cachedServerUsage(), null);
});
