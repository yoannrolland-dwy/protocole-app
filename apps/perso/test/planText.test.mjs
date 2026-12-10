// Texte lisible du planning idéal (10/12/2026, pont JEFFREY, sujet `semaine`) : lib/plan.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { planTextFor, planForDate, WEEKLY_PLAN } from "../src/lib/plan.js";

const BS = { weekly: [3, 5], matchDates: ["2026-12-13"] };

test("planTextFor : la ligne du planning du jour, variante avec ou sans match", () => {
  // Semaine du 07/12/2026 : match le dimanche 13 → variante avec match.
  assert.equal(planTextFor(BS, "2026-12-07"), WEEKLY_PLAN.avecMatch[0].texte);
  assert.equal(planTextFor(BS, "2026-12-12"), "Upper B + routine iso quad autonome");
  // Semaine suivante sans match ; le lundi 14 est le lendemain du match → Full Body.
  assert.equal(planTextFor(BS, "2026-12-14"), "Full Body (lendemain de match)");
  assert.equal(planTextFor(BS, "2026-12-17"), "Upper A");
  assert.equal(planTextFor({ weekly: [], matchDates: [] }, "2026-12-20"), "Upper B");
});

test("planForDate : garde ses champs et gagne `texte`", () => {
  const p = planForDate(BS)("2026-12-17");
  assert.deepEqual(Object.keys(p), ["weeklyPlan", "matchWeek", "postMatch", "texte"]);
  assert.deepEqual(p.weeklyPlan, ["Upper"]);
  assert.equal(p.texte, "Upper A");
});
