// Brief du matin de Jeffrey (chantier J, J4.1, 29/10/2026) et réponses depuis la notification
// (J4.3). Le brief part dans l'app quand Monsieur note son genou (App.jsx, depuis le 01/11/2026) ;
// la page sans écran (src/briefPage.js) ne sert plus qu'aux réponses. Règles du matin :
// packages/core/src/coach/brief.js. Spec : ROADMAP.md, « Chantier J », décision 12 et J4.
import { getSync, store } from "../store.js";
import { DEFAULT_TARGETS } from "@rawcare/core/targets";
import { SEED_COACH_PROFILE } from "@rawcare/core/coach/prompt";
import { JEFFREY_PERSONA, jeffreyAsk, withMemory, pendingMemoryDate, decideAction } from "@rawcare/core/coach/jeffrey";
import { today, shiftDateKey, daysBetween } from "@rawcare/core/dateUtils";
import { claimPatch, briefDoneByJeffrey } from "@rawcare/core/coach/brief";
import { makeCoach } from "./coachInputs.js";
import { jeffreyTurn, newId, hhmm } from "./jeffreyTurn.js";
import { saveTurn, saveDayMerged } from "./conversationStore.js";
import { say } from "./jeffrey.js";
import { fetchWeather } from "./weather.js";
import { applyActionStored } from "./jeffreyNotify.js";
import { afterKneeWrite } from "./santeSignal.js";
import { lastOffPhoneBackup } from "./serverBackup.js";

// Marqueur du jour { doneDate, by, claimDate, claimAt, signal, backupDate } (G2 : voir
// core/coach/brief.js ; les anciens appDate, remindedDate, tries ne servent plus). Hors DATA_KEYS, comme
// jeffreyMemoryDate : restaurer une vieille sauvegarde ne doit pas faire croire qu'un brief est fait.
const STATE_KEY = "jeffreyBrief";
export const readBriefState = () => getSync(STATE_KEY, {}) || {};
export const writeBriefState = (patch) => store.set(STATE_KEY, { ...readBriefState(), ...patch });

// Étape G2 (pont JEFFREY, 05/11/2026) : règles dans core/coach/brief.js. Lecture et écriture dans
// la même tâche synchrone : l'app, la page du brief et la page du pont partagent ce stockage.
/** Réserve le brief du jour pour PROTOCOLE → true, ou false (déjà fait, ou tentative en cours). */
export function claimBrief(date) {
  const patch = claimPatch({ nowMs: Date.now(), today: date, state: readBriefState() });
  if (!patch) return false;
  writeBriefState(patch);
  return true;
}
/** Échec du brief de PROTOCOLE : la réservation reste (JEFFREY ne reprend pas la main), mais un
 *  nouvel essai est permis tout de suite. */
export const releaseClaim = () => writeBriefState({ claimAt: 0 });
/** Opération `brief_fait` du pont. */
export function briefDoneFromJeffrey(args) {
  const { result, patch } = briefDoneByJeffrey({ date: args?.date, essai: args?.essai === true }, { today: today(), state: readBriefState() });
  if (patch) writeBriefState(patch);
  return result;
}

/** Données telles que l'app les charge (mêmes défauts, mêmes fusions), sans rien écrire. */
export function loadData() {
  const storedTargets = getSync("targets", {}) || {};
  const profile = getSync("coachProfile", null);
  const persona = getSync("jeffreyPersona", null);
  return {
    weight: getSync("weightLog", []), sleep: getSync("sleepLog", []), training: getSync("trainingLog", []),
    knee: getSync("kneeLog", []), rhr: getSync("rhrLog", []), naps: getSync("napLog", []),
    macros: getSync("macroLog", []), steps: getSync("stepsLog", []), notes: getSync("noteLog", []),
    targets: { ...DEFAULT_TARGETS, ...storedTargets, cut: { ...DEFAULT_TARGETS.cut, ...(storedTargets.cut || {}) } },
    phase: getSync("phase", "seche"),
    basketSchedule: getSync("basketSchedule", { weekly: [], matchDates: [] }),
    targetHistory: getSync("targetHistory", []), palierWeekly: getSync("palierWeekly", null),
    coachProfile: profile == null ? SEED_COACH_PROFILE : profile,
    coachJournal: getSync("coachJournal", ""),
    jeffreyPersona: persona == null ? JEFFREY_PERSONA : persona,
  };
}

/** Fournisseur IA des Réglages (même construction qu'App.jsx). */
export function aiFromSettings() {
  return getSync("aiProvider", "anthropic") === "litellm"
    ? { provider: "litellm", baseUrl: getSync("litellmUrl", ""), apiKey: getSync("litellmKey", ""), model: getSync("litellmModel", "") }
    : { provider: "anthropic", apiKey: getSync("apiKey", ""), model: getSync("model", "claude-sonnet-5-5") };
}

/** Journal alimentaire lu au moment de la réponse (actions J2b). */
export const foodContext = () => ({
  foodLog: getSync("foodLog", []), overrides: getSync("foodOverrides", {}),
  mealPins: getSync("foodMealPins", {}), mealMuted: getSync("foodMealMuted", {}), today: today(),
});

const ITEM = { nuit: "votre nuit", "pesée": "votre pesée" };
const list = (xs) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} et ${xs[xs.length - 1]}`);

/** Carte du Bord avant le genou : « J'ai votre nuit ; il me manque votre pesée. » (le genou, qui
 *  déclenche le brief, est dit par la phrase elle-même). */
export function missingSentence(missing) {
  const keys = ["nuit", "pesée"];
  const have = keys.filter((k) => !missing.includes(k)).map((k) => ITEM[k]);
  const need = keys.filter((k) => missing.includes(k)).map((k) => ITEM[k]);
  if (!need.length) return `J'ai ${list(have)}.`;
  return have.length ? `J'ai ${list(have)} ; il me manque ${list(need)}.` : `Il me manque ${list(need)}.`;
}
export const missingText = (missing) => say("briefWaiting", { x: missingSentence(missing) });

