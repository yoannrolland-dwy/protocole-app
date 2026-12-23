// Images fixes des démonstrations (piste B, 23/12/2026) : chaque exercice démontré a la sienne, sans
// doublon de nom, et le corps du bilan a ses quatre zones. Manquante : relancer scripts/demo-images.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { ADAPT_ZONES } from "@rawcare/core/douleurs";
import { DEMOS } from "../src/demo/demos.js";
import { stillName, stillOf } from "../src/demo/stills.js";

const dir = new URL("../public/demo/", import.meta.url);

test("chaque démonstration a son image, et aucune image ne traîne", () => {
  const files = Object.keys(DEMOS).map((n) => `${stillName(n)}.webp`);
  assert.equal(new Set(files).size, files.length, "deux exercices partagent une image");
  for (const f of files) assert.ok(existsSync(new URL(f, dir)), `image absente : ${f}`);
  assert.deepEqual(readdirSync(dir).filter((f) => f !== "corps.webp").sort(), files.sort());
  assert.equal(stillOf("Exercice inconnu"), null);
});

test("corps du bilan : une place sur l'image pour chaque zone", () => {
  const pts = JSON.parse(readFileSync(new URL("../src/demo/corpsPoints.json", import.meta.url), "utf8"));
  for (const k of ["genou", ...ADAPT_ZONES.map((z) => z.key)]) assert.ok(pts[k]?.every((v) => v > 0 && v < 1), k);
  assert.ok(existsSync(new URL("corps.webp", dir)));
});
