// Jamais deux séances du bas du corps deux jours de suite (10/12/2026, décision de Yoann) :
// Lower A, B, C ou Full Body la veille → les quatre « à éviter » aujourd'hui, et demain si un bas
// du corps est fait ou en cours aujourd'hui. Le basket n'est pas concerné. Données synthétiques.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { recommendSessions } from "../src/recommender.js";
import { nextSessions } from "../src/nextSession.js";
import { allowedSessions } from "../src/coach/jeffrey.js";
import { startWarning } from "../src/coach/bridgeActions.js";
import { fixClock, BS, planFor, at, session, kneeOk, kneeRed } from "./_helpers.mjs";

before(() => fixClock());
const T = { cut: { enabled: false } };
// Lundi 12/10/2026 (semaine sans match : pas de match le dimanche 18/10), veille = dimanche 11/10.
const LUNDI = "2026-10-12", DIMANCHE = "2026-10-11";
const reco = (o = {}) => recommendSessions({ training: [], knee: kneeOk(LUNDI), sleep: [], targets: T, asOf: LUNDI, limit: 20, ...o });
const isLowerType = (t) => /^(Lower|Full Body)/.test(t);
const LOWER4 = ["Lower A", "Lower B", "Lower C", "Full Body"];
const list = (r) => r.suggestions.map((s) => s.type).join();

test("Lower B la veille → aucun bas du corps proposé, même au planning et à 1 Lower sur 7 j ; les quatre à éviter", () => {
  const r = reco({ training: [session(DIMANCHE, "Lower B")], weeklyPlan: ["Lower"] });
  assert.ok(!r.suggestions.some((s) => isLowerType(s.type)), list(r));
  const labels = r.avoid.map((a) => a.type);
  assert.ok(labels.includes("Lower A / B / C") && labels.includes("Full Body"), labels.join());
  const a = r.avoid.find((x) => x.type === "Full Body");
  assert.match(a.reason, /^Lower B fait la veille/);
  assert.match(a.reason, /48 h/);
});

test("Full Body la veille → Lower écarté ; Lower C + match la veille, lendemain de match → Full Body écarté", () => {
  let r = reco({ training: [session(DIMANCHE, "Full Body")], weeklyPlan: ["Lower"] });
  assert.ok(!r.suggestions.some((s) => isLowerType(s.type)), list(r));
  assert.match(r.avoid.find((x) => x.type === "Lower A / B / C").reason, /^Full Body fait la veille/);
  r = reco({ training: [session(DIMANCHE, "Lower C"), session(DIMANCHE, "Basket")], postMatch: true, weeklyPlan: ["Full Body"] });
  assert.ok(!r.suggestions.some((s) => s.type === "Full Body"), list(r));
  assert.ok(r.avoid.some((x) => x.type === "Full Body" && /^Lower C fait la veille/.test(x.reason)));
});

test("basket la veille ou Lower l'avant-veille → le bas du corps reste proposé (pas le gate 48 h du genou)", () => {
  let r = reco({ training: [session(DIMANCHE, "Basket")], weeklyPlan: ["Lower"] });
  assert.ok(isLowerType(r.suggestions[0].type), list(r));
  r = reco({ training: [session("2026-10-10", "Lower B")], weeklyPlan: ["Lower"] });
  assert.ok(isLowerType(r.suggestions[0].type), list(r));
  assert.ok(!r.avoid.some((a) => /veille/.test(a.reason)));
});

test("genou hors base : sa raison passe avant celle de la veille", () => {
  const r = reco({ training: [session(DIMANCHE, "Lower B")], knee: kneeRed(LUNDI) });
  const lower = r.avoid.filter((a) => isLowerType(a.type));
  assert.equal(lower.length, 1);
  assert.match(lower[0].reason, /^Genou/);
});

test("séance en cours la veille (`inProgress`) : compte comme faite ; un autre jour ou un haut du corps, rien", () => {
  let r = reco({ inProgress: { date: DIMANCHE, type: "Lower B" } });
  assert.match(r.avoid.find((x) => x.type === "Full Body")?.reason || "", /^Lower B commencé la veille/);
  r = reco({ inProgress: { date: "2026-10-10", type: "Lower B" } });
  assert.ok(r.suggestions.some((s) => isLowerType(s.type)), list(r));
  r = reco({ inProgress: { date: DIMANCHE, type: "Upper B" } });
  assert.ok(!r.avoid.some((a) => /veille/.test(a.reason)));
});

// Dimanche 18/10/2026 (pas de match), lendemain lundi 19/10 au planning Lower.
const DIM = "2026-10-18";
const run = (h, o = {}, draft) => nextSessions({
  now: at(DIM, h),
  base: { training: [], knee: kneeOk(DIM), sleep: [], targets: T, basketSchedule: BS, ...o },
  planFor, draft,
});

test("demain : sans Lower aujourd'hui, Lower en tête lundi ; Lower B fait dimanche → les quatre écartés lundi, refusés à JEFFREY", () => {
  let r = run(9);
  assert.ok(isLowerType(r.tomorrow.suggestions[0].type), list(r.tomorrow));
  r = run(15, { training: [session(DIM, "Lower B")] });
  assert.ok(!r.tomorrow.suggestions.some((s) => isLowerType(s.type)), list(r.tomorrow));
  const why = (type) => r.tomorrow.notProposed.find((x) => x.type === type);
  for (const t of LOWER4) assert.equal(why(t)?.kind, "avoid", `${t} : ${JSON.stringify(why(t))}`);
  assert.ok(!allowedSessions(r).demain.some(isLowerType), allowedSessions(r).demain.join());
});

test("lundi 9h après Lower B dimanche : les quatre en rouge « à éviter », refusés à JEFFREY, avertis au démarrage", () => {
  const r = nextSessions({
    now: at("2026-10-19", 9),
    base: { training: [session(DIM, "Lower B")], knee: kneeOk("2026-10-19"), sleep: [], targets: T, basketSchedule: BS },
    planFor,
  });
  const labels = r.today.avoid.map((a) => a.type);
  assert.ok(labels.includes("Lower A / B / C") && labels.includes("Full Body"), labels.join());
  assert.ok(!r.today.suggestions.some((s) => isLowerType(s.type)), list(r.today));
  assert.ok(!allowedSessions(r).aujourdhui.some(isLowerType), allowedSessions(r).aujourdhui.join());
  assert.match(startWarning("Lower A", r.today), /attention, non recommandée aujourd'hui : Lower B fait la veille/);
});

test("demain : un Lower ouvert dans le carnet aujourd'hui (pas encore enregistré) l'écarte aussi ; un brouillon d'un autre jour, non", () => {
  let r = run(10, {}, { type: "Lower B", date: DIM, exos: [] });
  assert.ok(!r.tomorrow.suggestions.some((s) => isLowerType(s.type)), list(r.tomorrow));
  assert.match(r.tomorrow.avoid.find((a) => a.type === "Full Body")?.reason || "", /^Lower B commencé la veille/);
  assert.ok(!allowedSessions(r).demain.some(isLowerType));
  r = run(10, {}, { type: "Lower B", date: "2026-10-17", exos: [] });
  assert.ok(isLowerType(r.tomorrow.suggestions[0].type), list(r.tomorrow));
});
