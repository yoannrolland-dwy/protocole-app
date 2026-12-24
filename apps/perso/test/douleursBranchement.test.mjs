// Bilan du matin (23/12/2026) : clé exportée, et branchements de l'app.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DATA_KEYS, validateImport } from "../src/store.js";

const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("painLog : exportée, restaurée, forme vérifiée ; elbowLog intact", () => {
  assert.ok(DATA_KEYS.includes("painLog") && DATA_KEYS.includes("elbowLog"));
  assert.deepEqual(validateImport({ data: { painLog: [{ date: "2026-10-04", zones: { dos: 2 } }] } }).problems, []);
  // Note sur 10 (24/12/2026) : la sauvegarde rend la ligne telle quelle, ancienne ou nouvelle.
  const painLog = [{ date: "2026-10-03", zones: { dos: 2 } }, { date: "2026-10-04", zones: { dos: 2 }, notes: { dos: 5 } }];
  const lu = validateImport(JSON.parse(JSON.stringify({ data: { painLog } })));
  assert.deepEqual(lu.problems, []);
  assert.deepEqual(lu.data.painLog, painLog);
  assert.equal(validateImport({ data: { painLog: null } }).problems.length, 1);
});

test("le bilan est écrit avant le genou, et le brief l'attend à l'écran seulement", () => {
  const ui = src("../src/screens/dashboard/MorningCheck.jsx");
  // 24/12/2026 : bilan repris, une note déjà touchée n'est jamais remplacée par 0 avec « Le reste ne fait pas mal ».
  assert.match(ui, /\{!touched && <Button variant="light" block onClick=\{nothing\}>/);
  assert.match(ui, /const touched = already\.length > 0 && \(.*pain != null.*!said\(z\.key\) && notes\[z\.key\] != null/);
  assert.ok(ui.indexOf("savePain(replaceDay(") < ui.indexOf("saveKnee(upsert(") && ui.includes("savePain(replaceDay("));
  assert.match(src("../src/App.jsx"), /checkDone: checkInDone\(painLog, date\)/);
  assert.match(src("../src/lib/santeSignal.js"), /\(!!page \|\| checkInDone\(getSync\("painLog", \[\]\), t\)\)/);
});

test("les deux départs de séance reçoivent les douleurs", () => {
  assert.match(src("../src/lib/jeffreyNotify.js"), /knee: getSync\("kneeLog", \[\]\), basketSchedule: getSync\("basketSchedule"/);
  assert.match(src("../src/screens/train/TrainTab.jsx"), /<MuscuLogger[^>]*[\s\S]*?painLog=\{painLog\} knee=\{knee\} basketSchedule=\{basketSchedule\} \/>/);
  assert.match(src("../src/lib/jeffreyNotify.js"), /painLog: getSync\("painLog", \[\]\)/);
  assert.match(src("../src/screens/train/carnet/useCarnet.js"), /buildSession\(\{ type, training, hsrWeek, initial, painLog, knee, basketSchedule, date \}\)/);
});
