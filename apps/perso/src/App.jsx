import { useState, useEffect, useRef, useMemo } from "react";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { store, getSync, STORAGE_ERROR_EVENT, STORAGE_SAVED_EVENT } from "./store.js";
import { scheduleBackupReminder, isBackupStale, daysSinceBackup } from "./cloudBackup.js";
import { computeEnergyScore, scoreLabel } from "@rawcare/core/energy";
import { PHASES, DEFAULT_TARGETS, targetsForDate, waterTargetFor, kcalFromMacros, kcalOfEntry, buildKcalByDate, weightTrend7, recompWindows } from "@rawcare/core/targets";
import { recommendTargets, palierWeekOf, loggedRateLastDays } from "@rawcare/core/palier";
import { buildCoachBriefing, SEED_COACH_PROFILE } from "@rawcare/core/coach/prompt";
import { JEFFREY_PERSONA, pendingMemoryDate, applyWater, applyKnee, foodEntriesFor } from "@rawcare/core/coach/jeffrey";
import { afterKneeWrite } from "./lib/santeSignal.js";
import { deriveMacroLog, resolveLog, FOOD_LOG_EVENT } from "./nutrition/foodStore.js";
import { JeffreyBubble } from "./components/JeffreyBubble.jsx";
import { unionDay } from "./lib/jeffreyTurn.js";
import { writeProfile } from "./lib/coachContext.js";
import { JeffreyOverlay } from "./components/JeffreyOverlay.jsx";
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
import { briefMissing, briefInApp, briefHandoff, jeffreyBackupDue } from "@rawcare/core/coach/brief";
import { readBriefState, writeBriefState, runBrief, missingText, claimBrief, releaseClaim } from "./lib/brief.js";
import { cancelBriefAlarm, briefEnabled, postJeffreyNotification, signalJeffrey } from "./lib/briefNative.js";
import { sendBackup, backupReady, lastOffPhoneBackup } from "./lib/serverBackup.js";
import { backupRequest, setServerBackupAlarms } from "./lib/backupNative.js";
import { notificationSpec, JEFFREY_START_KEY, JEFFREY_START_MS } from "./lib/jeffreyNotify.js";
import { TEMPLATES } from "@rawcare/core/session/templates";
import { DRAFT_EVENT } from "./lib/sessionDraft.js";
import { streamTransportFor } from "./lib/jeffreyHttp.js";
import { aiMissing } from "./lib/ai.js";
import { say } from "./lib/jeffrey.js";
import { notePosition } from "./lib/weather.js";
import { speak, headsetConnected, syncVoiceEnabled } from "./lib/voice.js";
import { SettingsPanel } from "./screens/settings/SettingsPanel.jsx";
import { Dashboard } from "./screens/dashboard/Dashboard.jsx";
import { WeightTab } from "./screens/WeightTab.jsx";
import { SleepTab } from "./screens/SleepTab.jsx";
import { StepsTab } from "./screens/StepsTab.jsx";
import { TrainTab } from "./screens/train/TrainTab.jsx";
import { PainTab } from "./screens/PainTab.jsx";
import { PerformanceTab } from "./screens/perf/PerformanceTab.jsx";
import { CorpsTab, CORPS_SUBS } from "./screens/CorpsTab.jsx";
import { TabBar, TABS } from "./components/TabBar.jsx";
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
  const [corpsSub, setCorpsSub] = useState("weight");
  // Les écrans (tuiles du tableau de bord…) appellent encore les anciennes clés d'onglet
  // ("weight", "sleep"…) : `goTo` les envoie sur le bon sous-onglet de Corps.
  const goTo = (key) => {
    if (CORPS_SUBS.some((c) => c.key === key)) { setCorpsSub(key); setTab("corps"); }
    else setTab(key);
    setShowSettings(false);
  };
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
  // Jeffrey (J1.2) : conversations par jour { "AAAA-MM-JJ": [messages] } et personnalité.
  const [jeffreyLog, setJeffreyLog] = useState({});
  const [jeffreyPersona, setJeffreyPersonaState] = useState("");
  // J1.3 : dernier jour de conversation déjà versé au carnet (marqueur hors sauvegarde, comme
  // lastCloudBackup : restaurer un vieux fichier ne doit pas faire croire qu'il est fait) et
  // conversation ouverte par-dessus l'écran ({ initialAsk } ou null).
  const [jeffreyMemoryDate, setJeffreyMemoryDateState] = useState(null);
  const [chatOpen, setChatOpen] = useState(null);
  // Brief du matin dans l'app (J4.1 ; déclenché par le genou depuis le 01/11/2026) : phrase
  // d'attente de la carte du Bord, « Le brief tout de suite » (compteur : chaque tap relance),
  // réglage Activé / Désactivé, et date du genou pour laquelle Health Connect a déjà été relu.
  const [briefWaiting, setBriefWaiting] = useState(null);
  const [briefTick, setBriefTick] = useState(0);
  const [briefNow, setBriefNow] = useState(0);
  const [briefOn, setBriefOn] = useState(true);
  const briefRunning = useRef(false);
  const kneeSynced = useRef(null);
  const briefForced = useRef(0); // dernier tap sur « Le brief tout de suite » déjà servi
  const [lastAutoBackup, setLastAutoBackup] = useState(null);
  const [lastCloudBackup, setLastCloudBackup] = useState(null);
  // Sauvegarde serveur (02/11/2026) : relue à chaque retour au premier plan (les réveils de 14 h et
  // 23 h écrivent le marqueur pendant que l'app dort) et après chaque envoi.
  const [serverBackupTick, setServerBackupTick] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const lastOffPhone = useMemo(() => lastOffPhoneBackup(lastCloudBackup), [lastCloudBackup, serverBackupTick]);

  // Interrupteur « Voix de Jeffrey » recopié vers le natif à chaque lancement (01/11/2026) : le
  // stockage de l'app fait foi (restauration d'une sauvegarde, installation neuve).
  useEffect(() => { syncVoiceEnabled(); }, []);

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
      setJeffreyLog(await store.get("jeffreyLog", {}));
      setJeffreyMemoryDateState(await store.get("jeffreyMemoryDate", null));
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
  const EXTERNAL_KEYS = ["weightLog", "kneeLog", "macroLog", "noteLog", "foodLog", "jeffreyLog", "coachJournal", "jeffreyMemoryDate", "trainingLog", JEFFREY_START_KEY, "trainingDraft", "coachProfile"];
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
      setShowSettings(false); setChatOpen(null);
      resumeSession();
      return;
    }
    if (draft?.type) return;
    setShowSettings(false); setChatOpen(null);
    startSession(s.type);
  };
  const reloadExternal = () => {
    setTraining(getSync("trainingLog", []));
    consumeJeffreyStart();
    setWeight(getSync("weightLog", []));
    setKnee(getSync("kneeLog", []));
    setMacros(getSync("macroLog", []));
    setNotes(getSync("noteLog", []));
    setJeffreyLog(getSync("jeffreyLog", {}));
    setCoachJournalState(getSync("coachJournal", ""));
    setJeffreyMemoryDateState(getSync("jeffreyMemoryDate", null));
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
    // Une réponse depuis la notification (J4.3) ou une action de JEFFREY (G3) a pu écrire pendant
    // que l'app dormait : relue AVANT la synchro Health Connect, qui part de l'état en mémoire.
    const handle = CapacitorApp.addListener("resume", () => { reloadExternal(); runHealthSync(); doAutoBackup(); setPalierTick((t) => t + 1); openWidgetTab(); setBriefTick((t) => t + 1); setServerBackupTick((t) => t + 1); notePosition(); setWatchTick((t) => t + 1); });
    return () => { handle.then((h) => h.remove()); };
  }, []);

  // Tap sur une tuile du widget (27/10/2026) : l'app s'ouvre sur l'écran de la tuile. Lu au
  // lancement (app fermée) et à chaque retour au premier plan (app déjà ouverte).
  // « jeffrey » : tap sur la notification du brief (BriefRunner.kt) → la conversation.
  const openWidgetTab = () => consumeWidgetTab().then((t) => { if (t === "jeffrey") setChatOpen({}); else if (t) goTo(t); });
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
          weight, sleep, knee, rhr, naps, macros, steps, targets, training, phase, basketSchedule,
          palier: palierWeekly, foodLog: getSync("foodLog", []), overrides: getSync("foodOverrides", {}), draft: getSync("trainingDraft", null),
          backup: { stale: isBackupStale(lastOffPhone), days: lastOffPhone ? daysSinceBackup(lastOffPhone) : null, last: lastOffPhone },
        }));
      } catch (e) {
        // Un calcul qui échoue ne doit jamais gêner l'app : la montre garde le dernier instantané.
        console.log("montre : " + (e?.message || e));
      }
    }, 1500);
    return () => clearTimeout(id);
  }, [loading, weight, sleep, knee, rhr, naps, macros, steps, targets, training, phase, basketSchedule, palierWeekly, lastOffPhone, watchTick]);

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
  const setJeffreyPersona = (v) => { setJeffreyPersonaState(v); store.set("jeffreyPersona", v); };
  const setJeffreyMemoryDate = (v) => { setJeffreyMemoryDateState(v); store.set("jeffreyMemoryDate", v); };
  // Écriture fonctionnelle : une réponse qui arrive après un changement d'onglet s'enregistre
  // quand même. On ne garde que 30 jours de conversations (décision du chantier J).
  // Audit du 10/11/2026, point 13 : le jour est d'abord réuni avec celui du stockage (une page sans
  // écran — notification, brief, pont — a pu y écrire avant la relecture), pour qu'aucun message ne
  // soit effacé et qu'aucune action décidée ne redevienne « à confirmer » (`unionDay`). `entries`
  // peut être une fonction (conversation du moment → nouvelle) ; sinon, la version donnée fait foi
  // pour ses entrées, et la réunion garde le reste.
  const setJeffreyDay = (date, entries) => setJeffreyLog((prev) => {
    const oldest = shiftDateKey(today(), -30);
    const stored = getSync("jeffreyLog", {})[date] || [];
    const base = unionDay(prev[date] || [], stored);
    const day = typeof entries === "function" ? entries(base) : unionDay(entries, base);
    const next = Object.fromEntries(Object.entries({ ...prev, [date]: day }).filter(([d]) => d >= oldest));
    store.set("jeffreyLog", next);
    return next;
  });

  const todayNote = notes.find((n) => n.date === today())?.text || "";
  const saveNote = (text) => {
    const t = (text || "").trim();
    const rest = notes.filter((n) => n.date !== today());
    save.notes(t ? [...rest, { date: today(), text: t }].sort(byDate) : rest);
  };
  // Écrit par le modèle en fin d'analyse (voir splitCarnet), relisible et corrigeable dans
  // les Réglages : c'est la mémoire du coach, elle ne doit pas être une boîte noire.
  const saveJournal = (text) => setCoachJournal((text || "").trim());

  // Assemble le "sac de données" pour @rawcare/core/coach/prompt. `foodLog`/`foodOverrides`
  // sont lus fraîchement (getSync, jamais mis en cache) au moment précis de l'appel — un
  // repas ajouté dans l'onglet Repas pendant la session en cours doit être vu immédiatement.
  const coachFromState = makeCoach({ weight, sleep, training, knee, macros, notes, steps, rhr, naps, targets, phase, basketSchedule, targetHistory, palierWeekly, coachProfile, coachJournal, jeffreyPersona });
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

  // Conversation avec Jeffrey (J1.2/J1.3) : mêmes réglages dans Analyse et par-dessus l'écran.
  const memDate = pendingMemoryDate(jeffreyLog, today(), jeffreyMemoryDate);
  const jeffreyChat = {
    coach, ai, entries: jeffreyLog[today()] || [], setDay: setJeffreyDay, todayNote, saveNote, saveJournal,
    onStart: (t) => { setChatOpen(null); startSession(t); },
    memory: memDate ? { date: memDate, entries: jeffreyLog[memDate] } : null,
    onMemoryDone: setJeffreyMemoryDate,
    // Actions confirmées (J2) : même écriture que l'écran correspondant (fonctions de core testées).
    // Renvoie l'eau avant/après : Jeffrey reçoit le nouveau total (confirmedResult).
    onAction: (a) => {
      if (a.kind === "eau") {
        const before = macros.find((m) => m.date === today())?.water ?? 0;
        const next = applyWater(macros, today(), a.ml);
        save.macros(next);
        return { before, after: next.find((m) => m.date === today()).water };
      }
      if (a.kind === "genou") save.knee(applyKnee(knee, today(), a.pain, a.baseline));
      // Repas repris / habituel (J2b) : lignes ajoutées au journal (jamais rien d'effacé), puis
      // macros du jour dérivées comme le fait Nutrition (eau préservée par upsert), car l'onglet
      // n'est pas forcément ouvert ; s'il l'est, l'événement lui fait relire le journal.
      if (a.kind === "repas" || a.kind === "habituel") {
        const raw = getSync("foodLog", []);
        const date = today();
        const added = foodEntriesFor(a, raw, date);
        if (!added.length) return null;
        const next = [...raw, ...added];
        store.set("foodLog", next);
        const derived = deriveMacroLog(resolveLog(next, getSync("foodOverrides", {}))).find((d) => d.date === date);
        if (derived) save.macros(upsert(macros, derived));
        window.dispatchEvent(new Event(FOOD_LOG_EVENT));
      }
      return null;
    },
    // Journal alimentaire lu au moment de la réponse (J2b) : Jeffrey ne propose qu'un repas ou un
    // habituel qui existe vraiment.
    foodContext: () => ({
      foodLog: getSync("foodLog", []), overrides: getSync("foodOverrides", {}),
      mealPins: getSync("foodMealPins", {}), mealMuted: getSync("foodMealMuted", {}), today: today(),
    }),
  };
  // Brief du matin (J4.1 ; 01/11/2026, v3.148.0, demande de Yoann) : il part quand Monsieur note
  // son genou, sa dernière saisie du matin, toujours dans l'app. Health Connect est relu une fois à
  // ce moment-là (la pesée vient peut-être d'arriver) ; s'il manque encore la nuit ou la pesée, le
  // brief part quand même et Jeffrey le dit. Plus aucun réveil en arrière-plan : celui qu'une
  // ancienne version aurait laissé est retiré au lancement. Règles : core/coach/brief.js.
  useEffect(() => { if (!silent) cancelBriefAlarm(); }, []);
  useEffect(() => { if (!showSettings) briefEnabled().then(setBriefOn); }, [showSettings]);
  // Météo du brief (J4.2) : position approximative notée à l'ouverture (et au retour au premier plan).
  useEffect(() => { if (!silent) notePosition(); }, []);
  // G2 (pont JEFFREY, 05/11/2026, « secours seulement ») : au moment du brief, PROTOCOLE prévient
  // d'abord l'appli JEFFREY ; si elle ne confirme pas (`brief_fait`) dans la minute, PROTOCOLE fait
  // son brief comme avant. App à l'écran : c'est cet effet qui attend (relecture toutes les 5 s) ;
  // app quittée : le contrôle natif de la minute lance la page sans écran (briefPage.js, mode
  // « signal »). Une réservation (claimBrief) empêche deux briefs. Règles : core/coach/brief.js.
  useEffect(() => {
    if (loading || silent || healthSync.status === "running" || healthSync.at == null) return;
    const date = today();
    const state = readBriefState();
    const decision = briefOn
      ? briefInApp({ now: new Date(), today: date, knee, state, force: briefNow > briefForced.current })
      : "off";
    if (decision === "done" || decision === "off") {
      setBriefWaiting(null);
      // Brief dit par JEFFREY : la copie du matin part quand même, une fois.
      if (jeffreyBackupDue({ today: date, state })) {
        writeBriefState({ backupDate: date });
        sendBackup("matin", backupRequest).finally(() => setServerBackupTick((t) => t + 1));
      }
      return;
    }
    const missing = briefMissing({ today: date, sleep, weight, knee });
    if (decision === "wait") { setBriefWaiting(missingText(missing)); return; }
    if (briefRunning.current) return;
    const forced = briefNow > briefForced.current;
    if (kneeSynced.current !== date && !forced) { kneeSynced.current = date; runHealthSync(); return; }
    const handoff = briefHandoff({ nowMs: Date.now(), today: date, state, force: forced });
    if (handoff.step === "done") return;
    if (handoff.step === "signal") {
      briefRunning.current = true;
      signalJeffrey({ date, manque: missing })
        .then((sent) => writeBriefState({ signal: { date, at: Date.now(), sent } }))
        .finally(() => { briefRunning.current = false; setBriefTick((t) => t + 1); });
      return;
    }
    if (handoff.step === "wait") {
      setBriefWaiting(say("briefHandoff"));
      const id = setTimeout(() => setBriefTick((t) => t + 1), Math.min(handoff.leftMs, 5000) + 100);
      return () => clearTimeout(id);
    }
    // Secours : seulement à l'écran (en arrière-plan, le contrôle natif de la minute s'en charge).
    if (document.visibilityState !== "visible" || aiMissing(ai) || !claimBrief(date)) return;
    briefForced.current = briefNow;
    briefRunning.current = true;
    setBriefWaiting(say("briefPreparing"));
    runBrief({
      data: { weight, sleep, training, knee, macros, notes, steps, rhr, naps, targets, phase, basketSchedule, targetHistory, palierWeekly, coachProfile, coachJournal, jeffreyPersona },
      ai, transport: streamTransportFor(ai), missing,
    }).then(async (text) => {
      setBriefWaiting(null);
      if (!text) return;
      // La notification part aussi quand c'est l'app qui écrit le brief (30/10/2026, choix de
      // Yoann), sans bruit. L'audio est préparé tout de suite et gardé sur le téléphone ; lu à
      // voix haute dès qu'un casque est branché (31/10/2026, séance ou pas).
      postJeffreyNotification(notificationSpec(getSync("jeffreyLog", {})[today()] || []));
      speak(text, { play: await headsetConnected() });
      // Copie du matin sur le serveur (02/11/2026) : juste après le brief, donc avec la nuit, la
      // pesée et le genou du jour. Sans clé, rien ne part.
      sendBackup("matin", backupRequest).finally(() => setServerBackupTick((t) => t + 1));
    }).catch((e) => {
      console.error("brief", e);
      releaseClaim();
      setBriefWaiting(say("briefRetry"));
    }).finally(() => {
      briefRunning.current = false;
      setJeffreyLog(getSync("jeffreyLog", {}));
      setCoachJournalState(getSync("coachJournal", ""));
      setJeffreyMemoryDateState(getSync("jeffreyMemoryDate", null));
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, healthSync.at, healthSync.status, sleep, weight, knee, briefTick, briefNow, briefOn]);

  // Bulle : partout sauf dans Analyse (la conversation y est), les Réglages et un carnet ouvert.
  const bubbleOn = !loading && !showSettings && !chatOpen && tab !== "perf" && !(tab === "train" && getSync("trainingDraft", null)?.type);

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
      <main ref={mainRef} style={{ flex: 1, overflowY: "auto", padding: bubbleOn ? "14px 16px 88px" : "14px 16px 24px" }}>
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
          <SettingsPanel {...{ apiKey, setApiKey, model, setModel, aiProvider, setAiProvider, litellmUrl, setLitellmUrl, litellmKey, setLitellmKey, litellmModel, setLitellmModel, healthSync, coachProfile, setCoachProfile, coachJournal, setCoachJournal, jeffreyPersona, setJeffreyPersona, targets, lastAutoBackup, lastCloudBackup, phase, setPhase, basketSchedule, setBasketSchedule }} onCloudBackupDone={markCloudBackup} lastOffPhone={lastOffPhone} onServerBackupChange={() => setServerBackupTick((t) => t + 1)} saveTargets={save.targets} buildBriefing={coach.buildBriefing} onHealthSync={runHealthSync} onClose={() => setShowSettings(false)} />
        ) : (
          <>
            {tab === "dash" && <Dashboard {...{ weight, sleep, knee, rhr, naps, macros, steps, targets, training, phase, lastCloudBackup: lastOffPhone, basketSchedule, planFor: planForDate(basketSchedule), palier: palierWeekly, onApplyPalier: applyPalier, saveKnee: save.knee, onStart: startSession, jeffreyEntries: jeffreyLog[today()] || [], onOpenJeffrey: (initialAsk) => setChatOpen({ initialAsk }), briefWaiting, onBriefNow: briefWaiting && !briefRunning.current ? () => setBriefNow((n) => n + 1) : null }} setTab={goTo} openSettings={() => setShowSettings(true)} />}
            {tab === "corps" && (
              <CorpsTab sub={corpsSub} onSub={setCorpsSub}>
                {corpsSub === "weight" && <WeightTab {...{ weight, targets, save, phase }} />}
                {corpsSub === "sleep" && <SleepTab {...{ sleep, rhr, steps, naps, save }} />}
                {corpsSub === "steps" && <StepsTab {...{ steps, save }} />}
                {corpsSub === "pain" && <PainTab {...{ knee, save, hsrWeek }} />}
              </CorpsTab>
            )}
            {tab === "train" && <TrainTab {...{ training, weight, save, hsrWeek, setHsrWeek, knee, startType, resumeTick }} onStartConsumed={() => setStartType(null)} />}
            {tab === "perf" && <PerformanceTab {...{ macros, targets, training, weight, phase, coach }} jeffrey={jeffreyChat} />}
            {tab === "macro" && <NutritionTab targetsFor={(d) => targetsForDate(d, targets)} macros={macros} save={save} training={training} ai={ai} />}
          </>
        )}
      </main>
      {bubbleOn && <JeffreyBubble onOpen={() => setChatOpen({})} />}
      </div>

      {/* Séance en cours (U3 étape 3) : rappel + minuteur partagé hors de l'onglet Séance. */}
      {!loading && tab !== "train" && !showSettings && <SessionBar onOpen={() => goTo("train")} />}

      {/* Navigation */}
      <TabBar tab={tab} dimmed={showSettings} onSelect={goTo} />

      {/* Jeffrey par-dessus l'écran (J1.3), ouvert par la bulle ou la carte du Bord. */}
      {chatOpen && <JeffreyOverlay chat={jeffreyChat} initialAsk={chatOpen.initialAsk} onClose={() => setChatOpen(null)} />}
    </div>
  );
}
