// Carnet de séance, sans affichage (lot 2a de la piste B, 23/12/2026) : état, brouillon, minuteur et
// gestes, sortis tels quels de MuscuLogger.jsx pour que l'écran puisse changer sans y toucher.
// L'ordre des effets compte : le brouillon est écrit avant le réglage du minuteur, qui y range son état.
import { useState, useEffect, useMemo, useRef } from "react";
import { Capacitor } from "@capacitor/core";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { store } from "../../../store.js";
import { exerciseSessions, recordToBeat, progressiveOverloadSuggestion } from "@rawcare/core/training";
import { TEMPLATES } from "@rawcare/core/session/templates";
import { catalogGroups } from "@rawcare/core/session/exoCatalog";
import {
  makeAddedExercise, updateSet, toggleSet, addSet, removeLastSet, setRir,
  appendExercise, removeExercise, substituteExercise, doneExercises, sessionRecord, recordSetIndexes, isLightSession,
} from "@rawcare/core/session/engine";
import { buildSession, restoreExercise, restoreRemoved, restoreAll } from "@rawcare/core/session/adaptation";
import { exerciseEnd, sessionReport, elapsedMinutes } from "@rawcare/core/session/exerciseEnd";
import { restTimer, useRestTimer, syncRestFromDraft, restState } from "../../../lib/restTimer.js";
import { clearAppNotifications } from "../../../timerNotify.js";
import { readDraft, writeDraft, patchDraft, isForeign, acknowledge, DRAFT_EVENT } from "../../../lib/sessionDraft.js";
import { restAnnouncement } from "../../../lib/restSpeech.js";
import { readExoNotes, saveExoNote } from "../../../lib/exoNotes.js";
import { recordPayload, firstTime } from "../../../lib/recordSignal.js";
import { signalRecord, signalExercise, signalSession } from "../../../lib/briefNative.js";

