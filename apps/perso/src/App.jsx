import { useState, useEffect, useRef, useMemo } from "react";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { store, getSync, STORAGE_ERROR_EVENT, STORAGE_SAVED_EVENT } from "./store.js";
import { scheduleBackupReminder, isBackupStale, daysSinceBackup } from "./cloudBackup.js";
import { computeEnergyScore, scoreLabel } from "@rawcare/core/energy";
import { PHASES, DEFAULT_TARGETS, targetsForDate, waterTargetFor, kcalFromMacros, kcalOfEntry, buildKcalByDate, weightTrend7, recompWindows } from "@rawcare/core/targets";
import { recommendTargets, palierWeekOf, loggedRateLastDays } from "@rawcare/core/palier";
import { buildCoachBriefing, SEED_COACH_PROFILE } from "@rawcare/core/coach/prompt";
import { JEFFREY_PERSONA } from "@rawcare/core/coach/jeffrey";
import { afterKneeWrite, afterPainWrite } from "./lib/santeSignal.js";
import { FOOD_LOG_EVENT } from "./nutrition/foodStore.js";
import { writeProfile } from "./lib/coachContext.js";
import { syncHealthConnect } from "./healthSync.js";
import { mergeSteps, mergeSleep, mergeWeight, mergeRhr, mergeNaps } from "@rawcare/core/healthMerge";
import { updateDashboardWidget, consumeWidgetTab } from "./widgetSync.js";
import { updateWatch } from "./watchSync.js";
import { buildWatchSnapshot } from "./lib/watchSnapshot.js";
import { runAutoBackup } from "./autoBackup.js";
import { C, today, shiftDateKey, fmt, round, longDate, byDate, upsert, lastN, fmtHM } from "./ui.jsx";
import { Empty } from "./design/compat.jsx"; // « Chargement… » en gris lisible v2
import NutritionTab from "./nutrition/NutritionTab.jsx";
import { isSilentSync, finishSilentSync } from "./silentSync.js";
import { STEPS_TARGET, scoreColor } from "./lib/helpers.js";
import { progressColor } from "./lib/progress.js";
import { COLORS } from "./design/tokens.js";
import { isMatchWeek, isPostMatchDay, planForDate } from "./lib/plan.js";
import { makeCoach } from "./lib/coachInputs.js";
import { checkInDone } from "@rawcare/core/douleurs";
import { briefMissing, briefInApp, briefHandoff, morningBackupDue } from "@rawcare/core/coach/brief";
import { readBriefState, writeBriefState } from "./lib/brief.js";
import { cleanupOldJeffrey, briefEnabled, signalJeffrey } from "./lib/briefNative.js";
import { sendBackup, backupReady, lastOffPhoneBackup } from "./lib/serverBackup.js";
import { backupRequest, setServerBackupAlarms } from "./lib/backupNative.js";
import { JEFFREY_START_KEY, JEFFREY_START_MS } from "./lib/jeffreyNotify.js";
import { TEMPLATES } from "@rawcare/core/session/templates";
import { DRAFT_EVENT } from "./lib/sessionDraft.js";
import { say } from "./lib/jeffrey.js";
import { SettingsPanel } from "./screens/settings/SettingsPanel.jsx";
import { Dashboard } from "./screens/dashboard/Dashboard.jsx";
import { WeightTab } from "./screens/WeightTab.jsx";
import { SleepTab } from "./screens/SleepTab.jsx";
import { StepsTab } from "./screens/StepsTab.jsx";
import { TrainTab } from "./screens/train/TrainTab.jsx";
import { PainTab } from "./screens/PainTab.jsx";
import { CorpsTab } from "./screens/CorpsTab.jsx";
import { CorpsToday } from "./screens/CorpsToday.jsx";
import { TabBar, TABS } from "./components/TabBar.jsx";
import { resolveScreen } from "./lib/navigation.js";
import { AppHeader } from "./components/AppHeader.jsx";
import { SessionBar } from "./components/SessionBar.jsx";

/* ============================================================
   PROTOCOLE — console perso de suivi (Yoann) · PWA
   Design "Affirmée" : noir profond, accent citron vert, mono.
   Logique inchangée : carnet série par série, mémoire des
   charges, timer, stockage local persistant, coach IA.

   Depuis le 25/10/2026 (chantier U, U0) ce fichier ne contient plus
   que le composant racine (état, synchro, navigation) : chaque écran
   vit dans src/screens/, les utilitaires partagés dans src/lib/.
   ============================================================ */

