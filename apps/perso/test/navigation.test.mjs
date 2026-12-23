// Navigation à quatre onglets (piste B, lot 1, 23/12/2026) : aucune ancienne clé d'écran ne doit
// mener à un écran vide, et les pages de l'ancien onglet Analyse restent toutes accessibles.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveScreen, faceOf, TRAIN_SUBS, NUTRITION_SUBS } from "../src/lib/navigation.js";

const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("anciennes clés : redirigées, jamais d'écran vide", () => {
  assert.deepEqual(resolveScreen("perf"), { tab: "macro", sub: "depense" });
  assert.deepEqual(resolveScreen("macro"), { tab: "macro", sub: "journal" });
  for (const k of ["weight", "sleep", "steps", "pain"]) assert.deepEqual(resolveScreen(k), { tab: "corps", sub: k });
  for (const k of ["dash", "train", "corps"]) assert.deepEqual(resolveScreen(k), { tab: k });
  assert.deepEqual(resolveScreen("inconnu"), { tab: "dash" });
});

test("tuiles du widget Android : chacune ouvre un vrai écran", () => {
  const kt = src("../android/app/src/main/java/com/yoannrolland/protocole/DashboardWidgetProvider.kt");
  const keys = [...kt.matchAll(/Triple\(R\.id\.\w+, "(\w+)"/g)].map((m) => m[1]);
  assert.equal(keys.length, 5);
  for (const k of keys) if (k !== "dash") assert.notEqual(resolveScreen(k).tab, "dash", k);
});

test("faces : rien de perdu, et les clés de Corps suivent CorpsTab", () => {
  assert.deepEqual(TRAIN_SUBS.analyser.map((s) => s.key).sort(), ["force", "historique", "progression", "reperes"]);
  assert.deepEqual(NUTRITION_SUBS.analyser.map((s) => s.key), ["depense", "calories"]);
  assert.equal(faceOf(TRAIN_SUBS, "seance"), "agir");
  assert.equal(faceOf(NUTRITION_SUBS, "calories"), "analyser");
  const corps = src("../src/screens/CorpsTab.jsx");
  for (const k of [...corps.matchAll(/key: "(\w+)"/g)].map((m) => m[1])) assert.equal(resolveScreen(k).tab, "corps", k);
});
