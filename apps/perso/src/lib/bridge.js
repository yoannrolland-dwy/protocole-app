// Pont privé PROTOCOLE → JEFFREY, étape G1 (lecture seule, 05/11/2026). Exécuté par la page sans
// écran bridge.html (src/bridgePage.js), à la demande de l'appli JEFFREY (service lié protégé
// JeffreyBridgeService.kt). Mêmes données et mêmes calculs que l'app : loadData() + makeCoach().
// Mise en forme des faits : packages/core/src/coach/bridge.js. Contrat : jeffrey-app,
// docs/cadrage/ETAPE_G_PONT_PROTOCOLE.md, §6.
import { getSync, store } from "../store.js";
import { today } from "@rawcare/core/dateUtils";
import { computeEnergyScore } from "@rawcare/core/energy";
import { briefMissing } from "@rawcare/core/coach/brief";
import { buildReading, BRIDGE_VERSION, BRIDGE_SUBJECTS, BRIDGE_ERRORS, BRIDGE_CAPACITES } from "@rawcare/core/coach/bridge";
import { jeffreyAsk, withMemory, pendingMemoryDate, allowedSessions } from "@rawcare/core/coach/jeffrey";
import { APP_VERSION } from "../version.js";
import { loadData, briefReminders, aiFromSettings, foodContext, briefDoneFromJeffrey } from "./brief.js";
import { saveTurn } from "./conversationStore.js";
import { makeCoach } from "./coachInputs.js";
import { checkAgir, doneSummary, paramsKey } from "@rawcare/core/coach/bridgeActions";
import { searchCiqual, getCiqual } from "@rawcare/core/nutrition/ciqual";
import { applyActionStored } from "./jeffreyNotify.js";
import { afterKneeWrite, afterPainWrite } from "./santeSignal.js";
import { readDraft, writeDraft } from "./sessionDraft.js";
import { nativeRest } from "./bridgeRest.js";
import { clearAppNotifications } from "../timerNotify.js";
import { readSession, finishCheck, abandonCheck, editStartCheck, editSetCheck } from "@rawcare/core/session/voiceSession";
import { SESSION_NOW, sessionCtx, runSessionNow } from "./sessionGestures.js";
import { AGIR_KEY, AGIR_TTL_MS, pendingAgir, newJeton, keptAgir } from "./agirTokens.js";
import { byDate } from "@rawcare/core/dateUtils";
import { briefAfterKnee, briefAfterPains } from "@rawcare/core/coach/brief";
import { signsOf } from "@rawcare/core/coach/bridgePains";
import { jeffreyTurn, newId, hhmm } from "./jeffreyTurn.js";
import { dispatchBridge } from "./restoreGuard.js";
import { aiMissing, recordSpend } from "./ai.js";
import { planForDate } from "./plan.js";
import { withFreshSteps } from "@rawcare/core/healthMerge";
// Contexte permanent et carnet de bord (28/11/2026, contrat docs/suivi-jeffrey/2026-11-28-pont-contexte-carnet.md).
import { reviewFor, contextInfo, contextEditCheck, markContextSeen, readVerse } from "./coachContext.js";
import { runVerse } from "./carnetVerse.js";

/** Erreur du pont : un code court, jamais un texte technique ni une donnée. */
const fail = (code) => Object.assign(new Error(code), { bridgeCode: code });

/**
 * Données de l'app (loadData) avec les pas du jour relus à l'instant par le service du pont
 * (`freshSteps` = { date, count } ou null ; 28/11/2026). En mémoire seulement : `stepsLog` n'est
 * pas écrit, la lecture reste une lecture (restoreGuard.js) et l'app réécrit tout à sa synchro.
 */
function loadDataFresh(freshSteps) {
  const data = loadData();
  return { ...data, steps: withFreshSteps(data.steps, freshSteps, today()) };
}

// `capacites` (28/11/2026) : additif, `pont` reste 1 ; JEFFREY peut y voir ce que sait ce PROTOCOLE.
export const bridgeVersion = () => ({ pont: BRIDGE_VERSION, appli: APP_VERSION, capacites: BRIDGE_CAPACITES });

/**
 * `lire {sujet}` → { date, regles, faits, manque }. Rien n'est écrit. `args` : la question entière,
 * pour `jour` ({ date }) et `periode` ({ du, au }) (23/11/2026). `freshSteps` : pas du jour relus
 * par le service (voir loadDataFresh).
 */