export default function App({ silent = false } = {}) {
  const [tab, setTab] = useState("dash");
  // U3 étape 1 (25/10/2026) : Poids, Énergie, Pas et Genou vivent dans l'onglet « Corps ».
  // Le dernier sous-onglet ouvert est retenu pendant la session (pas sauvegardé).
  const [corpsSub, setCorpsSub] = useState("saisie");
  // Les écrans (tuiles du tableau de bord…) appellent encore les anciennes clés d'onglet
  // ("weight", "sleep"…), comme le widget : `goTo` les envoie sur le bon écran (lib/navigation.js).
  const [nutritionAsk, setNutritionAsk] = useState(null); // { sub } : page de Nutrition demandée
  const goTo = (key) => {
    const { tab: t, sub } = resolveScreen(key);
    if (t === "corps" && sub) setCorpsSub(sub);
    if (t === "macro") setNutritionAsk({ sub });
    setTab(t);
    setShowSettings(false);
  };
  // Barre d'onglets : l'onglet rouvre la dernière page qu'on y a laissée.
  const pickTab = (key) => { setTab(key); setShowSettings(false); };
  const [showSettings, setShowSettings] = useState(false);
  const [loading, setLoading] = useState(true);
  // Chargement qui échoue (sauvegarde abîmée, audit du 10/11/2026, point 4) : relancé au rendu pour
  // que la limite d'erreur (main.jsx) affiche l'écran de secours au lieu de « Chargement… » sans fin.
  const [loadError, setLoadError] = useState(null);
  // Écriture refusée par le téléphone (point 3) : bandeau tant que Monsieur ne l'a pas lu.
  const [storageFail, setStorageFail] = useState(null);
  useEffect(() => {
    const on = (e) => setStorageFail(e.detail || {});
    window.addEventListener(STORAGE_ERROR_EVENT, on);
    return () => window.removeEventListener(STORAGE_ERROR_EVENT, on);
  }, []);

  const [weight, setWeight] = useState([]);
  const [sleep, setSleep] = useState([]);
  const [training, setTraining] = useState([]);
  const [knee, setKnee] = useState([]);
  const [painLog, setPainLog] = useState([]); // bilan du matin : dos, Achille, coude (23/12/2026)
  // T3 : type de séance à ouvrir directement dans le carnet depuis « Démarrer » (Dashboard).
  // Consommé par TrainTab à son montage, puis remis à null.
  const [startType, setStartType] = useState(null);
  const startSession = (type) => { setStartType(type); setTab("train"); };
  // G4-C3 : séance de carnet déjà préparée par la voix (brouillon) : ouverte telle quelle.
  const [resumeTick, setResumeTick] = useState(0);
  const resumeSession = () => { setResumeTick((t) => t + 1); setTab("train"); };
  // FC repos (Health Connect, natif seulement — 05/09/2026, score d'énergie) : `{date, bpm}`,
  // même famille que weightLog/stepsLog. Vide sur la PWA (jamais synchronisée), le score
  // d'énergie affiche alors "pas assez de données" plutôt qu'un chiffre inventé.
  const [rhr, setRhr] = useState([]);
  // Siestes détectées par la montre (Health Connect, natif seulement — 23/09/2026, gestion
  // des siestes) : `{date, minutes}`. Jamais de saisie manuelle (comme rhrLog), pas de champ
  // "source" à arbitrer. Affichées à titre informatif dans l'onglet Énergie, à côté du vrai
  // sommeil — volontairement PAS intégrées au score d'énergie/de sommeil pour l'instant (la
  // science ne les rattache ni à la nuit d'avant ni à celle d'après, voir la discussion).
  const [naps, setNaps] = useState([]);
  const [macros, setMacros] = useState([]);
  const [steps, setSteps] = useState([]);
  const [notes, setNotes] = useState([]);
  const [targets, setTargets] = useState(DEFAULT_TARGETS);
  const [phase, setPhaseState] = useState("seche");
  const [hsrWeek, setHsrWeekState] = useState(1);
  // Planning Basket fixe (01/09/2026) : `weekly` = jours de semaine récurrents (entraînement
  // hebdo, 0=dimanche...6=samedi comme Date#getDay()), `matchDates` = dates ponctuelles
  // (calendrier de matchs, irrégulier — pas un simple jour de semaine). Défaut vide : aucun
  // effet sur le recommandeur tant que rien n'est configuré dans les Réglages.
  const [basketSchedule, setBasketScheduleState] = useState({ weekly: [], matchDates: [] });
  // Historique des paliers de cibles (chantier R, R2, 02/10/2026) : une entrée par changement
  // des kcal de base, voir `save.targets`. Clé `targetHistory` (DATA_KEYS).
  const [targetHistory, setTargetHistory] = useState([]);
  // "Palier de la semaine" (R3) : proposition FIGÉE par semaine (`weekOf` = samedi, 19/11/2026), jamais un
  // chiffre recalculé chaque jour au gré du bruit de la balance. `palierTick` force une
  // revérification au retour au premier plan (la semaine a pu changer entre-temps).
  const [palierWeekly, setPalierWeekly] = useState(null);
  const [palierTick, setPalierTick] = useState(0);
  // Montre (17/11/2026) : force un nouvel envoi à la montre (retour au premier plan, journal
  // alimentaire enregistré par l'onglet Nutrition). Voir l'effet « Montre » plus bas.
  const [watchTick, setWatchTick] = useState(0);
  const [apiKey, setApiKeyState] = useState("");
  const [model, setModelState] = useState("claude-sonnet-5-5");
  // Fournisseur IA (26/10/2026) : "anthropic" (direct, défaut) ou "litellm" (serveur de Yoann).
  const [aiProvider, setAiProviderState] = useState("anthropic");
  const [litellmUrl, setLitellmUrlState] = useState("");
  const [litellmKey, setLitellmKeyState] = useState("");
  const [litellmModel, setLitellmModelState] = useState("");
  const [coachProfile, setCoachProfileState] = useState("");
  const [coachJournal, setCoachJournalState] = useState("");
  // Personnalité de Jeffrey (J1.2) : plus d'écran pour la modifier depuis le 20/12/2026, mais encore
  // lue par le pont (le point et le bilan que l'appli JEFFREY lit, lib/bridge.js). Les conversations
  // (`jeffreyLog`) ne sont plus montrées : seul le pont les écrit et les relit (mémoire de la veille).
  const [jeffreyPersona, setJeffreyPersonaState] = useState("");
  // Brief du matin (J4.1 ; déclenché par le genou depuis le 01/11/2026) : depuis le 20/12/2026,
  // PROTOCOLE prévient seulement l'appli JEFFREY. Réglage Activé / Désactivé, et date du genou pour
  // laquelle Health Connect a déjà été relu.
  const [briefTick, setBriefTick] = useState(0);
  const [briefOn, setBriefOn] = useState(true);
  const briefRunning = useRef(false);
  const kneeSynced = useRef(null);
  const [lastAutoBackup, setLastAutoBackup] = useState(null);
  const [lastCloudBackup, setLastCloudBackup] = useState(null);
  // Sauvegarde serveur (02/11/2026) : relue à chaque retour au premier plan (les réveils de 14 h et
  // 23 h écrivent le marqueur pendant que l'app dort) et après chaque envoi.
  const [serverBackupTick, setServerBackupTick] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const lastOffPhone = useMemo(() => lastOffPhoneBackup(lastCloudBackup), [lastCloudBackup, serverBackupTick]);

  useEffect(() => {
    (async () => {
     try {
      setWeight(await store.get("weightLog", []));
      setSleep(await store.get("sleepLog", []));
      // Migration (01/09/2026) : "Leg curl bilatéral" était une erreur de nom, l'exercice
      // réel est unilatéral — le gabarit Lower B a été corrigé, mais le nom d'un exercice
      // est aussi sa clé d'historique (lastPerf/records/progression matchent par `nom`).
      // Sans renommer aussi les séances déjà enregistrées, l'historique de cet exercice
      // repartirait de zéro. Idempotent : sans occurrence à corriger, c'est un no-op.
      const rawTraining = await store.get("trainingLog", []);
      let trainingMigrated = false;
      const migratedTraining = rawTraining.map((s) => {
        if (!s.exercices?.some((e) => e.nom === "Leg curl bilatéral")) return s;
        trainingMigrated = true;
        return { ...s, exercices: s.exercices.map((e) => (e.nom === "Leg curl bilatéral" ? { ...e, nom: "Leg curl unilatéral" } : e)) };
      });
      if (trainingMigrated) store.set("trainingLog", migratedTraining);
      setTraining(migratedTraining);
      setKnee(await store.get("kneeLog", []));
      setPainLog(await store.get("painLog", []));
      setRhr(await store.get("rhrLog", []));
      setNaps(await store.get("napLog", []));
      setMacros(await store.get("macroLog", []));
      setSteps(await store.get("stepsLog", []));
      setNotes(await store.get("noteLog", []));
      // Fusion avec les défauts : un `targets` déjà stocké (sans le sous-objet `cut`, qui
      // n'existait pas avant le 30/07/2026) écraserait sinon entièrement les défauts et
      // laisserait `cut` absent. La fusion comble les champs manquants sans toucher aux
      // valeurs que l'utilisateur a réglées, et couvrira aussi les champs futurs.
      const storedTargets = await store.get("targets", {});
      setTargets({ ...DEFAULT_TARGETS, ...storedTargets, cut: { ...DEFAULT_TARGETS.cut, ...(storedTargets.cut || {}) } });
      // Phase inconnue (sauvegarde abîmée) : « Sèche » à l'écran, rien de réécrit (audit, point 4).
      const storedPhase = await store.get("phase", "seche");
      setPhaseState(PHASES[storedPhase] ? storedPhase : "seche");
      setHsrWeekState(await store.get("hsrWeek", 1));
      setTargetHistory(await store.get("targetHistory", []));
      setPalierWeekly(await store.get("palierWeekly", null));
      // Purge des dates de match passées (30/09/2026, décision explicite de Yoann) : une date
      // passée n'a plus aucun effet (le recommandeur ne regarde que le dimanche à venir) et
      // n'a pas à encombrer la liste des Réglages. Strictement antérieure à aujourd'hui : un
      // match le jour même reste, `isMatchWeek` en a besoin le dimanche. La clé n'est réécrite
      // que si quelque chose a été retiré — même pattern que la migration Leg curl ci-dessus.
      const rawSchedule = await store.get("basketSchedule", { weekly: [], matchDates: [] });
      const allMatches = rawSchedule.matchDates || [];
      // Garde aussi HIER (04/10/2026) : sans elle, le lundi l'app aurait déjà effacé le match
      // de la veille et ne pourrait pas savoir que c'est un jour de Full Body (`isPostMatchDay`).
      const futureMatches = allMatches.filter((d) => d >= shiftDateKey(today(), -1));
      const purgedSchedule = futureMatches.length === allMatches.length ? rawSchedule : { ...rawSchedule, matchDates: futureMatches };
      if (purgedSchedule !== rawSchedule) store.set("basketSchedule", purgedSchedule);
      setBasketScheduleState(purgedSchedule);
      setApiKeyState(await store.get("apiKey", ""));
      setModelState(await store.get("model", "claude-sonnet-5-5"));
      setAiProviderState(await store.get("aiProvider", "anthropic"));
      setLitellmUrlState(await store.get("litellmUrl", ""));
      setLitellmKeyState(await store.get("litellmKey", ""));
      setLitellmModelState(await store.get("litellmModel", ""));
      // Profil : amorcé une seule fois avec les règles auparavant codées en dur, pour que
      // rien ne soit perdu au passage. `null` = jamais initialisé ; une chaîne vide est un
      // choix délibéré de l'utilisateur et n'est donc jamais réamorcée.
      const storedProfile = await store.get("coachProfile", null);
      if (storedProfile == null) {
        setCoachProfileState(SEED_COACH_PROFILE);
        store.set("coachProfile", SEED_COACH_PROFILE);
      } else {
        setCoachProfileState(storedProfile);
      }
      setCoachJournalState(await store.get("coachJournal", ""));
      // Personnalité de Jeffrey : même règle que le profil du coach (null = jamais amorcée).
      const storedPersona = await store.get("jeffreyPersona", null);
      if (storedPersona == null) {
        setJeffreyPersonaState(JEFFREY_PERSONA);
        store.set("jeffreyPersona", JEFFREY_PERSONA);
      } else {
        setJeffreyPersonaState(storedPersona);
      }
      setLastAutoBackup(await store.get("lastAutoBackupDate", null));
      // Hors de DATA_KEYS volontairement (voir cloudBackup.js) : restaurer une vieille
      // sauvegarde ne doit pas faire croire à l'app qu'elle vient d'être sauvegardée.
      setLastCloudBackup(await store.get("lastCloudBackup", null));
      setLoading(false);
     } catch (e) {
      setLoadError(e);
     }
    })();
  }, []);

  // Synchro Health Connect (app native uniquement, no-op sur la PWA) — pas + sommeil,
  // 14 derniers jours, écrase toujours la valeur locale du jour concerné.
  const [healthSync, setHealthSync] = useState({ status: "idle", at: null });
  const runHealthSync = async () => {
    setHealthSync((s) => ({ ...s, status: "running" }));
    const result = await syncHealthConnect();
    if (result.status !== "ok") {
      setHealthSync({ status: result.status, message: result.message || result.reason, at: new Date().toISOString() });
      return;
    }
    // Fusion : packages/core/src/healthMerge.js (même règle que le brief du matin, J4.1).
    // Nutrition/eau : plus lues depuis Health Connect (bascule M6, 02/08/2026). FC repos et
    // siestes : aucune saisie manuelle, donc pas de champ « source » à arbitrer.
    const merge = (has, set, key, fn) => {
      if (!has) return;
      set((prev) => { const next = fn(prev); store.set(key, next); return next; });
    };
    merge(Object.keys(result.stepsByDate).length, setSteps, "stepsLog", (p) => mergeSteps(p, result.stepsByDate));
    merge(Object.keys(result.sleepByDate).length, setSleep, "sleepLog", (p) => mergeSleep(p, result.sleepByDate));
    merge(Object.keys(result.weightByDate || {}).length || Object.keys(result.weightTimeByDate || {}).length, setWeight, "weightLog", (p) => mergeWeight(p, result.weightByDate, result.weightTimeByDate));
    merge(Object.keys(result.rhrByDate || {}).length, setRhr, "rhrLog", (p) => mergeRhr(p, result.rhrByDate));
    merge(Object.keys(result.napsByDate || {}).length, setNaps, "napLog", (p) => mergeNaps(p, result.napsByDate));
    setHealthSync({ status: "ok", at: new Date().toISOString() });
  };

  useEffect(() => {
    if (loading) return;
    (async () => {
      // Une synchro qui lève une erreur ne laisse plus l'activité invisible ouverte ni la flèche du
      // widget tourner (audit du 10/11/2026, point 17) : la fermeture est dans le `finally`.
      try {
        await runHealthSync();
      } catch (e) {
        console.error("synchro", e?.name || "erreur");
        setHealthSync({ status: "error", message: "synchro interrompue", at: new Date().toISOString() });
      } finally {
        // Lancé par le bouton Sync du widget (activité invisible, voir SilentSyncActivity.kt) :
        // laisser React committer les setState de runHealthSync (donc l'effet qui pousse
        // l'instantané au widget, plus bas) avant de refermer l'activité.
        if (await isSilentSync()) setTimeout(finishSilentSync, 150);
      }
    })();
  }, [loading]);

  // Sauvegarde locale auto (une fois par jour, voir autoBackup.js) : un ref pour lire la
  // dernière date à jour depuis le listener "resume" (monté une seule fois, sinon il
  // resterait bloqué sur la valeur de `lastAutoBackup` au premier rendu).
  const lastAutoBackupRef = useRef(lastAutoBackup);
  useEffect(() => { lastAutoBackupRef.current = lastAutoBackup; }, [lastAutoBackup]);
  const doAutoBackup = () => {
    runAutoBackup(lastAutoBackupRef.current, (date) => {
      lastAutoBackupRef.current = date;
      setLastAutoBackup(date);
      store.set("lastAutoBackupDate", date);
    });
  };
  useEffect(() => {
    if (loading) return;
    doAutoBackup();
  }, [loading]);

  // Rappel de sauvegarde externe : reprogrammé au démarrage ET après chaque sauvegarde
  // (la date change ⇒ l'échéance recule). Sans la dépendance à `lastCloudBackup`, un export
  // fait aujourd'hui laisserait le rappel de la semaine dernière sonner quand même.
  // Depuis le 02/11/2026, une copie sur le serveur compte autant qu'une sauvegarde manuelle.
  useEffect(() => {
    if (loading) return;
    scheduleBackupReminder(lastOffPhone);
  }, [loading, lastOffPhone]);
  // Réveils de 14 h et 23 h : actifs seulement quand la clé de sauvegarde est posée.
  useEffect(() => { if (!loading && !silent) setServerBackupAlarms(backupReady()); }, [loading, serverBackupTick]);
  const markCloudBackup = () => {
    const d = today();
    setLastCloudBackup(d);
    store.set("lastCloudBackup", d);
  };

  // Pont JEFFREY, G3 (05/11/2026) : relecture des données qu'une page sans écran a pu écrire
  // pendant que l'app est ouverte (action de JEFFREY, réponse depuis la notification, point, brief
  // de secours). Sans elle, l'enregistrement suivant de l'app repartirait de son état en mémoire et
  // effacerait ce qui vient d'être écrit. Trois déclencheurs : l'événement `storage` du navigateur
  // (une autre page de la même origine a écrit), l'événement natif `protocole:external`
  // (ExternalWrites.kt, après chaque page sans écran) et le retour au premier plan. Plusieurs
  // écritures d'affilée = une seule relecture. Seules les clés qu'une page sans écran écrit.
  // `coachProfile` (28/11/2026) : modifié à la voix par JEFFREY (modifier_contexte) ; sans relecture,
  // les Réglages réécriraient l'ancien texte.
  // 20/12/2026 : `jeffreyLog` et `jeffreyMemoryDate` ne sont plus gardés en mémoire par l'app (plus de
  // conversation à l'écran) : rien à relire, rien à écraser.
  const EXTERNAL_KEYS = ["weightLog", "kneeLog", "macroLog", "noteLog", "foodLog", "coachJournal", "trainingLog", JEFFREY_START_KEY, "trainingDraft", "coachProfile", "painLog"];
  const reloadTimer = useRef(null);
  // G4-A : séance demandée par JEFFREY (`demarrer_seance`) → même chemin que « Démarrer ». Jamais
  // par-dessus une séance en cours (le carnet effacerait son brouillon) ; périmée au bout de 10 min.
  const consumeJeffreyStart = () => {
    const s = getSync(JEFFREY_START_KEY, null);
    if (!s) return;
    store.set(JEFFREY_START_KEY, null);
    if (Date.now() - (s.at || 0) > JEFFREY_START_MS || !TEMPLATES[s.type]) return;
    const draft = getSync("trainingDraft", null);
    // G4-C3 : séance de carnet créée par la voix → ouverte telle quelle, jamais effacée.
    if (s.resume) {
      if (draft?.type !== s.type) return;
      setShowSettings(false);
      resumeSession();
      return;
    }
    if (draft?.type) return;
    setShowSettings(false);
    startSession(s.type);
  };
  const reloadExternal = () => {
    setTraining(getSync("trainingLog", []));
    consumeJeffreyStart();
    setWeight(getSync("weightLog", []));
    setKnee(getSync("kneeLog", []));
    setPainLog(getSync("painLog", [])); // douleurs dites à JEFFREY (24/12/2026)
    setMacros(getSync("macroLog", []));
    setNotes(getSync("noteLog", []));
    setCoachJournalState(getSync("coachJournal", ""));
    // Contexte permanent modifié à la voix (28/11/2026) ; null = jamais amorcé, l'état garde l'amorce.
    const storedProfile = getSync("coachProfile", null);
    if (storedProfile != null) setCoachProfileState(storedProfile);
    // Journal alimentaire : relu par chaque écran qui l'utilise (useFoodLog).
    window.dispatchEvent(new Event(FOOD_LOG_EVENT));
    // Séance en cours (G4-C2) : relue par le carnet et le minuteur si elle a changé ailleurs.
    window.dispatchEvent(new Event(DRAFT_EVENT));
  };
  useEffect(() => {
    const later = () => {
      clearTimeout(reloadTimer.current);
      reloadTimer.current = setTimeout(reloadExternal, 50);
    };
    const onStorage = (e) => { if (e.key == null || EXTERNAL_KEYS.some((k) => e.key === `protocole:${k}`)) later(); };
    window.addEventListener("storage", onStorage);
    window.addEventListener("protocole:external", later);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("protocole:external", later);
      clearTimeout(reloadTimer.current);
    };
  }, []);

  // Resynchro à chaque retour au premier plan (pas seulement au lancement à froid)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    // Une action de JEFFREY (G3) a pu écrire pendant que l'app dormait : relue AVANT la synchro
    // Health Connect, qui part de l'état en mémoire.
    const handle = CapacitorApp.addListener("resume", () => { reloadExternal(); runHealthSync(); doAutoBackup(); setPalierTick((t) => t + 1); openWidgetTab(); setBriefTick((t) => t + 1); setServerBackupTick((t) => t + 1); setWatchTick((t) => t + 1); });
    return () => { handle.then((h) => h.remove()); };
  }, []);

  // Tap sur une tuile du widget (27/10/2026) : l'app s'ouvre sur l'écran de la tuile. Lu au
  // lancement (app fermée) et à chaque retour au premier plan (app déjà ouverte).
  // « jeffrey » (ancienne notification de conversation, retirée le 20/12/2026) : ouvre le Bord.
  const openWidgetTab = () => consumeWidgetTab().then((t) => { if (t && t !== "jeffrey") goTo(t); });
  useEffect(() => { if (!silent) openWidgetTab(); }, []);
  useEffect(() => { if (!loading) consumeJeffreyStart(); }, [loading]); // eslint-disable-line react-hooks/exhaustive-deps

  // Widget d'écran d'accueil (Android) : 5 valeurs des tuiles du tableau de bord
  // (Poids, Calories, Énergie, Pas, Eau), reformatées pour l'affichage natif — la 6e
  // tuile du widget est un bouton Sync, pas une donnée (voir widgetSync.js /
  // DashboardWidgetProvider.kt). La tuile "Sommeil" est devenue "Énergie" le 05/09/2026 :
  // valeur = score d'énergie, note = durée de sommeil réelle (demande explicite de Yoann,
  // qui préfère la durée brute au score de sommeil sur cette tuile).
  useEffect(() => {
    if (loading || !Capacitor.isNativePlatform()) return;
    const lastNightDash = lastN(sleep, 1)[0];
    const energyDash = computeEnergyScore(today(), { rhrLog: rhr, sleepLog: sleep, stepsLog: steps, napLog: naps });
    const mToday = macros.find((m) => m.date === today());
    const kcalToday = mToday ? Math.round(kcalOfEntry(mToday)) : null;
    const stepsToday = steps.find((s) => s.date === today())?.count ?? 0;
    const waterToday = mToday?.water ?? 0;
    const basketToday = training.some((t) => t.type === "Basket" && t.date === today());
    const waterTgt = waterTargetFor(targets.water, basketToday);
    const at = targetsForDate(today(), targets);
    const kcalTgt = Math.round(kcalFromMacros(at.protein, at.carbs, at.fat, at.fiber));

    // Notes raccourcies le 25/10/2026 (« / 3210 », « Nuit 5h12 », « MAJ 21:35 ») : en 12 sp elles
    // ne tenaient plus sur une ligne dans les tuiles du widget.
    // Couleurs (25/10/2026) : mêmes règles que les tuiles du tableau de bord. Le chiffre reste
    // blanc tant que la cible n'est pas atteinte (citron = « en cours »), puis prend la couleur
    // de `progressColor` ; pour l'énergie, seul le libellé est coloré (`scoreColor`). "" = blanc.
    const valColor = (c) => (c === COLORS.accent ? "" : c);
    // Barre de progression (27/10/2026) : comme les barres de l'app, citron en cours, puis la
    // couleur de dépassement (orange/rouge) ou de cible atteinte (bleu).
    const bar = (v, tgt, kind) => ({
      bar: v != null && tgt > 0 ? Math.round(Math.min(v / tgt, 1) * 100) : 0,
      barColor: progressColor(v, tgt, kind),
    });
    updateDashboardWidget({
      pas: { value: stepsToday.toLocaleString("fr-FR"), note: `/ ${STEPS_TARGET.toLocaleString("fr-FR")}`,
        color: valColor(progressColor(stepsToday, STEPS_TARGET, "goal")), ...bar(stepsToday, STEPS_TARGET, "goal") },
      calories: { value: kcalToday != null ? `${kcalToday}` : "—", note: `/ ${kcalTgt}`,
        color: valColor(progressColor(kcalToday, kcalTgt, "limit")), ...bar(kcalToday, kcalTgt, "limit") },
      eau: { value: `${(waterToday / 1000).toFixed(2)} L`, note: `/ ${(waterTgt / 1000).toFixed(1)} L`,
        color: valColor(progressColor(waterToday, waterTgt, "goal")), ...bar(waterToday, waterTgt, "goal") },
      energie: {
        value: energyDash.status === "ok" ? `${energyDash.total} ${scoreLabel(energyDash.total)}` : "—",
        note: lastNightDash ? `Nuit ${fmtHM(lastNightDash.hours)}` : "—",
        labelColor: energyDash.status === "ok" ? scoreColor(energyDash.total) : "",
      },
      // Pas de "value" affichée pour ce tile (juste l'icône Sync) — seule la note sert,
      // horodatage du dernier instantané poussé au widget (peu importe si déclenché par
      // l'ouverture normale de l'app ou par le bouton Sync lui-même).
      // "À jour · dernière synchro : HH:MM:SS" tient sur 4 lignes et écrase l'icône dans
      // une tuile aussi étroite — condensé pour rester sur une ligne comme les autres notes.
      sync: { value: "", note: `MAJ ${new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}` },
    });
    // `rhr` : le score d'énergie en dépend ; sans lui, le widget gardait l'ancien score quand seule la
    // FC repos changeait à la synchro (audit du 10/11/2026, point 15).
  }, [loading, weight, sleep, macros, steps, training, targets, naps, rhr]);

  // Montre (Galaxy Watch, 17/11/2026) : Bord, Nutrition › Journal et Analyse › Dépense, calculés ici
  // avec les mêmes fonctions que les écrans (lib/watchSnapshot.js) puis poussés à la montre
  // (watchSync.js). Envoi à l'ouverture, au retour au premier plan et à chaque saisie ; 1,5 s
  // d'attente pour grouper les écritures en rafale (synchro Health Connect, plusieurs aliments).
  // Les pas sont en plus relus toutes les 30 min par le natif, app fermée (WatchBridgePlugin.kt).
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const WATCH_KEYS = ["foodLog", "foodOverrides"];
    const onSaved = (e) => { if (WATCH_KEYS.includes(e.detail?.key)) setWatchTick((t) => t + 1); };
    window.addEventListener(STORAGE_SAVED_EVENT, onSaved);
    return () => window.removeEventListener(STORAGE_SAVED_EVENT, onSaved);
  }, []);
  useEffect(() => {
    if (loading || !Capacitor.isNativePlatform()) return;
    const id = setTimeout(() => {
      try {
        updateWatch(buildWatchSnapshot({
          weight, sleep, knee, painLog, hsrWeek, rhr, naps, macros, steps, targets, training, phase, basketSchedule,
          palier: palierWeekly, foodLog: getSync("foodLog", []), overrides: getSync("foodOverrides", {}), draft: getSync("trainingDraft", null),
          backup: { stale: isBackupStale(lastOffPhone), days: lastOffPhone ? daysSinceBackup(lastOffPhone) : null, last: lastOffPhone },
        }));
      } catch (e) {
        // Un calcul qui échoue ne doit jamais gêner l'app : la montre garde le dernier instantané.
        console.log("montre : " + (e?.message || e));
      }
    }, 1500);
    return () => clearTimeout(id);
  }, [loading, weight, sleep, knee, painLog, hsrWeek, rhr, naps, macros, steps, targets, training, phase, basketSchedule, palierWeekly, lastOffPhone, watchTick]);

  const save = {
    weight: (v) => { setWeight(v); store.set("weightLog", v); },
    sleep: (v) => { setSleep(v); store.set("sleepLog", v); },
    training: (v) => { setTraining(v); store.set("trainingLog", v); },
    // 11/12/2026 : genou au rouge après l'enregistrement → signal de santé vers JEFFREY
    // (lib/santeSignal.js). Une suppression ou une écriture refusée (restauration) ne prévient pas.
    knee: (v) => {
      const before = getSync("kneeLog", []);
      setKnee(v);
      store.set("kneeLog", v).then((ok) => { if (ok) afterKneeWrite(before, v, { briefEnabled: briefOn }); });
    },
    // 24/12/2026 : dos, Achille, coude à 7 ou plus → un signal par zone. MorningCheck enregistre le genou dans
    // le même geste : il est déjà écrit quand la suite de cette promesse s'exécute.
    pain: (v) => {
      const before = getSync("painLog", []);
      setPainLog(v);
      store.set("painLog", v).then((ok) => { if (ok) afterPainWrite(before, v, { briefEnabled: briefOn }); });
    },
    rhr: (v) => { setRhr(v); store.set("rhrLog", v); },
    naps: (v) => { setNaps(v); store.set("napLog", v); },
    macros: (v) => { setMacros(v); store.set("macroLog", v); },
    steps: (v) => { setSteps(v); store.set("stepsLog", v); },
    notes: (v) => { setNotes(v); store.set("noteLog", v); },
    // Historique des paliers (chantier R, R2) : une entrée datée à chaque changement des kcal
    // de BASE (jamais pour un poids cible ou la fenêtre de sèche) — le Coach IA et le "Palier
    // de la semaine" (R3) ont besoin de savoir QUAND les cibles ont changé. Comparé à l'état
    // précédent, pas à la dernière entrée : pas d'amorçage à la date du jour sur un
    // historique vide (ça créerait à tort une période d'observation de 14 j). Plusieurs
    // changements le même jour = une seule entrée (la dernière remplace).
    // Correctif du 02/10/2026 (retour de Yoann : −10 g protéines puis +10 g glucides à total
    // constant avaient été enregistrés comme un palier) : l'entrée du jour porte `prevKcal`
    // = kcal en DÉBUT de journée, et c'est le changement NET du jour qui compte. Si une
    // retouche ramène exactement au point de départ, l'entrée du jour est supprimée ; sous
    // 100 kcal net elle reste journalisée mais n'est pas un palier (`isPalierEntry`, palier.js).
    targets: (v, source = "manual") => {
      const kcalOf = (t) => Math.round(kcalFromMacros(t.protein, t.carbs, t.fat, t.fiber));
      const nextKcal = kcalOf(v), prevState = kcalOf(targets);
      if (nextKcal !== prevState) {
        const d = today();
        const sameDay = targetHistory.at(-1)?.date === d ? targetHistory.at(-1) : null;
        const rest = sameDay ? targetHistory.slice(0, -1) : targetHistory;
        const prevKcal = sameDay?.prevKcal ?? prevState;
        const next = nextKcal === prevKcal && sameDay?.source !== "palier"
          ? rest // retour au point de départ : la journée n'a rien changé
          : [...rest, { date: d, kcal: nextKcal, prevKcal, protein: v.protein, carbs: v.carbs, fat: v.fat, fiber: v.fiber, source: sameDay?.source === "palier" ? "palier" : source }];
        setTargetHistory(next); store.set("targetHistory", next);
      }
      setTargets(v); store.set("targets", v);
    },
  };
  // "Palier de la semaine" (R3) — calcul figé par semaine. Ne tourne qu'une fois les données
  // chargées (`loading`), en phase Recomposition, et seulement si la semaine stockée n'est
  // plus la semaine courante (`palierWeekOf`, bascule samedi 10 h) : idempotent, l'app
  // peut être ouverte dix fois le samedi sans recalcul. Mêmes fonctions que le reste de
  // l'app (`weightTrend7`, `recompWindows`) — jamais deux chiffres différents.
  // Correctif du 02/10/2026 : la proposition mémorise les cibles sur lesquelles elle s'est
  // basée (`baseTargets`). Si Yoann les modifie à la main ensuite (et qu'elle n'a pas été
  // appliquée), elle se recalcule tout de suite au lieu d'afficher une photo périmée — un
  // changement manuel est une décision explicite, pas du bruit de balance. Une proposition
  // déjà appliquée reste figée (ses cibles sont forcément différentes de la base).
  useEffect(() => {
    if (loading || !PHASES[phase]?.noTarget) return;
    const wk = palierWeekOf(new Date());
    const baseNow = { protein: targets.protein, carbs: targets.carbs, fat: targets.fat, fiber: targets.fiber };
    const sameWeek = palierWeekly?.weekOf === wk;
    const baseChanged = !palierWeekly?.appliedAt && JSON.stringify(palierWeekly?.baseTargets ?? null) !== JSON.stringify(baseNow);
    if (sameWeek && !baseChanged) return;
    const foodLog = getSync("foodLog", []), overrides = getSync("foodOverrides", {});
    const kcalByDate = buildKcalByDate({ foodLog, overrides, macros, today: today() });
    const result = recommendTargets({
      targets, trend: weightTrend7(weight, today()),
      recomp: recompWindows({ foodLog, overrides, macros, weight, targets }),
      targetHistory, loggedRate7: loggedRateLastDays(kcalByDate, today()),
    });
    const next = { weekOf: wk, computedAt: new Date().toISOString(), baseTargets: baseNow, result, appliedAt: null };
    setPalierWeekly(next); store.set("palierWeekly", next);
  }, [loading, phase, palierWeekly, weight, macros, targets, targetHistory, palierTick]);
  // Bouton « Appliquer » : la SEULE voie d'écriture des cibles reste `save.targets` (qui
  // journalise l'entrée `targetHistory`, ici avec `source: "palier"`).
  const applyPalier = () => {
    const p = palierWeekly?.result?.proposed;
    if (!p) return;
    save.targets({ ...targets, protein: p.protein, carbs: p.carbs, fat: p.fat, fiber: p.fiber }, "palier");
    const next = { ...palierWeekly, appliedAt: today() };
    setPalierWeekly(next); store.set("palierWeekly", next);
  };
  const setPhase = (v) => { setPhaseState(v); store.set("phase", v); };
  const setHsrWeek = (v) => { setHsrWeekState(v); store.set("hsrWeek", v); };
  const setBasketSchedule = (v) => { setBasketScheduleState(v); store.set("basketSchedule", v); };
  const setApiKey = (v) => { setApiKeyState(v); store.set("apiKey", v); };
  const setModel = (v) => { setModelState(v); store.set("model", v); };
  const setAiProvider = (v) => { setAiProviderState(v); store.set("aiProvider", v); };
  const setLitellmUrl = (v) => { setLitellmUrlState(v); store.set("litellmUrl", v); };
  const setLitellmKey = (v) => { setLitellmKeyState(v); store.set("litellmKey", v); };
  const setLitellmModel = (v) => { setLitellmModelState(v); store.set("litellmModel", v); };
  // Un seul objet pour toute l'IA de l'app (Coach, Carte resto, Photo d'un plat).
  const ai = aiProvider === "litellm"
    ? { provider: "litellm", baseUrl: litellmUrl, apiKey: litellmKey, model: litellmModel }
    : { provider: "anthropic", apiKey, model };
  // 28/11/2026 : un texte réellement changé est daté avec la photo des réglages (signal « contexte à
  // revoir » du pont JEFFREY, lib/coachContext.js) ; identique au texte rangé, rien n'est écrit.
  const setCoachProfile = (v) => { setCoachProfileState(v); writeProfile(v); };
  const setCoachJournal = (v) => { setCoachJournalState(v); store.set("coachJournal", v); };
  // Assemble le "sac de données" pour @rawcare/core/coach/prompt. `foodLog`/`foodOverrides`
  // sont lus fraîchement (getSync, jamais mis en cache) au moment précis de l'appel — un
  // repas ajouté dans l'onglet Repas pendant la session en cours doit être vu immédiatement.
  const coachFromState = makeCoach({ weight, sleep, training, knee, painLog, hsrWeek, macros, notes, steps, rhr, naps, targets, phase, basketSchedule, targetHistory, palierWeekly, coachProfile, coachJournal, jeffreyPersona });
  const coach = {
    // Requête du coach et de Jeffrey : lib/coachInputs.js (partagée avec le brief du matin, J4.1).
    ...coachFromState,
    buildBriefing: () =>
      buildCoachBriefing({
        weight, sleep, training, knee, macros, notes, steps, targets, phase,
        foodLog: getSync("foodLog", []), foodOverrides: getSync("foodOverrides", {}),
        profile: coachProfile, journal: coachJournal,
      }),
    // Bilan long terme : lib/coachInputs.js (buildBilan, partagé avec le pont JEFFREY).
    ai,
  };

  // Brief du matin (J4.1 ; 01/11/2026, v3.148.0) : il part quand Monsieur note son genou, sa dernière
  // saisie du matin. Depuis le 20/12/2026 (v3.217.0, décision de Yoann : « tout retirer »), PROTOCOLE
  // n'écrit plus de brief : il relit Health Connect une fois (la pesée vient peut-être d'arriver),
  // prévient l'appli JEFFREY (G2, signal PROTOCOLE_BRIEF_READY) qui fait le brief, puis envoie la
  // copie du matin sur le serveur dès que JEFFREY a confirmé (`brief_fait`) ou que la minute
  // d'attente est passée. App quittée pendant la minute : le contrôle natif lance la page sans écran
  // (briefPage.js, mode « signal »), qui envoie la copie. Règles : core/coach/brief.js.
  useEffect(() => { if (!silent) cleanupOldJeffrey(); }, []);
  useEffect(() => { if (!showSettings) briefEnabled().then(setBriefOn); }, [showSettings]);
  useEffect(() => {
    if (loading || silent || healthSync.status === "running" || healthSync.at == null) return;
    const date = today();
    const state = readBriefState();
    // Copie du matin : une fois par jour, après JEFFREY ou après la minute d'attente.
    if (morningBackupDue({ nowMs: Date.now(), today: date, state })) {
      writeBriefState({ backupDate: date });
      sendBackup("matin", backupRequest).finally(() => setServerBackupTick((t) => t + 1));
      return;
    }
    if (!briefOn || briefRunning.current) return;
    if (briefInApp({ now: new Date(), today: date, knee, state, checkDone: checkInDone(painLog, date) }) !== "brief") return;
    if (kneeSynced.current !== date) { kneeSynced.current = date; runHealthSync(); return; }
    const handoff = briefHandoff({ nowMs: Date.now(), today: date, state });
    if (handoff.step === "signal") {
      briefRunning.current = true;
      signalJeffrey({ date, manque: briefMissing({ today: date, sleep, weight, knee }) })
        .then((sent) => writeBriefState({ signal: { date, at: Date.now(), sent } }))
        .finally(() => { briefRunning.current = false; setBriefTick((t) => t + 1); });
      return;
    }
    if (handoff.step === "wait") {
      const id = setTimeout(() => setBriefTick((t) => t + 1), Math.min(handoff.leftMs, 5000) + 100);
      return () => clearTimeout(id);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, healthSync.at, healthSync.status, sleep, weight, knee, painLog, briefTick, briefOn]);

  // Retour en haut au changement d'onglet (07/08/2026, retour de Yoann) : `<main>` est un
  // conteneur scrollable UNIQUE dont le contenu change avec `tab` — React ne le démonte pas
  // entre deux onglets, donc le navigateur conservait le scroll de l'onglet précédent au
  // lieu de repartir du haut.
  const mainRef = useRef(null);
  useEffect(() => { mainRef.current?.scrollTo(0, 0); }, [tab, corpsSub, showSettings]);


  // Lancé par le bouton Sync du widget (SilentSyncActivity, voir main.jsx) : tous les
  // effets ci-dessus (chargement, runHealthSync, mise à jour du widget) tournent
  // normalement, mais rien ne doit jamais s'afficher à l'écran.
  if (loadError) throw loadError;
  if (silent) return null;

  return (
    <div style={{
      height: "100%", display: "flex", flexDirection: "column",
      background: C.bg, color: C.text,
      fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
    }}>
      {/* En-tête */}
      <AppHeader title={showSettings ? "Réglages" : (() => { const t = TABS.find((x) => x.key === tab); return t?.title ?? t?.label; })()}
        phaseLabel={PHASES[phase].label} settingsOpen={showSettings}
        onToggleSettings={() => setShowSettings((v) => !v)} />

      {/* Contenu */}
      <div style={{ flex: 1, minHeight: 0, position: "relative", display: "flex", flexDirection: "column" }}>
      <main ref={mainRef} style={{ flex: 1, overflowY: "auto", padding: "14px 16px 24px" }}>
        {storageFail && (
          <div role="alert" style={{ background: COLORS.dangerBg, border: `1.5px solid ${COLORS.danger}`, borderRadius: 8, padding: "10px 12px", marginBottom: 12 }}>
            <div style={{ fontSize: 14, color: COLORS.danger, fontWeight: 700 }}>{say(storageFail.quota ? "storageFull" : "storageFailed")}</div>
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <button type="button" className="p-btn p-btn--primary" style={{ flex: 1 }} onClick={() => { setStorageFail(null); setShowSettings(true); }}>Réglages</button>
              <button type="button" className="p-btn p-btn--outline" style={{ flex: 1 }} onClick={() => setStorageFail(null)}>Compris</button>
            </div>
          </div>
        )}
        {loading ? <Empty>Chargement…</Empty> : showSettings ? (
          <SettingsPanel {...{ apiKey, setApiKey, model, setModel, aiProvider, setAiProvider, litellmUrl, setLitellmUrl, litellmKey, setLitellmKey, litellmModel, setLitellmModel, healthSync, coachProfile, setCoachProfile, coachJournal, setCoachJournal, targets, lastAutoBackup, lastCloudBackup, phase, setPhase, basketSchedule, setBasketSchedule }} onCloudBackupDone={markCloudBackup} lastOffPhone={lastOffPhone} onServerBackupChange={() => setServerBackupTick((t) => t + 1)} saveTargets={save.targets} buildBriefing={coach.buildBriefing} onHealthSync={runHealthSync} onClose={() => setShowSettings(false)} />
        ) : (
          <>
            {tab === "dash" && <Dashboard {...{ weight, sleep, knee, rhr, naps, macros, steps, targets, training, phase, lastCloudBackup: lastOffPhone, basketSchedule, planFor: planForDate(basketSchedule), palier: palierWeekly, onApplyPalier: applyPalier, saveKnee: save.knee, painLog, savePain: save.pain, hsrWeek, onStart: startSession }} setTab={goTo} openSettings={() => setShowSettings(true)} />}
            {tab === "corps" && (
              <CorpsTab sub={corpsSub} onSub={setCorpsSub}>
                {corpsSub === "saisie" && <CorpsToday {...{ weight, sleep, rhr, naps, steps, knee, painLog, targets, phase, save, hsrWeek }} />}
                {corpsSub === "weight" && <WeightTab {...{ weight, targets, save, phase }} />}
                {corpsSub === "sleep" && <SleepTab {...{ sleep, rhr, steps, naps, save }} />}
                {corpsSub === "steps" && <StepsTab {...{ steps, save }} />}
                {corpsSub === "pain" && <PainTab {...{ knee, painLog, save, hsrWeek }} />}
              </CorpsTab>
            )}
            {tab === "train" && <TrainTab {...{ training, weight, save, hsrWeek, setHsrWeek, knee, painLog, basketSchedule, startType, resumeTick }} onStartConsumed={() => setStartType(null)} onLeave={() => goTo("dash")} />}
            {tab === "macro" && <NutritionTab targetsFor={(d) => targetsForDate(d, targets)} {...{ macros, save, training, ai, targets, weight, phase, palier: palierWeekly, onApplyPalier: applyPalier }} ask={nutritionAsk} onAsked={() => setNutritionAsk(null)} />}
          </>
        )}
      </main>
      </div>

      {/* Séance en cours (U3 étape 3) : rappel + minuteur partagé hors de l'onglet Séance. */}
      {!loading && tab !== "train" && !showSettings && <SessionBar onOpen={() => goTo("train")} />}

      {/* Navigation */}
      <TabBar tab={tab} dimmed={showSettings} onSelect={pickTab} />

    </div>
  );
}
