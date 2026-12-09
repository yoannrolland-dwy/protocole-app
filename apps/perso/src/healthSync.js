import { Capacitor, registerPlugin } from "@capacitor/core";
import { localDateKey } from "./ui.jsx";
import { stepsByLocalDay } from "@rawcare/core/steps";

// Synchro Health Connect (Android) — pas, sommeil et poids sur 14 jours.
// N'a d'effet que dans l'app native (Capacitor) ; no-op sur la PWA/navigateur.
//
// BASCULE M6 (02/08/2026) : nutrition et hydratation NE SONT PLUS lues ici. `foodLog`
// (module Nutrition) est désormais l'unique écrivain de `macroLog`, eau comprise (saisie
// manuelle via les boutons +250/+500 ml, décision explicite de Yoann à la bascule — plus
// besoin que Health Connect fasse transiter la valeur écrite par MyFitnessPal). Les
// permissions READ_NUTRITION/READ_HYDRATION restent déclarées côté Android tant que M7
// (retrait des permissions) n'est pas fait — coupure de LECTURE seulement ici.
const SYNC_DAYS = 14;
// Sommeil sur 60 jours (07/12/2026) : les scores façon Samsung comparent la nuit à la semaine
// précédente et ont besoin des heures de coucher (`bed`) ; le bilan « sommeil et énergie » regarde
// 60 jours. Une fenêtre large répare aussi les nuits tronquées par l'ancien défaut de bord de
// fenêtre (voir plus bas). Quelques enregistrements par nuit : coût négligeable.
const SLEEP_DAYS = 60;
// Détail d'une nuit (07/12/2026) : minutes par phase, heures de coucher et de lever. Présent
// seulement quand Health Connect a le détail par phase (et les heures quand elles sont connues).
const SLEEP_DETAIL = ["deep", "rem", "light", "awake", "bed", "wake"];
const sleepDetail = (d) => Object.fromEntries(SLEEP_DETAIL.filter((k) => d[k] != null).map((k) => [k, d[k]]));
// `d` est un objet Date : lire ses champs LOCAUX (pas `.toISOString()`, qui bascule en UTC
// et redécale la date — voir le commentaire plus bas sur les bornes de requête).
const toKey = (d) => localDateKey(d);
const round2 = (x) => Math.round(x * 100) / 100;

// Lecteur natif maison — ne sert plus qu'au sommeil et au poids depuis la bascule M6
// (voir HealthNutritionPlugin.kt : readNutrition() existe toujours côté Kotlin mais
// n'est plus appelé ici).
const HealthNutrition = registerPlugin("HealthNutrition");

// Types demandés au plugin @capgo : il gère l'écran de consentement Health Connect.
// weight → READ_WEIGHT, ajouté le 28/07/2026 : une pesée saisie à la main dans Samsung
// Health (pas MyFitnessPal, qui ne déclare pas WRITE_WEIGHT) apparaît bien dans Health
// Connect — voir HealthNutritionPlugin.readWeight().
// heartRate → ajouté le 05/09/2026 pour le score d'énergie (module 1, voir
// packages/core/src/energy.js). D'abord tenté via "restingHeartRate" (le type dédié de
// Health Connect) : resté vide malgré une FC repos bien visible dans Samsung Health —
// confirmé que Samsung Health n'écrit aucun `RestingHeartRateRecord` sur ce téléphone,
// seulement la FC continue. `HealthNutrition.readRestingHeartRate()` la reconstruit donc
// lui-même (moyenne des mesures de FC pendant les phases de sommeil réel).
const READ_TYPES = ["steps", "sleep", "weight", "heartRate"];