export function readSubject(sujet, args = {}, { freshSteps = null } = {}) {
  // G4-C3 : la séance en cours (brouillon), pour la séance à la voix.
  if (sujet === "seance") return { date: today(), ...readSession(readDraft(), sessionCtx(Date.now())) };
  if (!BRIDGE_SUBJECTS.includes(sujet)) throw fail("inconnu");
  const data = loadDataFresh(freshSteps);
  const date = today();
  const coach = makeCoach(data);
  const note = (data.notes || []).find((n) => n.date === date)?.text || "";
  return buildReading(sujet, {
    date, heure: hhmm(),
    coach: coach.buildPrompt(note),
    nextSession: coach.nextSession(),
    energy: computeEnergyScore(date, { rhrLog: data.rhr, sleepLog: data.sleep, stepsLog: data.steps, napLog: data.naps }),
    napMinutes: (data.naps || []).find((n) => n.date === date)?.minutes ?? null,
    missing: briefMissing({ today: date, sleep: data.sleep, weight: data.weight, knee: data.knee }),
    reminders: briefReminders(),
    bilan: sujet === "bilan" ? coach.buildBilan() : null,
    // Journal alimentaire lu frais, comme le Coach (un repas ajouté à l'instant compte).
    data: { ...data, foodLog: getSync("foodLog", []), overrides: getSync("foodOverrides", {}) },
    planFor: planForDate(data.basketSchedule),
    demande: args || {},
    // 28/11/2026 : signal « contexte à revoir » (lu seulement, rien n'est écrit), SUR DEMANDE
    // (`revue: true` dans la question) : un JEFFREY qui ne connaît pas encore modifier_contexte ni
    // contexte_vu ne le reçoit pas. Jamais pendant une séance en cours, même demandé (scénario 8 :
    // PROTOCOLE sait qu'une séance est ouverte, JEFFREY non ; lib/coachContext.js, reviewFor). Le
    // contexte et ses dates (sujet contexte), les jours versés au carnet (sujet carnet).
    revue: reviewFor(args, readDraft()),
    contexte: sujet === "contexte" ? contextInfo() : null,
    verse: sujet === "carnet" ? readVerse() : null,
  });
}

/**
 * `analyse {type: point|bilan}` → { texte }. Exactement le point et le bilan de Jeffrey dans
 * PROTOCOLE : même demande (jeffreyAsk), même tour (jeffreyTurn), avec la configuration IA des
 * Réglages (Opus). Écrit dans la conversation du jour et met le carnet de bord à jour, comme
 * aujourd'hui. `transport` : relais HTTP natif de la page.
 */
export async function runAnalyse({ type, transport, freshSteps = null }) {
  if (type !== "point" && type !== "bilan") throw fail("inconnu");
  const ai = aiFromSettings();
  if (aiMissing(ai)) throw fail("ia_absente");
  const data = loadDataFresh(freshSteps);
  const coach = makeCoach(data);
  const date = today();
  const log = getSync("jeffreyLog", {});
  const entries = log[date] || [];
  let ask = type === "bilan" ? jeffreyAsk("bilan", { bilanUser: coach.buildBilan().user }) : jeffreyAsk("point");
  // Mémoire de la veille (J1.3) : versée au premier message du jour, comme dans la conversation.
  const memDate = pendingMemoryDate(log, date, getSync("jeffreyMemoryDate", null));
  if (memDate && !entries.some((e) => e.memoryFor === memDate)) ask = withMemory(ask, memDate, log[memDate]);
  const history = [...entries, { ...ask, id: newId(), at: hhmm() }];
  const note = (data.notes || []).find((n) => n.date === date)?.text || "";
  const save = ({ history: h, journal, memDate: md }) => {
    if (journal) { store.set("coachJournal", journal); if (md) store.set("jeffreyMemoryDate", md); }
    saveTurn(date, entries, h); // fusion dans la conversation du moment (audit, point 13)
  };
  let r;
  try {
    r = await jeffreyTurn({ history, mode: type, coach, ai, note, transport, foodContext });
  } catch (e) {
    if (e.partial) save(e.partial);
    throw fail("ia_echec");
  }
  save(r);
  const texte = [...r.history].reverse().find((e) => e.role === "assistant" && e.text)?.text || "";
  if (!texte) throw fail("ia_echec");
  return { texte };
}

