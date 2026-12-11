// Signal de santé du genou (11/12/2026) : branchement sur chaque écriture du journal du genou.
// Faux stockage, données fictives. L'app, le pont et la page du brief ne se chargent pas sous Node
// (ils tirent des écrans .jsx) : la décision vit dans core/coach/santeSignal.js (testée dans
// packages/core/test/proactiviteLot2.test.mjs) ; ici, applyActionStored (chargeable) et le
// branchement des autres fichiers, vérifié dans le code source.
import { test } from "node:test";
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

const { applyActionStored } = await import("../src/lib/jeffreyNotify.js");
const { store, getSync } = await import("../src/store.js");
const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("applyActionStored genou : onKnee reçoit le journal d'avant et d'après, une fois écrit", async () => {
  await store.set("kneeLog", [{ date: "2026-12-10", pain: 2, baseline: true }]);
  const calls = [];
  applyActionStored({ kind: "genou", date: "2026-12-11", pain: 7, baseline: true }, { onKnee: (b, a) => calls.push([b, a]) });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0][0], [{ date: "2026-12-10", pain: 2, baseline: true }]);
  assert.deepEqual(calls[0][1], getSync("kneeLog", []));
  assert.equal(calls[0][1].find((e) => e.date === "2026-12-11").pain, 7);
});

test("applyActionStored : sans onKnee (ancien appel) le genou s'écrit comme avant ; les autres actions ne préviennent pas", async () => {
  applyActionStored({ kind: "genou", date: "2026-12-11", pain: 3, baseline: true });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(getSync("kneeLog", []).find((e) => e.date === "2026-12-11").pain, 3);
  const calls = [];
  applyActionStored({ kind: "genou_efface", date: "2026-12-11" }, { onKnee: () => calls.push(1) });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(calls.length, 0, "une suppression ne prévient pas");
});

test("branchement : écran (save.knee), pont (agir) et réponse à la notification passent par afterKneeWrite", () => {
  const app = src("../src/App.jsx");
  assert.match(app, /store\.set\("kneeLog", v\)\.then\(\(ok\) => \{ if \(ok\) afterKneeWrite\(before, v, \{ briefEnabled: briefOn \}\); \}\)/);
  assert.match(src("../src/lib/bridge.js"), /applyActionStored\(res\.act, \{ onKnee: afterKneeWrite \}\)/);
  assert.match(src("../src/lib/brief.js"), /apply: \(act\) => applyActionStored\(act, \{ onKnee: afterKneeWrite \}\)/);
  const s = src("../src/lib/santeSignal.js");
  assert.match(s, /window\.JeffreyBridgePage \|\| window\.BriefBridge/);
  assert.match(s, /knee: after/, "séances écartées recalculées avec le nouveau journal");
  assert.match(s, /briefAfterKnee\(\{ now: new Date\(\), today: t, knee: after, state: getSync\("jeffreyBrief", \{\}\) \|\| \{\}, enabled \}\)/, "brief du matin lancé par cette note (S37)");
});

test("natif : diffusion PROTOCOLE_SANTE sans condition de casque, trois voies d'envoi, essai adb", () => {
  const base = "../android/app/src/main/";
  const sig = src(`${base}java/com/yoannrolland/protocole/JeffreySignal.kt`);
  assert.match(sig, /ACTION_SANTE = "fr\.yrolland\.jeffrey\.action\.PROTOCOLE_SANTE"/);
  assert.match(sig, /SANTE_RECEIVER = "fr\.yrolland\.jeffrey\.protocole\.SanteSignalReceiver"/);
  assert.match(sig, /sendSante\(context: Context, json: String\): String = send\(context, ACTION_SANTE, SANTE_RECEIVER, json, "genou au rouge", needHeadset = false\)/);
  // Les trois autres signaux gardent la règle du casque (valeur par défaut).
  for (const f of ["sendRecord", "sendExercise", "sendSession"]) assert.match(sig, new RegExp(`fun ${f}\\(context: Context, json: String\\): String = send\\([^)]*"\\)\\n`));
  assert.match(src(`${base}java/com/yoannrolland/protocole/BriefPlugin.kt`), /fun signalSante\(call: PluginCall\)/);
  assert.match(src(`${base}java/com/yoannrolland/protocole/BriefRunner.kt`), /@JavascriptInterface fun signalSante\(json: String\)/);
  assert.match(src(`${base}java/com/yoannrolland/protocole/bridge/JeffreyBridgeService.kt`), /@JavascriptInterface fun signalSante\(json: String\)/);
  assert.match(src(`${base}AndroidManifest.xml`), /android:name="\.SanteSignalTestReceiver"\s+android:exported="true"\s+android:permission="android\.permission\.DUMP"/);
});
