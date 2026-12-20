// Étape G2 du pont JEFFREY (05/11/2026), revue le 20/12/2026 : PROTOCOLE prévient JEFFREY, qui fait
// seul le brief. Plus de brief de secours ; la copie du matin part une fois, après JEFFREY ou après
// la minute d'attente.
import { test } from "node:test";
import assert from "node:assert/strict";
import { briefHandoff, briefDoneByJeffrey, morningBackupDue, briefAfterKnee, SIGNAL_WAIT_MS } from "../src/coach/brief.js";

const T = "2026-11-06";
const NOW = 1_000_000_000;

test("premier passage : prévenir JEFFREY ; un signal d'hier ne compte pas", () => {
  assert.deepEqual(briefHandoff({ nowMs: NOW, today: T, state: {} }), { step: "signal" });
  assert.deepEqual(briefHandoff({ nowMs: NOW, today: T, state: { signal: { date: "2026-11-05", at: NOW, sent: true } } }), { step: "signal" });
});

test("JEFFREY prévenu : attente d'une minute, puis « missed » (rien n'est écrit)", () => {
  const state = { signal: { date: T, at: NOW, sent: true } };
  assert.deepEqual(briefHandoff({ nowMs: NOW + 10_000, today: T, state }), { step: "wait", leftMs: SIGNAL_WAIT_MS - 10_000 });
  assert.deepEqual(briefHandoff({ nowMs: NOW + SIGNAL_WAIT_MS, today: T, state }), { step: "missed" });
});

test("JEFFREY injoignable (absent, permission refusée) : « missed » tout de suite ; brief fait : done", () => {
  assert.deepEqual(briefHandoff({ nowMs: NOW, today: T, state: { signal: { date: T, at: NOW, sent: false } } }), { step: "missed" });
  assert.deepEqual(briefHandoff({ nowMs: NOW, today: T, state: { signal: { date: T, at: NOW, sent: true }, doneDate: T, by: "jeffrey" } }), { step: "done" });
});

test("une ancienne réservation de PROTOCOLE (claimDate) ne bloque plus rien", () => {
  assert.deepEqual(briefHandoff({ nowMs: NOW, today: T, state: { claimDate: T, claimAt: NOW } }), { step: "signal" });
  assert.deepEqual(briefDoneByJeffrey({ date: T }, { today: T, state: { claimDate: T, claimAt: NOW } }).result, { fait: true });
  const knee = [{ date: T }];
  const now = new Date(2026, 10, 6, 8, 0);
  assert.equal(briefAfterKnee({ now, today: T, knee, state: { claimDate: T } }), "a_faire");
});

test("brief_fait : marque le jour une seule fois, même après la minute", () => {
  const ok = briefDoneByJeffrey({ date: T }, { today: T, state: { signal: { date: T, at: NOW, sent: true } } });
  assert.deepEqual(ok, { result: { fait: true }, patch: { doneDate: T, by: "jeffrey" } });
  assert.deepEqual(briefDoneByJeffrey({ date: T }, { today: T, state: { doneDate: T, by: "jeffrey" } }).result, { fait: false, deja: true });
  assert.deepEqual(briefDoneByJeffrey({ date: T }, { today: T, state: { doneDate: T } }).result, { fait: false, deja: true });
  assert.deepEqual(briefDoneByJeffrey({ date: "2026-11-05" }, { today: T, state: {} }), { result: { fait: false }, patch: null });
});

test("brief_fait d'essai : accepté pour le jour, rien de marqué, même brief déjà fait", () => {
  assert.deepEqual(briefDoneByJeffrey({ date: T, essai: true }, { today: T, state: { doneDate: T } }), { result: { fait: true, essai: true }, patch: null });
  assert.deepEqual(briefDoneByJeffrey({ date: "2026-11-05", essai: true }, { today: T, state: {} }).result, { fait: false });
});

test("copie du matin : après le brief de JEFFREY ou la minute passée, une seule fois", () => {
  const sent = { date: T, at: NOW, sent: true };
  assert.equal(morningBackupDue({ nowMs: NOW, today: T, state: { doneDate: T, by: "jeffrey" } }), true);
  assert.equal(morningBackupDue({ nowMs: NOW, today: T, state: { doneDate: T, by: "jeffrey", backupDate: T } }), false);
  assert.equal(morningBackupDue({ nowMs: NOW + SIGNAL_WAIT_MS, today: T, state: { signal: sent } }), true);
  assert.equal(morningBackupDue({ nowMs: NOW, today: T, state: { signal: { ...sent, sent: false } } }), true);
});

test("copie du matin : jamais avant d'avoir prévenu JEFFREY, ni pendant la minute d'attente", () => {
  assert.equal(morningBackupDue({ nowMs: NOW, today: T, state: {} }), false);
  assert.equal(morningBackupDue({ nowMs: NOW, today: T, state: { signal: { date: "2026-11-05", at: NOW, sent: true } } }), false);
  assert.equal(morningBackupDue({ nowMs: NOW + 1000, today: T, state: { signal: { date: T, at: NOW, sent: true } } }), false);
});