export async function syncHealthConnect() {
  if (!Capacitor.isNativePlatform()) return { status: "web" };

  let Health;
  try {
    ({ Health } = await import("@capgo/capacitor-health"));
  } catch {
    return { status: "error", message: "plugin indisponible" };
  }

  const avail = await Health.isAvailable();
  if (!avail.available) return { status: "unavailable", reason: avail.reason };

  let auth;
  try {
    auth = await Health.checkAuthorization({ read: READ_TYPES });
    const missing = READ_TYPES.filter((t) => !auth.readAuthorized?.includes(t));
    if (missing.length) auth = await Health.requestAuthorization({ read: READ_TYPES });
  } catch (e) {
    return { status: "error", message: String(e) };
  }

  const canSteps = auth.readAuthorized?.includes("steps");
  const canSleep = auth.readAuthorized?.includes("sleep");
  const canWeight = auth.readAuthorized?.includes("weight");
  const canRhr = auth.readAuthorized?.includes("heartRate");
  if (!canSteps && !canSleep && !canWeight && !canRhr) return { status: "denied" };

  // Bornes alignées sur MINUIT LOCAL (corrigé le 03/08/2026 — c'était minuit UTC, soit 2h
  // du matin heure locale en France l'été : le plugin @capgo/capacitor-health traite le
  // bucket "day" comme une tranche fixe de 24h à partir de l'instant fourni (vérifié dans
  // son code source, HealthManager.kt), donc les pas faits entre minuit et l'heure du
  // décalage se retrouvaient comptés sur la VEILLE. `new Date(y, m, d)` construit un
  // instant en heure locale ; `setDate` (pas de l'arithmétique en millisecondes) gère
  // correctement les passages heure d'été/hiver.
  const now = new Date();
  const localMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(localMidnight); end.setDate(end.getDate() + 1);
  const start = new Date(localMidnight); start.setDate(start.getDate() - (SYNC_DAYS - 1));
  // Sommeil (07/12/2026) : lu sur SLEEP_DAYS jours, avec UN JOUR DE MARGE avant
  // le premier jour gardé. Sans cette marge, la nuit du jour le plus ancien de la fenêtre perdait
  // son segment commencé la veille au soir, et ce morceau écrasait la vraie nuit dans `sleepLog`
  // (constaté sur plusieurs nuits : moins d'une heure gardée au lieu d'une nuit complète). La marge est lue
  // puis écartée, comme pour les pas.
  const sleepFirst = new Date(localMidnight); sleepFirst.setDate(sleepFirst.getDate() - (SLEEP_DAYS - 1));
  const sleepStart = new Date(sleepFirst); sleepStart.setDate(sleepStart.getDate() - 1);
  const sleepMinKey = toKey(sleepFirst);
  const stepsByDate = {};
  const sleepByDate = {};
  const weightByDate = {};
  const weightTimeByDate = {}; // "HH:MM" local de la pesée (08/10/2026), seulement si connue
  const rhrByDate = {};
  const napsByDate = {};

  try {
    if (canSteps) {
      // Lecture BRUTE des enregistrements (25/10/2026) au lieu de `queryAggregated` : Samsung Health
      // écrit un total par jour dont les bornes ne suivent pas toujours minuit local, et l'agrégation
      // par tranches fixes de 24 h le coupait en deux le jour du passage à l'heure d'hiver (pas du
      // jour écrasés par une tranche d'une heure). Voir packages/core/src/steps.js.
      try {
        const startS = new Date(start); startS.setDate(startS.getDate() - 1); // un jour de marge
        const { samples } = await Health.readSamples({
          dataType: "steps",
          startDate: startS.toISOString(),
          endDate: end.toISOString(),
          limit: 1000,
        });
        const minKey = toKey(start);
        Object.entries(stepsByLocalDay(samples, { keyOf: toKey })).forEach(([key, count]) => {
          if (key >= minKey) stepsByDate[key] = count;
        });
      } catch {
        // Repli : ancienne agrégation (juste sauf autour d'un changement d'heure).
        const { samples } = await Health.queryAggregated({
          dataType: "steps",
          startDate: start.toISOString(),
          endDate: end.toISOString(),
          bucket: "day",
          aggregation: "sum",
        });
        samples.forEach((s) => {
          const key = toKey(new Date(s.startDate));
          stepsByDate[key] = Math.round(s.value ?? 0);
        });
      }
    }

    if (canSleep) {
      // Lecteur natif plutôt que Health.readSamples("sleep") : il regroupe les segments par nuit,
      // écarte les siestes et calcule durée réelle et détail par phase (les étoiles de qualité en
      // sont tirées par mergeSleep, healthMerge.js, depuis le 09/12/2026).
      // Voir HealthNutritionPlugin.readSleep().
      const { days, naps } = await HealthNutrition.readSleep({
        startDate: sleepStart.toISOString(), endDate: end.toISOString(),
      });
      Object.entries(days || {}).forEach(([date, d]) => {
        if (date < sleepMinKey) return;
        sleepByDate[date] = { hours: round2(d.hours), ...(d.quality != null ? { quality: d.quality } : {}), ...sleepDetail(d) };
      });
      // Siestes détectées par la montre (23/09/2026, gestion des siestes) : déjà exclues du
      // calcul de nuit côté natif (voir HealthNutritionPlugin.readSleep/isNap), remontées ici
      // à part sous leur propre date calendaire.
      Object.entries(naps || {}).forEach(([date, minutes]) => { if (date >= sleepMinKey) napsByDate[date] = minutes; });
    }

    if (canWeight) {
      // Poids lu sur 90 jours (08/10/2026) au lieu de SYNC_DAYS, pour l'heure de pesée
      // affichée dans l'historique : une entrée par jour, coût négligeable. Côté App.jsx, seules les dates
      // de la fenêtre de synchro normale écrasent le kg ; au-delà, seule l'heure est ajoutée
      // aux pesées déjà présentes (jamais un kg réécrit hors fenêtre).
      const startW = new Date(localMidnight); startW.setDate(startW.getDate() - 89);
      const { days, times } = await HealthNutrition.readWeight({
        startDate: startW.toISOString(), endDate: end.toISOString(),
      });
      const minKey = toKey(start);
      Object.entries(days || {}).forEach(([date, kg]) => { if (date >= minKey) weightByDate[date] = kg; });
      Object.entries(times || {}).forEach(([date, t]) => { weightTimeByDate[date] = t; });
    }

    if (canRhr) {
      // FC de nuit : SYNC_DAYS jours seulement (le score d'énergie compare à la semaine d'avant,
      // et `rhrLog` garde ce qui a déjà été lu), car la FC continue est bien plus lourde à lire
      // que le sommeil. Même jour de marge que le sommeil : la nuit du jour le plus ancien commence
      // la veille au soir.
      const rhrStart = new Date(start); rhrStart.setDate(rhrStart.getDate() - 1);
      const rhrMinKey = toKey(start);
      const { days } = await HealthNutrition.readRestingHeartRate({
        startDate: rhrStart.toISOString(), endDate: end.toISOString(),
      });
      Object.entries(days || {}).forEach(([date, bpm]) => { if (date >= rhrMinKey) rhrByDate[date] = bpm; });
    }
  } catch (e) {
    return { status: "error", message: String(e) };
  }

  return { status: "ok", stepsByDate, sleepByDate, weightByDate, weightTimeByDate, rhrByDate, napsByDate };
}

// Widget (28/10/2026) : le widget relit lui-même les pas toutes les 30 min (WidgetStepsRefresher.kt),
// ce qui exige l'accès Health Connect « en arrière-plan ». `supported` faux = ce Health Connect ne
// le propose pas ; le widget reste alors mis à jour seulement par l'app.
export async function widgetBackgroundStatus() {
  if (!Capacitor.isNativePlatform()) return { supported: false, granted: false };
  try { return await HealthNutrition.backgroundReadStatus(); }
  catch { return { supported: false, granted: false }; }
}

export async function requestWidgetBackground() {
  if (!Capacitor.isNativePlatform()) return { granted: false };
  try { return await HealthNutrition.requestBackgroundRead(); }
  catch { return { granted: false }; }
}