export function useCarnet({ type, training, hsrWeek, date, onSave, onCancel, initial, painRed = false, painLog, knee, basketSchedule }) {
  const template = TEMPLATES[type];
  // Séance simple (Mobilité, 24/11/2026) : ni reps en réserve, ni records, ni plateau, ni JEFFREY au
  // cochage ; poids seulement sur les exercices qui en ont besoin (engine.js).
  const light = isLightSession(type);

  // Moteur de séance (G4-C1, 05/11/2026) : construction des exercices et opérations sur les
  // séries dans packages/core/src/session/engine.js, à l'identique de ce qui vivait ici.
  const engineCtx = { training, hsrWeek };
  const makeAdded = (c) => makeAddedExercise(c, engineCtx);

  // Brouillon auto-sauvegardé (localStorage, hors DATA_KEYS — voir Règles absolues #1) :
  // capture la séance en cours dès qu'une série est cochée, pour survivre à un changement
  // d'onglet ou une fermeture de l'app (TrainTab démonte tout son état à chaque changement
  // d'onglet, ce qui effaçait la séance en cours avant ce correctif). Calculé une seule fois
  // au montage (`useState` paresseux) : ne matche que si type/date/séance éditée coïncident,
  // sinon on reconstruit normalement depuis l'historique.
  // G4-C2 (05/11/2026) : le brouillon stocké EST la séance en cours (lib/sessionDraft.js).
  const matches = (d) => !!d && d.type === type && d.date === date && (d.editingId ?? null) === (initial?.id ?? null) && Array.isArray(d.exos);
  const [savedDraft] = useState(() => {
    const d = readDraft();
    if (!matches(d)) return null;
    acknowledge(d);
    return d;
  });
  const [start, setStart] = useState(() => savedDraft?.start ?? initial?.start ?? new Date().toTimeString().slice(0, 5));
  // Durée + RPE (04/09/2026) : seuls les types marqués `withMeta` (Basket, désormais un
  // carnet d'exercices comme Upper/Lower) les capturent — sans ça, le passage de Basket en
  // "muscu" aurait fait perdre ces deux champs déjà lus par le Coach IA et "Dernières
  // séances", jusque-là propres aux séances non-muscu (voir TrainTab).
  const [duration, setDuration] = useState(() => String(savedDraft?.duration ?? initial?.duration ?? 60));
  const [rpe, setRpe] = useState(() => String(savedDraft?.rpe ?? initial?.rpe ?? 7));
  // Séance neuve : adaptée une fois aux douleurs du matin (23/12/2026, session/adaptation.js), puis
  // rangée dans le brouillon ; les refus aussi. Un brouillon repris n'est jamais réadapté.
  const [built] = useState(() => savedDraft ?? buildSession({ type, training, hsrWeek, initial, painLog, knee, basketSchedule, date }));
  const [exos, setExos] = useState(built.exos);
  const [adaptation, setAdaptation] = useState(built.adaptation ?? null);
  const [open, setOpen] = useState(0);
  const [hist, setHist] = useState(null);
  // Substitution (bibliothèque d'exercices, 01/09/2026) : index de l'exercice dont le
  // panneau "remplacer" est ouvert, ou null. Purement une affaire de CETTE séance — Upper/
  // Lower ne sont jamais modifiés, le remplacement se logue sous son propre nom.
  const [subOpen, setSubOpen] = useState(null);
  // Notes par exercice (09/11/2026) : réglages des machines, attachés au nom de l'exercice.
  const [notes, setNotes] = useState(readExoNotes);
  // Démonstration 3D ouverte (13/11/2026) : l'exercice montré, ou null.
  const [demo, setDemo] = useState(null);
  const setNote = (nom, text) => setNotes(saveExoNote(nom, text));
  // « Ajouter un exercice » (31/10/2026) : panneau ouvert et recherche.
  const [addOpen, setAddOpen] = useState(false);
  const [addQuery, setAddQuery] = useState("");

  // Séance neuve : le brouillon est écrit dès l'ouverture (avant le réglage du minuteur, qui y
  // range son état).
  useEffect(() => {
    if (!matches(readDraft())) writeDraft({ type, date, editingId: initial?.id ?? null, start, duration: Number(duration) || 0, rpe: Number(rpe) || 0, exos, ...(adaptation ? { adaptation } : {}) });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Chaque geste part du brouillon STOCKÉ (pas de l'état affiché), l'enregistre, puis l'affiche :
  // une série écrite par une autre page n'est jamais écrasée.
  const exosRef = useRef(exos);
  exosRef.current = exos;
  const currentExos = () => { const d = readDraft(); return matches(d) ? d.exos : exosRef.current; };
  const mutate = (op) => {
    const next = op(currentExos());
    const d = readDraft();
    writeDraft(matches(d) ? { ...d, exos: next }
      : { type, date, editingId: initial?.id ?? null, start, duration: Number(duration) || 0, rpe: Number(rpe) || 0, exos: next, ...(adaptation ? { adaptation } : {}) });
    setExos(next);
    return next;
  };
  // Refuser l'adaptation (23/12/2026) : `op(exos, adaptation)` → { exos, adaptation }.
  const refuse = (op) => {
    const d = readDraft();
    const next = op(currentExos(), (matches(d) ? d.adaptation : adaptation) ?? null);
    writeDraft({ ...(matches(d) ? d : { type, date, editingId: initial?.id ?? null, start, duration: Number(duration) || 0, rpe: Number(rpe) || 0 }), ...next });
    setExos(next.exos);
    setAdaptation(next.adaptation);
    setSubOpen(null);
  };
  const setStartW = (v) => { setStart(v); patchDraft({ start: v }); };
  const setDurationW = (v) => { setDuration(v); patchDraft({ duration: Number(v) || 0 }); };
  const setRpeW = (v) => { setRpe(v); patchDraft({ rpe: Number(v) || 0 }); };
  // La date peut changer en cours de séance (champ Date) : le brouillon la suit.
  const firstDate = useRef(true);
  useEffect(() => { if (firstDate.current) { firstDate.current = false; return; } patchDraft({ date }); }, [date]);
  // Écrit ailleurs (l'appli JEFFREY par le pont, en C3) : relu, affiché tel quel.
  useEffect(() => {
    const onDraft = () => {
      const d = readDraft();
      // G4-C3 : séance enregistrée ou abandonnée à la voix → le carnet se ferme.
      if (!d) { onCancel(); return; }
      if (!matches(d) || !isForeign(d)) return;
      acknowledge(d);
      setExos(d.exos); setAdaptation(d.adaptation ?? null); setStart(d.start); setDuration(String(d.duration)); setRpe(String(d.rpe));
    };
    window.addEventListener(DRAFT_EVENT, onDraft);
    return () => window.removeEventListener(DRAFT_EVENT, onDraft);
  }, [type, date, initial]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- minuteur (repos + maintien), partagé avec la barre « Séance en cours » ----
  const timer = useRestTimer();
  const [lastTimerByExo, setLastTimerByExo] = useState({});
  // Au premier affichage d'une séance neuve, le minuteur se règle sur le repos du premier
  // exercice — sauf s'il tourne déjà (on revient sur l'onglet pendant un repos).
  // G4-C3 : un repos déjà rangé dans le brouillon (lancé à la voix, app fermée) est repris tel quel.
  useEffect(() => {
    syncRestFromDraft();
    const st = restState();
    if (!readDraft()?.rest && !st.endAt && st.remaining === st.secs) restTimer.set(exos[0]?.rest ?? 120);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Les notifications système doublent le décompte JS : elles seules sont fiables
  // écran verrouillé. `openName` sert à afficher l'exercice concerné dans la notif.
  const openName = () => (open >= 0 ? exos[open]?.nom ?? "" : "");
  const recordLast = (ei, s) => setLastTimerByExo((p) => ({ ...p, [ei]: s }));
  // Changement d'exercice → minuteur réglé sur le dernier temps utilisé pour cet exercice, ou
  // son repos par défaut. Plus jamais pendant un décompte (U3, 25/10/2026) : ouvrir l'exercice
  // suivant pendant le repos coupait le minuteur ET le réveil natif.
  const openExo = (ei) => {
    const next = open === ei ? -1 : ei;
    setOpen(next);
    setSubOpen(null);
    if (next !== -1 && next !== open && !timer.running) restTimer.set(lastTimerByExo[next] ?? exos[next].rest);
  };

  // ---- mutateurs ----
  const upd = (ei, si, field, value) => mutate((p) => updateSet(p, ei, si, field, value));
  const toggle = (ei, si) => {
    const base = currentExos();
    const after = toggleSet(base, ei, si);
    mutate(() => after);
    // Record battu à l'écran → JEFFREY félicite, casque branché seulement (13/11/2026).
    // Fin d'exercice (17/11/2026) : dernière série cochée → tendance dite par JEFFREY, chaque fois que
    // l'exercice redevient complet, séance rouverte comprise (retour d'essai de Yoann). Record sur
    // cette même série : une seule phrase, dans le signal de fin d'exercice (pas de signal « record »
    // en plus, sauf si JEFFREY n'a pas encore le récepteur de fin d'exercice).
    if (!light && !base[ei].soin && !base[ei].series[si].fait) {
      const p = recordPayload({ after, ei, si, ref: refRecords[base[ei].nom], painRed, date });
      const fin = exerciseEnd({ exos: after, ei, si, ref: painRed ? null : refRecords[base[ei].nom], training, date, type, exclude: initial, painRed });
      if (fin) {
        const rec = fin.record && p && firstTime(p) ? p : null;
        signalExercise({ date, ...fin }).then((r) => { if (rec && !r?.sent && r?.raison === "jeffrey_absent") signalRecord(rec); });
        if (!fin.record && p && firstTime(p)) signalRecord(p);
      } else if (p && firstTime(p)) signalRecord(p);
    }
    // coche = fin de série → relance le minuteur sur le dernier temps utilisé pour cet exercice (fin de série uniquement, pas décoche)
    if (!base[ei].series[si].fait) {
      // Fin de repos dite par Jeffrey (31/10/2026) : la série ou l'exercice qui vient.
      restTimer.start(lastTimerByExo[ei] ?? base[ei].rest, base[ei].nom, restAnnouncement(base, ei, si));
      // Haptique (T5, 04/10/2026) : impulsion brève au cochage, natif seulement — jamais
      // bloquant, une erreur du plugin est ignorée.
      if (Capacitor.isNativePlatform()) Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
    }
  };
  const addSetTo = (ei, leg) => mutate((p) => addSet(p, ei, leg));
  // « − série » (U3, choix de Yoann) remplace le × collé à la case de validation : retire la
  // DERNIÈRE série non cochée de la jambe/liste — jamais une série déjà faite.
  const rmLastSet = (ei, leg) => mutate((p) => removeLastSet(p, ei, leg));
  // Ajout d'un exercice déjà dans l'application (31/10/2026) : prescription de sa définition
  // d'origine, ouvert tout de suite. Retrait possible tant qu'aucune série n'est cochée.
  const addExercise = (c) => {
    const item = makeAdded(c);
    const at = currentExos().length;
    mutate((p) => appendExercise(p, item));
    setOpen(at);
    setSubOpen(null);
    setAddOpen(false);
    setAddQuery("");
    if (!timer.running) restTimer.set(item.rest);
  };
  // (Nom distinct de `removeExercise` du moteur : en C1 la fonction locale s'appelait elle-même.)
  const dropExercise = (ei) => {
    mutate((p) => removeExercise(p, ei));
    setLastTimerByExo((m) => Object.fromEntries(Object.entries(m).filter(([k]) => +k !== ei).map(([k, v]) => [+k > ei ? +k - 1 : +k, v])));
    setOpen(-1);
  };
  const addGroups = useMemo(() => (addOpen ? catalogGroups({ exclude: exos.map((e) => e.nom), query: addQuery }) : []), [addOpen, addQuery, exos]);

  // T4 : RIR par exercice (0/1/2/3+ → 0/1/2/3), re-tap = désélection (optionnel, jamais imposé).
  const setRirOf = (ei, v) => mutate((p) => setRir(p, ei, v));

  // Substitue un exercice par une alternative de la bibliothèque (même groupe/mouvement,
  // donc même sollicitation tendon — voir CLAUDE.md). Le NOM/materiel/tendon/consigne
  // viennent de l'alternative choisie, mais le PROTOCOLE (mode/perLeg/opt/rest/nombre de
  // séries/cible HSR) reste celui prescrit par le gabarit : changer de machine ne doit
  // jamais changer le tempo ni le nombre de séries d'un exercice HSR. Nouvelle recherche
  // d'historique/poids par défaut sous le nouveau nom — série toutes remises à zéro (les
  // valeurs cochées de l'ancien exercice n'ont aucun sens sous le nouveau nom).
  const substitute = (ei, lib) => {
    mutate((p) => substituteExercise(p, ei, lib, engineCtx));
    setSubOpen(null);
  };

  const validate = () => {
    const final = currentExos();
    // Compte rendu dit par JEFFREY (17/11/2026), casque branché, séance rouverte comprise (sans
    // durée : seule l'heure de début est connue). Historique d'avant l'enregistrement (`training`).
    {
      const minutes = TEMPLATES[type]?.withMeta ? Number(duration) || null : initial ? null : elapsedMinutes(start, Date.now());
      // Séance simple : compte rendu réduit aux chiffres (ni record, ni tendance), comme un jour de douleur.
      signalSession({ date, type, ...sessionReport({ type, exos: final, training, exclude: initial, date, painRed: painRed || light, minutes }) });
    }
    const d = readDraft();
    const finalAdaptation = (matches(d) ? d.adaptation : adaptation) ?? null;
    store.set("trainingDraft", null);
    restTimer.stop();
    clearAppNotifications(); // 23/11/2026 : séance validée, plus aucune notification PROTOCOLE
    onSave(sessionRecord({ id: initial?.id ?? `${date}-${type}-${Date.now()}`, date, type, start, duration, rpe, exos: final, adaptation: finalAdaptation }));
  };
  const cancel = () => { store.set("trainingDraft", null); restTimer.stop(); clearAppNotifications(); onCancel(); };

  const doneCount = doneExercises(exos);
  // ---- records (V4) ----
  // Référence à battre = meilleure série de TOUT l'historique hors séance en cours (une
  // séance en modification ne doit pas être son propre record à battre). Calculée une fois
  // par exercice, pas à chaque frappe.
  const refRecords = useMemo(() => {
    const m = {};
    exos.forEach((e) => { m[e.nom] = e.soin ? null : recordToBeat(training, e.nom, initial); });
    return m;
  }, [training, initial, exos.map((e) => e.nom).join("|")]);
  // Plateau visible directement dans le carnet pendant la séance (10/09/2026, demande
  // explicite) — même calcul que Progression, pas de nouvelle logique. Une ligne discrète,
  // affichée uniquement à l'ouverture d'un exercice, comme le record.
  const plateauByExo = useMemo(() => {
    const m = {};
    exos.forEach((e) => { m[e.nom] = e.soin ? null : progressiveOverloadSuggestion(exerciseSessions(training, e.nom), e.nom); });
    return m;
  }, [training, exos.map((e) => e.nom).join("|")]);
  // Indices des séries qui battent le record au moment où elles sont cochées : la référence
  // avance au fil des séries, donc seules les vraies améliorations successives ressortent.
  const recordIdx = (e) => recordSetIndexes(e, refRecords[e.nom]);

  // Refus de l'adaptation, un exercice, un retrait ou toute la séance.
  const restoreAt = (ei) => refuse((x, a) => ({ exos: restoreExercise(x, ei), adaptation: a }));
  const restoreRemovedExo = (nom) => refuse((x, a) => restoreRemoved(x, a, nom));
  const restoreWhole = () => refuse(restoreAll);

  return {
    // Un soin se note comme une séance simple : ni reps en réserve, ni record, ni plateau (24/12/2026).
    type, training, date, initial, painRed, template, light: light || !!exos[open]?.soin,
    exos, adaptation, open, start, duration, rpe, timer, doneCount, refRecords, plateauByExo, recordIdx,
    setStartW, setDurationW, setRpeW, openExo, openName, recordLast,
    upd, toggle, addSetTo, rmLastSet, setRirOf, substitute, dropExercise,
    restoreAt, restoreRemovedExo, restoreWhole, validate, cancel,
    hist, setHist, subOpen, setSubOpen, notes, setNote, demo, setDemo,
    addOpen, setAddOpen, addQuery, setAddQuery, addGroups, addExercise,
  };
}
