// Confirmation d'une action (decideAction, J4.3, 30/10/2026), encore utilisée par le pont. La
// notification de conversation de Jeffrey (`notificationSpec`) a été retirée le 20/12/2026.
import { test } from "node:test";
import assert from "node:assert/strict";
import { decideAction, CANCELLED_RESULT } from "@rawcare/core/coach/jeffrey";

test("decideAction : confirmer écrit l'action, annuler ne fait rien, une action déjà traitée est ignorée", () => {
  const entries = [{ id: "a", role: "assistant", actions: [{ id: "t", kind: "genou", pain: 3, baseline: null, label: "Genou 3/10", status: "pending" }], toolResults: {} }];
  const applied = [];
  const ok = decideAction(entries, "a", "t", { ok: true, baseline: false, apply: (act) => { applied.push(act); return null; }, doneText: "Fait, Monsieur." });
  assert.equal(applied[0].baseline, false);
  assert.equal(ok[0].actions[0].status, "done");
  assert.equal(ok[0].actions[0].label, "Genou 3/10, pas revenu à la base");
  assert.match(ok[0].toolResults.t, /Monsieur a confirmé/);
  const no = decideAction(entries, "a", "t", { ok: false, apply: () => assert.fail("rien ne doit être écrit"), cancelledText: "Bien." });
  assert.equal(no[0].actions[0].status, "cancelled");
  assert.equal(no[0].toolResults.t, CANCELLED_RESULT);
  assert.equal(decideAction(ok, "a", "t", { ok: true, apply: () => assert.fail("déjà fait") }), null);
});
