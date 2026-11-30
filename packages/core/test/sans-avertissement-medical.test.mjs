// 30/11/2026, décision de Yoann : plus d'avertissement médical de principe dans ce que PROTOCOLE
// envoie à un modèle (Jeffrey le répétait à voix haute). La phrase n'apparaît plus nulle part ;
// la consigne courte qui le remplace est présente dans le pont, le chat et les deux analyses.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { buildCoachPrompt, buildBilanPrompt, NO_MEDICAL_DISCLAIMER } from "../src/coach/prompt.js";
import { bridgeRules, BRIDGE_SUBJECTS } from "../src/coach/bridge.js";
import { buildJeffreyRequest } from "../src/coach/jeffrey.js";
import { buildVerseRequest } from "../src/coach/coachContext.js";
import { DEFAULT_TARGETS, PHASES } from "../src/targets.js";
import { fixClock, d, BS } from "./_helpers.mjs";

before(() => fixClock());

const AVIS = /avis m[ée]dical/i;
const data = (phase) => ({
  weight: [], sleep: [], training: [], knee: [], macros: [], notes: [], steps: [], targets: DEFAULT_TARGETS, phase,
  foodLog: [], foodOverrides: {}, profile: "profil test", journal: "Carnet test.", basketSchedule: BS, weeklyPlan: [],
});
const texts = (blocks) => blocks.map((b) => b.text).join("\n");

test("la consigne elle-même ne cite pas la phrase et garde les alertes réelles", () => {
  assert.doesNotMatch(NO_MEDICAL_DISCLAIMER, AVIS);
  assert.match(NO_MEDICAL_DISCLAIMER, /alerte de sécurité réelle/);
});

test("analyses du jour et bilan : plus de phrase, consigne présente, pour les 4 phases", () => {
  for (const phase of Object.keys(PHASES)) {
    const p = buildCoachPrompt(data(phase), "note test");
    const b = buildBilanPrompt({ facts: { fenetreJours: 90 }, phase, targets: DEFAULT_TARGETS, profile: "profil test", notes: [] });
    for (const t of [p.system, p.user, p.facts.system, b.system, b.user]) assert.doesNotMatch(t, AVIS, phase);
    assert.ok(p.user.includes(NO_MEDICAL_DISCLAIMER) && b.user.includes(NO_MEDICAL_DISCLAIMER), phase);
  }
});

test("règles du pont JEFFREY : plus de phrase, consigne présente, pour chaque sujet (avec et sans revue)", () => {
  for (const sujet of BRIDGE_SUBJECTS) {
    for (const revue of [false, true]) {
      const r = bridgeRules("contexte test", sujet, { revue });
      assert.doesNotMatch(r, AVIS, sujet);
      assert.ok(r.includes(NO_MEDICAL_DISCLAIMER), sujet);
    }
  }
});

test("chat de PROTOCOLE et versement au carnet : plus de phrase ; consigne dans le chat", () => {
  const coach = buildCoachPrompt(data("recomposition"), "");
  const chat = buildJeffreyRequest({ coach, persona: "", nextSession: null, history: [{ role: "user", text: "Bonjour" }], heure: "09:00" });
  assert.doesNotMatch(texts(chat.system), AVIS);
  assert.ok(texts(chat.system).includes(NO_MEDICAL_DISCLAIMER));
  const verse = buildVerseRequest({ facts: coach.facts, allowed: { aujourdhui: [], demain: [] }, date: d(1), echanges: "Monsieur : bonjour.", changements: [] });
  assert.doesNotMatch(texts(verse.system), AVIS);
  assert.doesNotMatch(verse.messages[0].content[0].text, AVIS);
});
