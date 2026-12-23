// Navigation à quatre onglets (piste B, lot 1, 23/12/2026) : aucune ancienne clé d'écran ne doit
// mener à un écran vide, et les pages de l'ancien onglet Analyse restent toutes accessibles.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveScreen, faceOf, detailOf, TRAIN_SUBS, NUTRITION_SUBS, CORPS_SUBS } from "../src/lib/navigation.js";

const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("anciennes clés : redirigées, jamais d'écran vide", () => {
  assert.deepEqual(resolveScreen("perf"), { tab: "macro", sub: "bilan" });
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

test("faces : rien de perdu, chaque page de détail a un retour", () => {
  assert.deepEqual(TRAIN_SUBS.analyser.map((s) => s.key).sort(), ["bilan", "force", "historique", "progression", "reperes"]);
  assert.deepEqual(NUTRITION_SUBS.agir.map((s) => s.key), ["journal", "recettes", "aliments"]);
  assert.deepEqual(NUTRITION_SUBS.analyser.map((s) => s.key), ["bilan", "depense", "calories"]);
  assert.equal(faceOf(TRAIN_SUBS, "seance"), "agir");
  assert.equal(faceOf(NUTRITION_SUBS, "calories"), "analyser");
  assert.equal(detailOf(NUTRITION_SUBS, "journal"), null);
  assert.equal(detailOf(NUTRITION_SUBS, "aliments").home, "journal");
  assert.equal(detailOf(TRAIN_SUBS, "force").home, "bilan");
});

test("chaque page de détail est ouverte par une ligne de sa première page", () => {
  const opens = (file, how) => [...src(file).matchAll(how)].map((m) => m[1]);
  const pages = (list) => list.slice(1).map((s) => s.key).sort();
  assert.deepEqual(opens("../src/screens/train/TrainReview.jsx", /onOpen\("(\w+)"\)/g).sort(), pages(TRAIN_SUBS.analyser));
  assert.deepEqual(opens("../src/nutrition/BalanceView.jsx", /onOpen\("(\w+)"\)/g).sort(), pages(NUTRITION_SUBS.analyser));
  assert.deepEqual([...new Set(opens("../src/nutrition/NutritionTab.jsx", /setSub\("(\w+)"\)/g))].filter((k) => k !== "journal").sort(), pages(NUTRITION_SUBS.agir));
});

test("Corps : chaque mesure a son écran, et les tuiles ouvrent la face Analyser", () => {
  const app = src("../src/App.jsx");
  for (const { key } of [...CORPS_SUBS.agir, ...CORPS_SUBS.analyser]) assert.match(app, new RegExp(`corpsSub === "${key}"`));
  for (const { key } of CORPS_SUBS.analyser) {
    assert.deepEqual(resolveScreen(key), { tab: "corps", sub: key });
    assert.equal(faceOf(CORPS_SUBS, key), "analyser");
  }
});