/**
 * `verser { date, echanges }` (28/11/2026) : carnet de bord réécrit par l'IA des Réglages avec les
 * échanges d'un jour dans l'appli JEFFREY (lib/carnetVerse.js). Mêmes faits que la conversation de
 * Jeffrey dans PROTOCOLE ; rien n'est écrit dans cette conversation.
 */
function runVerseOp(args, transport) {
  return runVerse(args, {
    ai: aiFromSettings(), aiMissing, transport, recordSpend,
    coachFacts: () => {
      const data = loadData();
      const coach = makeCoach(data);
      const note = (data.notes || []).find((n) => n.date === today())?.text || "";
      return { facts: coach.buildPrompt(note).facts, allowed: allowedSessions(coach.nextSession()) };
    },
  });
}

// --- G3 : agir (05/11/2026) ---------------------------------------------------------------------
// Relecture d'abord (`verifier: true`) : rien n'est écrit, PROTOCOLE rend la phrase à relire et un
// jeton. L'écriture (`verifier: false`) exige ce jeton, pour exactement les mêmes paramètres, dans
// les 3 minutes, une seule fois ; l'action est revérifiée sur les données du moment et n'est écrite
// que si sa phrase n'a pas changé. Ainsi ce qui est écrit est toujours ce que Monsieur a entendu.
// Jetons en attente : clé `jeffreyAgir`, hors DATA_KEYS (marqueur du moment, jamais exporté) ;
// lib/agirTokens.js.

/** Réglage « brief du matin », lu par le natif ; absent (aperçu) = activé. */
const briefEnabled = () => (window.JeffreyBridgePage?.briefEnabled ? window.JeffreyBridgePage.briefEnabled() : true);

/** Données lues au moment de la demande (mêmes clés que les écrans). */
export function agirContext(now = Date.now()) {
  return {
    today: today(),
    // Les quatre douleurs (24/12/2026) : le bilan, et le brief du matin s'il reste à faire.
    painLog: getSync("painLog", []),
    brief: () => briefAfterPains({ now: new Date(now), today: today(), state: getSync("jeffreyBrief", {}) || {}, enabled: briefEnabled() }),
    weight: getSync("weightLog", []), knee: getSync("kneeLog", []), macros: getSync("macroLog", []),
    foodLog: getSync("foodLog", []), overrides: getSync("foodOverrides", {}),
    mealPins: getSync("foodMealPins", {}), mealMuted: getSync("foodMealMuted", {}),
    recipes: getSync("foodRecipes", []),
    // Modifier à la voix, lot 3 (25/11/2026) : la note d'un jour.
    notes: getSync("noteLog", []),
    ciqual: { search: (q, limit) => searchCiqual(q, { limit }), get: getCiqual },
    // G4-A : séances.
    now: new Date(), nowMs: Date.now(),
    training: getSync("trainingLog", []), draft: getSync("trainingDraft", null),
    nextSession: () => makeCoach(loadData()).nextSession(),
  };
}

/**
 * `agir { action, parametres, verifier, jeton? }`.
 * verifier: true → { ok: true, resume, jeton } ou { ok: false, raison, choix?, besoin? }.
 * verifier: false → { fait: true, resume, brief_du_jour?, signes_a_surveiller?, ouvrir? } ou { fait: false, raison }.
 * `brief_du_jour: "a_faire"` : genou noté et brief du jour à faire (voir briefAfterKnee).
 */
