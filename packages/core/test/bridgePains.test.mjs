// Les quatre douleurs pour JEFFREY (24/12/2026) : bilan incomplet, report zone par zone, lecture, tailles.
// Contrat : docs/suivi-jeffrey/2026-12-24-quatre-douleurs-voix.md. Données inventées, horloge figée. Les
// échanges du pont (relecture, écriture, brief, alerte) sont dans apps/perso/test/pontDouleurs.test.mjs.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { checkInDone, consultAdvice, entryOf, isNoted, painEntry, painState, replaceDay, withPains, withoutPain, zoneOf } from "../src/douleurs.js";
import { careLevel } from "../src/session/soins.js";
import { painZones, painDay, painRow, painHealthSignals } from "../src/coach/bridgePains.js";
import { buildReading, bridgeRules, BRIDGE_CAPACITES } from "../src/coach/bridge.js";
import { buildCoachPrompt } from "../src/coach/prompt.js";
import { periodFacts } from "../src/coach/bridgeHistory.js";
import { nextSessions } from "../src/nextSession.js";
import { DEFAULT_TARGETS } from "../src/targets.js";
import { fixClock, T0, d, NOW, BS, planFor } from "./_helpers.mjs";

before(() => fixClock());

test("bilan incomplet : 0 dit écrit, zone absente « pas notée », complet une fois les trois zones là", () => {
  const a = withPains([], T0, { dos: 4, coude: 0 });
  assert.deepEqual(a, [{ date: T0, zones: { dos: 2 }, notes: { dos: 4, coude: 0 }, partiel: true }]);
  assert.deepEqual([zoneOf(a[0], "coude"), zoneOf(a[0], "achille")], [{ niveau: 0, note: 0 }, { niveau: 0, note: null }]);
  assert.deepEqual([isNoted(a[0], "coude"), isNoted(a[0], "achille"), checkInDone(a, T0)], [true, false, false]);
  const b = withPains(a, T0, { achille: 0 });
  assert.deepEqual(b, [{ date: T0, zones: { dos: 2 }, notes: { dos: 4 } }], "même forme qu'un bilan fait à l'écran");
  assert.equal(checkInDone(b, T0), true);
  // L'écran complète une ligne incomplète : `partiel` disparaît.
  assert.deepEqual(replaceDay(a, painEntry(T0, { dos: 4 }, a[0])), b);
  assert.equal(withPains(a, T0, {}), a, "rien de dit, rien d'écrit");
});

test("effacer une zone : les autres gardent leur note, leur 0 et leur ancien mot", () => {
  const complet = [{ date: T0, zones: { dos: 2 }, notes: { dos: 5 } }];
  assert.deepEqual(withoutPain(complet, T0, "dos"), [{ date: T0, zones: {}, notes: { achille: 0, coude: 0 }, partiel: true }]);
  const mots = [{ date: T0, zones: { dos: 2, coude: 3 } }];
  const e = withoutPain(mots, T0, "dos");
  assert.deepEqual(painDay(e, T0), { dos: null, achille: { note: 0 }, coude: { mot: "fort" } });
  // Ancien matin en mots : noter une zone laisse les mots des autres.
  assert.deepEqual(painDay(withPains(mots, T0, { dos: 3 }), T0), { dos: { note: 3 }, achille: { note: 0 }, coude: { mot: "fort" } });
  // Dernière zone notée du jour : le bilan de ce jour disparaît.
  assert.deepEqual(withoutPain(withPains([], T0, { dos: 4 }), T0, "dos"), []);
});

test("report de la veille zone par zone, un seul jour ; la lecture ne le montre pas", () => {
  const log = withPains([{ date: d(1), zones: { dos: 2, coude: 3 }, notes: { dos: 5, coude: 8 } }], T0, { dos: 0 });
  const st = painState(log, T0);
  assert.deepEqual([st.notes, st.reporte], [{ dos: 0, achille: 0, coude: 8 }, true]);
  assert.deepEqual(st.le, { dos: T0, achille: d(1), coude: d(1) });
  assert.deepEqual(painState(log, d(-1)).notes, { dos: 0, achille: null, coude: null }, "le lendemain, la veille ne compte plus");
  assert.deepEqual(painZones(log, T0).coude.aujourdhui, null);
  assert.deepEqual(painZones(log, T0).coude.hier, { note: 8 });
  // Sans bilan du jour : comme avant.
  assert.deepEqual(painState(log.slice(0, 1), T0).notes, { dos: 5, achille: 0, coude: 8 });
});

test("soins : une zone pas notée la veille n'est pas un matin sans douleur", () => {
  // Achille à 8 avant-hier, pas dit hier, 5 ce matin : la baisse n'est vue qu'un matin, le palier reste 3.
  let log = withPains([], d(2), { achille: 8 });
  log = withPains(log, d(1), { dos: 0 });
  log = withPains(log, T0, { achille: 5 });
  assert.equal(careLevel(painState(log, T0), "achille", 2), 3);
  assert.equal(consultAdvice(withPains(withPains(withPains([], d(2), { dos: 7 }), d(1), { coude: 1 }), T0, { dos: 7 }), T0).length, 0, "un matin pas noté n'est pas un matin à 7");
});

