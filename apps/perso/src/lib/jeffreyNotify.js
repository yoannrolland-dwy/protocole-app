// Écriture d'une action confirmée sans passer par les écrans (chantier J, J4.3, 30/10/2026), utilisée
// aujourd'hui par le pont JEFFREY (`agir`, lib/bridge.js), et séance demandée par JEFFREY. La
// notification de conversation de Jeffrey (`notificationSpec`) a été retirée le 20/12/2026.
import { applyWater, applyKnee, appendNote, foodEntriesFor } from "@rawcare/core/coach/jeffrey";
import { deriveMacroLog, resolveLog, syncMacroLog } from "@rawcare/core/nutrition/foodStore";
import { editedFoodLog, editedTraining, withoutDay, waterTotal } from "@rawcare/core/coach/bridgeEdits";
import { withPains, withoutPain } from "@rawcare/core/douleurs";
import { today, upsert, byDate } from "@rawcare/core/dateUtils";
import { getSync, store } from "../store.js";
import { TEMPLATES } from "@rawcare/core/session/templates";
import { newSessionDraft } from "@rawcare/core/session/voiceSession";
import { writeDraft } from "./sessionDraft.js";

/** G4-A : séance que JEFFREY a demandé de démarrer, prise en charge par l'app à son prochain
 *  passage au premier plan (hors DATA_KEYS, valable `JEFFREY_START_MS`). */
export const JEFFREY_START_KEY = "jeffreyStart";
export const JEFFREY_START_MS = 10 * 60_000;

/**
 * Écrit une action confirmée depuis la notification (app fermée) ou demandée par l'appli JEFFREY
 * (pont, G3) : mêmes écritures que les écrans et que `onAction` d'App.jsx, directement dans le
 * stockage. `act.date` : jour visé (aujourd'hui par défaut ; demain pour un repas, G3). Kinds :
 * eau, genou, note, repas, habituel, et pour le pont poids (saisie manuelle de l'onglet Poids)
 * et aliment (aliment nommé). → changement d'eau { before, after } ou null.
 */
export function applyActionStored(act, { onKnee = null, onPain = null } = {}) {
  const date = act.date || today();
  const macros = getSync("macroLog", []);
  if (act.kind === "eau") {
    const before = macros.find((m) => m.date === date)?.water ?? 0;
    const next = applyWater(macros, date, act.ml);
    store.set("macroLog", next);
    return { before, after: next.find((m) => m.date === date).water };
  }
  // 11/12/2026 : `onKnee(avant, après)` après l'écriture du genou : signal de santé vers JEFFREY
  // (lib/santeSignal.js, passé par le pont et la page du brief ; ce fichier reste chargeable sous Node).
  const knee = (pain, baseline) => {
    const before = getSync("kneeLog", []);
    const next = applyKnee(before, date, pain, baseline);
    store.set("kneeLog", next).then((ok) => { if (ok && onKnee) onKnee(before, next); });
  };
  if (act.kind === "genou") knee(act.pain, act.baseline);
  // 24/12/2026 : dos, Achille, coude (bridgePains.js). Le genou s'écrit en dernier, comme à l'écran ;
  // `onPain(avant, après)` prévient JEFFREY, une fois les deux journaux écrits. Une zone jamais dite n'est
  // pas écrite, et le genou seul ne crée pas de bilan.
  const pains = (next) => {
    const before = getSync("painLog", []);
    const after = next(before);
    if (after !== before) store.set("painLog", after).then((ok) => { if (ok && onPain) onPain(before, after); });
  };
  if (act.kind === "douleurs") {
    pains((log) => withPains(log, date, act.notes));
    if (act.genou) knee(act.genou.pain, act.genou.baseline);
  }
  if (act.kind === "douleur_modif") pains((log) => withPains(log, date, { [act.zone]: act.note }));
  if (act.kind === "douleur_efface") pains((log) => withoutPain(log, date, act.zone));
  if (act.kind === "poids") store.set("weightLog", upsert(getSync("weightLog", []), { date, kg: act.kg, source: "manual" }));
  // G4-A : séance faite sans carnet (même ligne que la séance « sport » de l'onglet Séance) ;
  // séance à démarrer : l'app ouverte la prend en charge (consumeJeffreyStart, App.jsx).
  if (act.kind === "seance") store.set("trainingLog", [...getSync("trainingLog", []), act.row].sort(byDate));
  // G4-C3 : une séance de carnet démarrée à la voix existe tout de suite (brouillon), même app
  // fermée ; l'app l'ouvre ensuite telle quelle (`resume`).
  if (act.kind === "demarrer") {
    const carnet = TEMPLATES[act.type]?.kind === "muscu";
    if (carnet) {
      writeDraft(newSessionDraft({
        type: act.type, training: getSync("trainingLog", []), hsrWeek: getSync("hsrWeek", 1),
        painLog: getSync("painLog", []), // même adaptation aux douleurs du matin que le carnet (23/12/2026)
        knee: getSync("kneeLog", []), basketSchedule: getSync("basketSchedule", null), // soins de fin de séance (24/12/2026)
        date, start: new Date().toTimeString().slice(0, 5),
      }));
    }
    store.set(JEFFREY_START_KEY, { type: act.type, at: Date.now(), ...(carnet ? { resume: true } : {}) });
  }
  if (act.kind === "note") {
    const notes = getSync("noteLog", []);
    const text = appendNote(notes.find((n) => n.date === date)?.text || "", act.text);
    store.set("noteLog", [...notes.filter((n) => n.date !== date), { date, text }].sort(byDate));
  }
  // Modifier à la voix, lots 2 et 3 (25/11/2026) : mêmes écritures que les écrans (Nutrition, Poids,
  // Genou, eau, note du jour) ; les totaux du jour sont refaits par syncMacroLog, qui garde l'eau et
  // vide un jour devenu sans aliment.
  if (act.kind === "aliment_modif" || act.kind === "aliment_retrait") {
    const next = editedFoodLog(getSync("foodLog", []), act);
    store.set("foodLog", next);
    const { macros: synced } = syncMacroLog(macros, resolveLog(next, getSync("foodOverrides", {})), [date]);
    store.set("macroLog", synced);
    return null;
  }
  // Lot 4 : séance passée corrigée ou supprimée (mêmes écritures que le Journal de l'onglet Séance).
  if (act.kind === "seance_modif" || act.kind === "seance_retrait") store.set("trainingLog", editedTraining(getSync("trainingLog", []), act));
  if (act.kind === "poids_efface") store.set("weightLog", withoutDay(getSync("weightLog", []), date));
  if (act.kind === "genou_efface") store.set("kneeLog", withoutDay(getSync("kneeLog", []), date));
  if (act.kind === "eau_total") store.set("macroLog", waterTotal(macros, date, act.ml));
  if (act.kind === "note_remplace") {
    const notes = getSync("noteLog", []).filter((n) => n.date !== date);
    store.set("noteLog", (act.text ? [...notes, { date, text: act.text }] : notes).sort(byDate));
  }
  if (act.kind === "repas" || act.kind === "habituel" || act.kind === "aliment") {
    const raw = getSync("foodLog", []);
    const added = foodEntriesFor(act, raw, date);
    if (!added.length) return null;
    const next = [...raw, ...added];
    store.set("foodLog", next);
    const derived = deriveMacroLog(resolveLog(next, getSync("foodOverrides", {}))).find((d) => d.date === date);
    if (derived) store.set("macroLog", upsert(macros, derived));
  }
  return null;
}