export async function runAgir(args, { now = Date.now(), ctx = agirContext(now) } = {}) {
  const action = args?.action;
  const parametres = args?.parametres && typeof args.parametres === "object" ? args.parametres : {};
  const key = paramsKey(action, parametres);
  // G4-C3 : gestes de séance notés tout de suite (choix de Yoann). Depuis le 12/11/2026, la
  // relecture d'un geste rend un jeton, et une écriture qui porte un `jeton` (même vide) n'est faite
  // que si ce jeton est valable et la cible du geste inchangée (lib/sessionGestures.js).
  if (SESSION_NOW.has(action)) {
    const opts = { now, write: args?.verifier === false };
    if (args && Object.prototype.hasOwnProperty.call(args, "jeton")) opts.jeton = args.jeton;
    return runSessionNow(action, parametres, opts);
  }
  // 28/11/2026 : contexte permanent du coach (lib/coachContext.js), relu avec l'avant et l'après.
  const check = action === "modifier_contexte" ? () => contextEditCheck(parametres, { now })
    : SESSION_CONFIRM.has(action) ? () => sessionConfirmCheck(action, parametres, now) : () => checkAgir(action, parametres, ctx);
  if (args?.verifier !== false) {
    const res = await check();
    if (!res.ok) return res;
    const jeton = newJeton();
    const kept = keptAgir(now);
    // `garde` : empreinte de ce qui a été relu (le texte du contexte) ; l'écriture est refusée s'il a changé.
    store.set(AGIR_KEY, Object.fromEntries([...kept, [jeton, { key, resume: res.resume, exp: now + AGIR_TTL_MS, ...(res.garde ? { garde: res.garde } : {}) }]]));
    const avantApres = res.avant !== undefined ? { avant: res.avant, apres: res.apres ?? null } : {};
    return { ok: true, resume: res.resume, ...(res.question ? { question: res.question } : {}), ...avantApres, jeton };
  }
  const pending = pendingAgir(now);
  const p = args?.jeton ? pending[args.jeton] : null;
  if (!p || p.key !== key) {
    return { fait: false, raison: "rien n'a été relu à Monsieur pour cette demande (jeton absent, périmé ou paramètres différents) : relisez-la d'abord" };
  }
  // Jeton à usage unique : retiré avant l'écriture.
  delete pending[args.jeton];
  store.set(AGIR_KEY, pending);
  const res = await check();
  if (!res.ok) return { fait: false, raison: res.raison };
  if (res.resume !== p.resume || (p.garde && res.garde !== p.garde)) return { fait: false, raison: `les données ont changé depuis la relecture ; relisez à Monsieur : ${res.resume}` };
  // `compte_rendu` (17/11/2026) : JEFFREY dit `compte_rendu.phrase` à la place de `resume`.
  if (res.apply) { res.apply(); return { fait: true, resume: res.done, ...(res.compteRendu ? { compte_rendu: res.compteRendu } : {}) }; }
  // 11/12/2026 : genou au rouge → signal de santé vers JEFFREY (lib/santeSignal.js).
  // 24/12/2026 : dos, Achille, coude à 7 ou plus → un signal par zone. `noter_douleurs` enchaîne le brief du
  // matin même sans le genou (checkPains a posé la question du reste avant) ; une correction jamais.
  const brief = res.act.kind === "douleurs" ? ctx.brief() : null;
  const change = applyActionStored(res.act, { onKnee: afterKneeWrite, onPain: (before, after) => afterPainWrite(before, after, { brief: () => brief }) });
  const out = { fait: true, resume: doneSummary(res.act, change) };
  // G4-A : séance démarrée → JEFFREY ouvre PROTOCOLE (le service ne peut pas lancer une activité
  // depuis l'arrière-plan). L'app ouvre le carnet d'elle-même (clé jeffreyStart) ; l'extra
  // open_tab l'amène simplement sur l'onglet Séance.
  if (res.act.kind === "demarrer") {
    out.ouvrir = { paquet: "com.yoannrolland.protocole", activite: "com.yoannrolland.protocole.MainActivity", extras: { open_tab: "train" } };
  }
  // Genou noté : si la règle du brief le lancerait maintenant, JEFFREY enchaîne sur le brief (même
  // app fermée). Réglage Activé / Désactivé lu par le natif ; absent (aperçu) = activé.
  // Une correction d'un autre jour (25/11/2026) ne lance pas le brief d'aujourd'hui.
  if (res.act.kind === "genou" && res.act.date === ctx.today) {
    const enabled = briefEnabled();
    const b = briefAfterKnee({ now: new Date(now), today: ctx.today, knee: getSync("kneeLog", []), state: getSync("jeffreyBrief", {}) || {}, enabled });
    if (b) out.brief_du_jour = b;
  }
  if (brief) out.brief_du_jour = brief;
  const signes = signsOf(res.act, ctx.today);
  if (signes) out.signes_a_surveiller = signes;
  return out;
}

// --- G4-C3 : la séance à la voix (05/11/2026) ----------------------------------------------------
// Règles pures : packages/core/src/session/voiceSession.js ; gestes immédiats et leur jeton :
// lib/sessionGestures.js ; ici, la fin et l'abandon de la séance (relecture et jeton ordinaires).
// Modifier à la voix, lot 1 (25/11/2026) : heure de début et séries de la séance en cours, relues
// avec l'avant et l'après ; à l'écriture, la vérification est refaite sur le brouillon du moment et
// refusée si la relecture a changé (runAgir).
const SESSION_CONFIRM = new Set(["terminer_seance", "annuler_seance", "modifier_seance", "corriger_serie"]);