test("douleurs_zones : moyennes sur les notes seules, mots à part, null si pas noté", () => {
  const log = [
    { date: d(20), zones: { dos: 3 }, notes: { dos: 9 } },
    { date: d(9), zones: { dos: 2 }, notes: { dos: 6 } },
    { date: d(8), zones: { dos: 3 } },
    { date: d(1), zones: { dos: 3 }, notes: { dos: 7 } },
    { date: T0, zones: { dos: 2 }, notes: { dos: 4, achille: 0 }, partiel: true },
  ];
  const z = painZones(log, T0);
  assert.deepEqual(z.dos, { aujourdhui: { note: 4 }, hier: { note: 7 }, resume: { derniere_note: 4, derniere_date: T0, moy_7j: 5.5, moy_7j_precedents: 6, jours_7_ou_plus_14j: 1 } });
  assert.deepEqual([z.coude.aujourdhui, z.coude.hier], [null, { note: 0 }]);
  assert.deepEqual(painZones([], T0), { dos: { aujourdhui: null, hier: null, resume: null }, achille: { aujourdhui: null, hier: null, resume: null }, coude: { aujourdhui: null, hier: null, resume: null } });
  const trois = [2, 1, 0].reduce((l, n) => withPains(l, d(n), { dos: 7 }), []);
  assert.match(painZones(trois, T0).a_consulter[0], /^Bas du dos : 7\/10 ou plus 3 matins de suite/);
  assert.deepEqual(painRow(log, d(8)), { dos_mot: "fort", achille: 0, coude: 0 });
  assert.deepEqual(painRow(log, T0), { dos: 4, achille: 0 }, "coude absent : pas noté");
});

const reading = (sujet, data = {}, demande) => {
  const base = { weight: [], sleep: [], training: [], knee: [], macros: [], notes: [], steps: [], rhr: [], naps: [], foodLog: [], overrides: {}, targets: DEFAULT_TARGETS, basketSchedule: BS, painLog: [], ...data };
  const next = nextSessions({ now: NOW, base, planFor });
  const coach = buildCoachPrompt({ ...base, phase: "seche", nextSession: next }, "");
  return buildReading(sujet, { date: T0, heure: "10:00", coach, nextSession: next, energy: null, napMinutes: null, missing: [], reminders: [], data: base, planFor, demande });
};

test("lecture : le champ est dans chaque sujet du contrat, avec ses consignes ; ailleurs rien ne change", () => {
  const painLog = withPains([], T0, { dos: 4 });
  for (const s of ["sport_du_jour", "forme", "brief", "semaine", "point"]) {
    const r = reading(s, { painLog });
    assert.deepEqual(r.faits.douleurs_zones.dos.aujourdhui, { note: 4 }, s);
    assert.equal(r.faits.douleurs_zones.achille.aujourdhui, null, s);
    assert.match(r.regles, /DOULEURS : « douleurs_zones »/, s);
  }
  assert.deepEqual(reading("jour", { painLog }).faits.douleurs_zones, { dos: { note: 4 }, achille: null, coude: null });
  const p = reading("periode", { painLog: withPains(painLog, d(1), { dos: 6, coude: 0 }) }, { du: d(1), au: T0 }).faits;
  assert.deepEqual(p.totaux_et_moyennes.dos, { moyenne: 6, min: 6, max: 6, jours: 1 });
  assert.equal(p.totaux_et_moyennes.achille, null);
  assert.ok(!("achille" in p.jours[0]) && p.jours[0].coude === 0);
  for (const s of ["macros", "rythme", "contexte", "carnet"]) assert.doesNotMatch(bridgeRules("", s), /DOULEURS :/, s);
  for (const c of ["douleurs_voix", "douleurs_zones", "signal_sante_zones"]) assert.ok(BRIDGE_CAPACITES.includes(c));
});

test("tailles : douleurs_zones et ses consignes restent courts, une année tient dans une réponse", () => {
  let log = [];
  for (let i = 0; i < 366; i++) log.push({ date: d(i + 1), zones: { dos: 3, achille: 3, coude: 3 }, notes: { dos: 10, achille: 10, coude: 10 } });
  log = log.reverse();
  const taille = JSON.stringify(painZones(log, T0)).length;
  assert.ok(taille < 1300, `douleurs_zones : ${taille} caractères`);
  const sans = bridgeRules("", "semaine").length;
  assert.ok(sans < 9000, `consignes de semaine : ${sans}`);
  const an = JSON.stringify(periodFacts(d(366), d(1), { painLog: log }, { today: T0, planFor })).length;
  const vide = JSON.stringify(periodFacts(d(366), d(1), { painLog: [] }, { today: T0, planFor })).length;
  assert.ok(an - vide < 15000, `ajout sur un an : ${an - vide}`);
});

test("alerte : 7 oui, 6 non ; nouvelle ou changée, la plus récente de sa zone, aujourd'hui ou hier", () => {
  const sig = (before, after) => painHealthSignals({ before, after, today: T0, heure: "15:00" }).map((s) => [s.zone, s.douleur, s.date]);
  const say = (log, day, notes) => sig(log, withPains(log, day, notes));
  assert.deepEqual(say([], T0, { dos: 6 }), []);
  assert.deepEqual(say([], T0, { dos: 7, coude: 9 }), [["coude", 9, T0], ["dos", 7, T0]], "la plus douloureuse d'abord");
  const dos7 = withPains([], T0, { dos: 7 });
  assert.deepEqual(say(dos7, T0, { dos: 7 }), [], "même note : rien");
  assert.deepEqual(say(dos7, T0, { coude: 2 }), [], "une autre zone ne relance pas le dos");
  assert.deepEqual(say(dos7, T0, { dos: 8 }), [["dos", 8, T0]]);
  assert.deepEqual(sig(dos7, withoutPain(dos7, T0, "dos")), []);
  assert.deepEqual(say(dos7, d(1), { dos: 9 }), [], "un jour plus récent est noté");
  assert.deepEqual(say([], d(1), { dos: 9 }), [["dos", 9, d(1)]]);
  assert.deepEqual(say([], d(3), { dos: 9 }), [], "trop ancien pour compter encore");
});
