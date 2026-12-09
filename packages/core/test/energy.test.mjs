// Scores façon Samsung Health (07/12/2026) : nuits et journées FICTIVES (les vrais chiffres de
// réglage sont des données de santé, gardés hors du dépôt).
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeSleepScore, computeEnergyScore, isPoorNight, scoreLabel, qualityFromScore } from "../src/energy.js";
import { shiftDateKey } from "../src/dateUtils.js";

const T0 = "2026-12-07";
const d = (k) => shiftDateKey(T0, -k);

test("score de sommeil : la durée d'abord, environ 4 points par heure à partir de 6 h", () => {
  assert.equal(computeSleepScore({ hours: 6 }), 82);
  assert.equal(computeSleepScore({ hours: 7 }), 86);
  assert.equal(computeSleepScore({ hours: 8 }), 90);
  assert.equal(computeSleepScore({ hours: 12 }), 94); // plafonné à 9 h
  assert.equal(computeSleepScore({ hours: 4 }), 58);  // hypothèse sous 6 h : pente plus raide
  assert.equal(computeSleepScore({ hours: 0 }), 10);
  assert.equal(computeSleepScore(null), null);
  assert.equal(computeSleepScore({ quality: 4 }), null);
});

test("score de sommeil : les phases ne retirent des points que hors norme", () => {
  const normal = { hours: 6.5, deep: 60, rem: 100, awake: 25 };
  assert.equal(computeSleepScore(normal), computeSleepScore({ hours: 6.5 }));
  // Paradoxal à 15 % et 50 min d'éveil : nuit « Bon » plutôt qu'« Excellent ».
  const hachee = { hours: 6.67, deep: 95, rem: 60, awake: 50 };
  assert.equal(computeSleepScore(hachee), 79);
  assert.equal(scoreLabel(computeSleepScore(hachee)), "Bon");
  // Sommeil profond quasi absent : retrait.
  assert.ok(computeSleepScore({ hours: 6.5, deep: 10, rem: 100, awake: 25 }) < computeSleepScore(normal));
});

test("mauvaise nuit : moins de 6 h OU qualité 2/4 ou moins", () => {
  assert.equal(isPoorNight({ hours: 5.9, quality: 4 }), true);
  assert.equal(isPoorNight({ hours: 7.5, quality: 2 }), true);
  assert.equal(isPoorNight({ hours: 6, quality: 3 }), false);
  assert.equal(isPoorNight({ hours: 6.5 }), false);
  assert.equal(isPoorNight(null), false);
});

// Une semaine ordinaire : FC de nuit stable à 52, 12 000 pas, nuits de 7 h (score 86), couchers vers 23 h.
function week({ bpm = 52, steps = 12000, hours = 7, bed = "23:00", last = {} } = {}) {
  const rhrLog = [], sleepLog = [], stepsLog = [];
  for (let k = 0; k <= 8; k++) {
    rhrLog.push({ date: d(k), bpm: k === 0 ? bpm : 52 });
    stepsLog.push({ date: d(k), count: k === 1 ? steps : 12000 });
    sleepLog.push({ date: d(k), hours, deep: 60, rem: 100, awake: 25, bed, ...(k === 0 ? last : {}) });
  }
  return { rhrLog, sleepLog, stepsLog, napLog: [] };
}

test("score d'énergie : 90 quand tout va bien, sieste en bonus, plafond 100", () => {
  const e = computeEnergyScore(T0, week());
  assert.equal(e.status, "ok");
  assert.equal(e.total, 90);
  assert.deepEqual(e.modules.map((m) => m.key), ["rhr", "sleep", "steps", "regularity", "nap"]);
  const nap = computeEnergyScore(T0, { ...week(), napLog: [{ date: T0, minutes: 20 }] });
  assert.equal(nap.total, 95);
});

test("score d'énergie : la FC de nuit au-dessus de la moyenne coûte, avec un plafond", () => {
  const plus3 = computeEnergyScore(T0, week({ bpm: 55 }));
  const plus7 = computeEnergyScore(T0, week({ bpm: 59 }));
  assert.equal(plus3.modules[0].points, 24);
  assert.equal(plus7.modules[0].points, 19);
  assert.ok(plus7.total >= 78 && plus7.total < plus3.total);
  // Une FC plus basse que d'habitude ne donne pas de points en plus.
  assert.equal(computeEnergyScore(T0, week({ bpm: 48 })).total, 90);
});

test("score d'énergie : trop d'activité la veille coûte, une journée calme coûte peu", () => {
  const grosse = computeEnergyScore(T0, week({ steps: 16500 }));
  assert.equal(grosse.modules.find((m) => m.key === "steps").points, 17);
  const repos = computeEnergyScore(T0, week({ steps: 3000 }));
  assert.equal(repos.modules.find((m) => m.key === "steps").points, 22);
  // Une journée de repos ne vaut jamais plus qu'une journée normale.
  assert.ok(repos.total <= computeEnergyScore(T0, week()).total);
});

test("score d'énergie : nuits courtes et couchers irréguliers", () => {
  const courtes = computeEnergyScore(T0, week({ hours: 5.5 }));
  assert.ok(courtes.total < 80, `nuits de 5 h 30 : ${courtes.total}`);
  const base = week();
  base.sleepLog.find((n) => n.date === d(3)).bed = "05:00"; // une seule nuit hors norme
  assert.equal(computeEnergyScore(T0, base).modules.find((m) => m.key === "regularity").points, 10);
  const chaos = week();
  ["21:00", "01:30", "22:00", "03:00", "20:30", "02:30", "23:00"].forEach((b, k) => { chaos.sleepLog.find((n) => n.date === d(k)).bed = b; });
  assert.ok(computeEnergyScore(T0, chaos).modules.find((m) => m.key === "regularity").points < 10);
});

test("score d'énergie : jamais de total inventé quand une donnée manque", () => {
  const w = week();
  const e = computeEnergyScore(T0, { ...w, rhrLog: [{ date: T0, bpm: 52 }] });
  assert.equal(e.status, "insufficient");
  assert.equal(e.total, undefined);
  const sansCoucher = { ...w, sleepLog: w.sleepLog.map(({ bed, ...n }) => n) };
  assert.equal(computeEnergyScore(T0, sansCoucher).status, "insufficient");
});

test("étoiles de qualité (09/12/2026) : mêmes paliers que les libellés du score", () => {
  assert.deepEqual([100, 85, 84, 75, 74, 60, 59, 0].map(qualityFromScore), [4, 4, 3, 3, 2, 2, 1, 1]);
  assert.equal(qualityFromScore(null), null);
});