/** Fin ou abandon de la séance : relecture (résumé, question), puis écriture après « oui ». */
function sessionConfirmCheck(action, p, now) {
  const d = readDraft();
  if (action === "modifier_seance" || action === "corriger_serie") {
    const r = action === "modifier_seance" ? editStartCheck(d, p, { now: new Date(now) }) : editSetCheck(d, p);
    if (!r.ok) return r;
    return {
      ok: true, resume: r.resume,
      done: action === "modifier_seance" ? `Heure de début corrigée, Monsieur.` : `Série corrigée, Monsieur.`,
      apply: () => { writeDraft(r.draft); },
    };
  }
  if (action === "terminer_seance") {
    // Compte rendu (17/11/2026) : calculé avec l'historique AVANT l'enregistrement de la séance.
    const r = finishCheck(d, p, { nowMs: now, training: getSync("trainingLog", []), knee: getSync("kneeLog", []) });
    if (!r.ok) return r;
    return {
      ok: true, resume: r.resume, question: r.question, done: `Séance ${d.type} enregistrée, Monsieur.`,
      ...(r.compteRendu ? { compteRendu: r.compteRendu } : {}),
      apply: () => {
        const log = getSync("trainingLog", []);
        const next = r.editingId ? log.map((t) => (t.id === r.editingId ? r.record : t)) : [...log, r.record];
        store.set("trainingLog", next.sort(byDate));
        store.set("trainingDraft", null);
        nativeRest(null);
        clearAppNotifications(); // 23/11/2026 : séance validée à la voix, plus aucune notification PROTOCOLE
      },
    };
  }
  const r = abandonCheck(d);
  if (!r.ok) return r;
  return {
    ok: true, resume: r.resume, question: r.question, done: `Séance ${d.type} abandonnée : rien n'a été enregistré.`,
    apply: () => { store.set("trainingDraft", null); nativeRest(null); clearAppNotifications(); },
  };
}

/**
 * Une requête du pont → { ok: true, json } ou { ok: false, erreur }. `json` : texte JSON de la
 * question ({ sujet }, { type }, { date } ou { action, parametres, verifier, jeton }). Opérations :
 * version, lire, analyse (G1), brief_fait (G2), agir (G3), contexte_vu et verser (28/11/2026).
 * `freshSteps` : pas du jour relus par le
 * service juste avant (lire et analyse seulement, null sinon ; 28/11/2026).
 */
export async function handleBridgeRequest(op, json, { transport, freshSteps = null } = {}) {
  try {
    let args = {};
    try { args = json ? JSON.parse(json) : {}; } catch { return { ok: false, erreur: "inconnu" }; }
    // Pendant une restauration (gel de store.js), une opération qui écrit rend « restauration »,
    // jamais un succès : refusée avant, résultat écarté si le gel apparaît pendant (restoreGuard.js).
    return await dispatchBridge(op, async () => {
      if (op === "version") return { ok: true, json: bridgeVersion() };
      if (op === "lire") return { ok: true, json: readSubject(args?.sujet, args, { freshSteps }) };
      if (op === "analyse") return { ok: true, json: await runAnalyse({ type: args?.type, transport, freshSteps }) };
      // G2 : JEFFREY confirme qu'il fait le brief du jour, avant de parler ou de notifier.
      if (op === "brief_fait") return { ok: true, json: briefDoneFromJeffrey(args) };
      // G3 : action relue puis écrite (voir runAgir).
      if (op === "agir") return { ok: true, json: await runAgir(args) };
      // 28/11/2026 : « non » de Monsieur à la mise à jour du contexte proposée (lib/coachContext.js).
      if (op === "contexte_vu") return { ok: true, json: markContextSeen(args) };
      // 28/11/2026 : échanges d'un jour versés au carnet de bord (lib/carnetVerse.js).
      if (op === "verser") return { ok: true, json: await runVerseOp(args, transport) };
      return { ok: false, erreur: "inconnu" };
    });
  } catch (e) {
    // Seulement un code connu : jamais un message d'erreur qui pourrait porter une donnée.
    const code = e?.bridgeCode || e?.code;
    return { ok: false, erreur: BRIDGE_ERRORS.includes(code) ? code : "interne" };
  }
}
