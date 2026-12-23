import test from "node:test";
import assert from "node:assert/strict";
import { mealNow } from "../src/lib/mealNow.js";

test("aujourd'hui : le repas qui vient, borne de fin exclue", () => {
  const at = (hm) => mealNow({ hm, isToday: true, filled: ["petitdej", "dejeuner"] });
  assert.deepEqual(["06:30", "09:59", "10:00", "13:59", "14:00", "16:59", "17:00", "19:30", "23:10"].map(at),
    ["petitdej", "petitdej", "dejeuner", "dejeuner", "gouter", "gouter", "diner", "diner", "diner"]);
});

test("autre jour : le premier repas encore vide, quelle que soit l'heure", () => {
  assert.equal(mealNow({ hm: "22:00", isToday: false }), "petitdej");
  assert.equal(mealNow({ hm: "08:00", isToday: false, filled: ["petitdej", "dejeuner", "autre"] }), "gouter");
  assert.equal(mealNow({ hm: "08:00", isToday: false, filled: ["petitdej", "dejeuner", "gouter", "diner"] }), "petitdej");
});
