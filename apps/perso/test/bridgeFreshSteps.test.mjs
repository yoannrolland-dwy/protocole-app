// Pont JEFFREY (28/11/2026) : pas du jour relus dans Health Connect par le service juste avant une
// lecture, appliqués en mémoire seulement. Données fictives. Le pont ne se charge pas sous Node (il
// tire des écrans .jsx) : la règle vit dans healthMerge.js (withFreshSteps), testée ici, et son
// branchement dans bridge.js / bridgePage.js est vérifié dans le code source.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {}, key: () => null, length: 0 };
globalThis.window = new EventTarget();

const { withFreshSteps } = await import("@rawcare/core/healthMerge");
const { BRIDGE_WRITE_OPS } = await import("../src/lib/restoreGuard.js");

const TODAY = "2026-11-28";
const log = () => [
  { date: "2026-11-27", count: 9100, source: "healthconnect" },
  { date: TODAY, count: 2400, source: "healthconnect" },
];

test("le chiffre relu à l'instant remplace le chiffre rangé pour aujourd'hui", () => {
  const before = log();
  const out = withFreshSteps(before, { date: TODAY, count: 5321 }, TODAY);
  assert.equal(out.find((e) => e.date === TODAY).count, 5321);
  assert.equal(out.find((e) => e.date === "2026-11-27").count, 9100, "la veille ne bouge pas");
  assert.deepEqual(before, log(), "le journal d'origine n'est pas modifié");
});

test("aujourd'hui absent du journal : le chiffre relu est ajouté", () => {
  const out = withFreshSteps([{ date: "2026-11-27", count: 9100 }], { date: TODAY, count: 800 }, TODAY);
  assert.deepEqual(out.at(-1), { date: TODAY, count: 800, source: "healthconnect" });
});

test("relecture absente, d'un autre jour ou invalide : le chiffre rangé reste", () => {
  for (const fresh of [null, undefined, { date: "2026-11-27", count: 5000 }, { date: TODAY, count: -1 },
    { date: TODAY, count: 12.5 }, { date: TODAY, count: "5000" }, { date: TODAY }]) {
    assert.equal(withFreshSteps(log(), fresh, TODAY).find((e) => e.date === TODAY).count, 2400, JSON.stringify(fresh));
  }
});

test("un chiffre relu plus bas (Health Connect vide = 0) ne remplace jamais un chiffre plus haut", () => {
  assert.equal(withFreshSteps(log(), { date: TODAY, count: 0 }, TODAY).find((e) => e.date === TODAY).count, 2400);
  assert.equal(withFreshSteps(log(), { date: TODAY, count: 2000 }, TODAY).find((e) => e.date === TODAY).count, 2400);
  assert.equal(withFreshSteps(null, { date: TODAY, count: 0 }, TODAY).at(-1).count, 0, "journal vide : 0 est un vrai chiffre");
});

test("lire reste une lecture pure : pas dans les opérations qui écrivent", () => {
  assert.ok(!BRIDGE_WRITE_OPS.includes("lire"));
});

test("branchement : la page transmet les pas du service, lire et analyse les appliquent sans écrire stepsLog", () => {
  const page = readFileSync(new URL("../src/bridgePage.js", import.meta.url), "utf8");
  assert.match(page, /req\.pas/);
  assert.match(page, /handleBridgeRequest\(req\.op, req\.json, \{ transport: pageTransport\(bridge\), freshSteps \}\)/);
  const bridge = readFileSync(new URL("../src/lib/bridge.js", import.meta.url), "utf8");
  assert.match(bridge, /withFreshSteps\(data\.steps, freshSteps, today\(\)\)/);
  assert.match(bridge, /readSubject\(args\?\.sujet, args, \{ freshSteps \}\)/);
  assert.match(bridge, /runAnalyse\(\{ type: args\?\.type, transport, freshSteps \}\)/);
  assert.match(bridge, /export function readSubject[\s\S]*?loadDataFresh\(freshSteps\)/);
  assert.match(bridge, /export async function runAnalyse[\s\S]*?loadDataFresh\(freshSteps\)/);
  assert.doesNotMatch(bridge, /store\.set\("stepsLog"/);
});
