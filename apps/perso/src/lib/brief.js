// Brief du matin (chantier J, J4.1) : état du jour et données lues sans écran. Depuis le 20/12/2026
// (v3.217.0, décision de Yoann), PROTOCOLE n'écrit plus de brief ni de réponse depuis une
// notification : l'appli JEFFREY fait le brief, PROTOCOLE la prévient (App.jsx) et lui sert ses
// données par le pont (lib/bridge.js). Règles du matin : packages/core/src/coach/brief.js.
import { getSync, store } from "../store.js";
import { DEFAULT_TARGETS } from "@rawcare/core/targets";
import { SEED_COACH_PROFILE } from "@rawcare/core/coach/prompt";
import { JEFFREY_PERSONA } from "@rawcare/core/coach/jeffrey";
import { today, daysBetween } from "@rawcare/core/dateUtils";
import { briefDoneByJeffrey } from "@rawcare/core/coach/brief";
import { lastOffPhoneBackup } from "./serverBackup.js";

// Marqueur du jour { doneDate, by, signal, backupDate } (voir core/coach/brief.js ; les anciens
// claimDate, claimAt, appDate, remindedDate, tries ne servent plus). Hors DATA_KEYS, comme
// jeffreyMemoryDate : restaurer une vieille sauvegarde ne doit pas faire croire qu'un brief est fait.
const STATE_KEY = "jeffreyBrief";
export const readBriefState = () => getSync(STATE_KEY, {}) || {};
export const writeBriefState = (patch) => store.set(STATE_KEY, { ...readBriefState(), ...patch });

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
    painLog: getSync("painLog", []), hsrWeek: getSync("hsrWeek", 1),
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

/** Rappels utiles calculés par l'app (la sauvegarde hors du téléphone en retard). */
export function briefReminders() {
  const last = lastOffPhoneBackup(getSync("lastCloudBackup", null));
  if (!last) return ["sauvegarde hors du téléphone : jamais faite"];
  const days = daysBetween(last, today());
  return days >= 14 ? [`sauvegarde hors du téléphone : dernière il y a ${days} jours`] : [];
}