/** Rappels utiles calculés par l'app (la sauvegarde hors du téléphone en retard). */
export function briefReminders() {
  const last = lastOffPhoneBackup(getSync("lastCloudBackup", null));
  if (!last) return ["sauvegarde hors du téléphone : jamais faite"];
  const days = daysBetween(last, today());
  return days >= 14 ? [`sauvegarde hors du téléphone : dernière il y a ${days} jours`] : [];
}

const dateLabel = () => new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

// Écriture de la conversation : lib/conversationStore.js (11/11/2026, testée). `saveDay` reste
// exporté ici pour le pont.
export { saveDay } from "./conversationStore.js";

/**
 * Écrit le brief dans la conversation du jour et le marque fait. → texte de la réponse.
 * `data` : loadData() (ou l'état de l'app), Health Connect déjà fusionné.
 */
export async function runBrief({ data, ai, transport, missing, onText }) {
  const date = today();
  const log = getSync("jeffreyLog", {});
  const entries = log[date] || [];
  // Météo (J4.2) : dernière position connue, résumé par créneau ; absente = brief sans météo.
  const weather = await fetchWeather();
  let ask = jeffreyAsk("brief", { dateLabel: dateLabel(), missing, reminders: briefReminders(), weather });
  // Mémoire de la veille (J1.3) : versée au premier message du jour, comme dans la conversation.
  const memDate = pendingMemoryDate(log, date, getSync("jeffreyMemoryDate", null));
  if (memDate && !entries.some((e) => e.memoryFor === memDate)) ask = withMemory(ask, memDate, log[memDate]);
  const history = [...entries, { ...ask, id: newId(), at: hhmm() }];
  const note = (data.notes || []).find((n) => n.date === date)?.text || "";
  const save = ({ history: h, journal, memDate: md }) => {
    if (journal) { store.set("coachJournal", journal); if (md) store.set("jeffreyMemoryDate", md); }
    saveTurn(date, entries, h);
  };
  try {
    const r = await jeffreyTurn({ history, mode: "brief", coach: makeCoach(data), ai, note, transport, foodContext, onText });
    save(r);
    writeBriefState({ doneDate: date });
    return [...r.history].reverse().find((e) => e.role === "assistant" && e.text)?.text || "";
  } catch (e) {
    if (e.partial) save(e.partial);
    throw e;
  }
}

/**
 * Réponse de Monsieur depuis la notification (J4.3), app fermée ou non :
 * - { kind: "text", text } : réponse écrite → Jeffrey répond (comme dans la conversation) ;
 * - { kind: "quick", text, quickFor } : réponse rapide touchée → idem, et Jeffrey sait laquelle ;
 * - { kind: "confirm", entryId, actionId, ok, baseline } : action confirmée ou annulée, sans IA.
 * → { entries, reply } : conversation du jour à jour et texte de la réponse de Jeffrey ("" sans IA).
 */
export async function runReply({ payload, data, ai, transport }) {
  const date = today();
  const log = getSync("jeffreyLog", {});
  const entries = log[date] || [];
  if (payload.kind === "confirm") {
    const next = decideAction(entries, payload.entryId, payload.actionId, {
      ok: payload.ok !== false, baseline: payload.baseline,
      // 11/12/2026 : genou au rouge → signal de santé vers JEFFREY (lib/santeSignal.js).
      apply: (act) => applyActionStored(act, { onKnee: afterKneeWrite }),
      doneText: say("actionDone"), cancelledText: say("actionCancelled"),
    });
    if (next) saveDayMerged(date, next); // rien d'écrit ailleurs entre-temps n'est effacé
    return { entries: next || entries, reply: "" };
  }
  const text = (payload.text || "").trim();
  if (!text) return { entries, reply: "" };
  let history = entries;
  const lastA = [...history].reverse().find((e) => e.role === "assistant");
  // Réponse rapide touchée : dite à Jeffrey dans le résultat de son outil, et gardée à l'écriture.
  let patch = null;
  if (payload.quickFor && lastA?.quick?.id === payload.quickFor) {
    patch = (e) => (e.id === lastA.id ? { ...e, toolResults: { ...e.toolResults, [lastA.quick.id]: `Monsieur a touché « ${text} ».` } } : e);
    history = history.map(patch);
  }
  let ask = jeffreyAsk("chat", { text });
  const memDate = pendingMemoryDate(log, date, getSync("jeffreyMemoryDate", null));
  if (memDate && !history.some((e) => e.memoryFor === memDate)) ask = withMemory(ask, memDate, log[memDate]);
  history = [...history, { ...ask, id: newId(), at: hhmm() }];
  const note = (data.notes || []).find((n) => n.date === date)?.text || "";
  const save = ({ history: h, journal, memDate: md }) => {
    if (journal) { store.set("coachJournal", journal); if (md) store.set("jeffreyMemoryDate", md); }
    saveTurn(date, entries, h, patch);
  };
  try {
    const r = await jeffreyTurn({ history, mode: "chat", coach: makeCoach(data), ai, note, transport, foodContext });
    save(r);
    return { entries: r.history, reply: [...r.history].reverse().find((e) => e.role === "assistant" && e.text)?.text || "" };
  } catch (e) {
    if (e.partial) save(e.partial);
    throw e;
  }
}
