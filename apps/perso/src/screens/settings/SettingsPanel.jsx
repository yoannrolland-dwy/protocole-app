// Extrait d'App.jsx le 25/10/2026 (chantier U, étape U0) ; rendu v2 à l'étape 8 d'U3 via
// design/compat.jsx (mêmes primitives, valeurs v2), polices écrites en dur remontées à 12-13 px.
import { useState, useEffect } from "react";
import { Download, Upload, X, Copy } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { importData, storageUsage, STORAGE_USUAL_LIMIT_CHARS } from "../../store.js";
import { shareExport } from "../../lib/offPhoneExport.js";
import { restoreErrorText } from "../../lib/restoreMessage.js";
import { isBackupStale, daysSinceBackup } from "../../cloudBackup.js";
import { PHASES, kcalFromMacros } from "@rawcare/core/targets";
import { C, today, fmt, Card, Label, Body, Btn, inputStyle, TextInput, Stepper, Field, Pills, ScreenHeader } from "../../design/compat.jsx";
import { BasketScheduleCard } from "./BasketScheduleCard.jsx";
import { ServerBackupCard } from "./ServerBackupCard.jsx";
import { UsagePanel } from "./UsagePanel.jsx";
import { SubTabs } from "../../components/SubTabs.jsx";
import { APP_VERSION } from "../../version.js";
import { listLiteLLMModels } from "@rawcare/core/coach/claudeApi";
import { fmtCost, monthSpend } from "../../lib/ai.js";
import { widgetBackgroundStatus, requestWidgetBackground } from "../../healthSync.js";
import { say, sayStable } from "../../lib/jeffrey.js";
import { JEFFREY_PERSONA } from "@rawcare/core/coach/jeffrey";
import { briefEnabled, setBriefEnabled } from "../../lib/briefNative.js";
import { voiceSettings, saveVoiceSettings, voiceKey, saveVoiceKey, speak, stopSpeaking, setVoiceEnabled } from "../../lib/voice.js";
import { getSync } from "../../store.js";

// Brief du matin (J4.1), app native seulement (le réglage vit côté Android). Depuis le
// 01/11/2026, le brief part dans l'app quand Monsieur note son genou : plus de réveil ni d'essai.
function BriefCard() {
  const [on, setOn] = useState(true);
  useEffect(() => { briefEnabled().then(setOn); }, []);
  if (!Capacitor.isNativePlatform()) return null;
  return (
    <Card>
      <Label style={{ marginBottom: 8 }}>Jeffrey · brief du matin</Label>
      <Body style={{ fontSize: 13, color: C.dim, marginBottom: 8 }}>
        Le brief part le matin, dès que vous notez votre genou : Jeffrey relit Health Connect, puis
        l'écrit dans la conversation et en notification. S'il manque la nuit ou la pesée, il le dit.
        Sur le Bord, « Le brief tout de suite » le lance sans attendre le genou.
      </Body>
      <Pills options={[{ key: true, label: "Activé" }, { key: false, label: "Désactivé" }]} value={on}
        onChange={(v) => { setOn(v); setBriefEnabled(v); }} />
    </Card>
  );
}

// Voix de Jeffrey (29/10/2026), app native seulement : Pocket TTS sur le serveur Oracle, via
// LiteLLM. Adresse (vide = celle de LiteLLM), clé dédiée à la voix (jamais exportée), vitesse de
// lecture (le serveur produit à 1,00, le téléphone accélère sans changer la hauteur). « Tester »
// joue une phrase sans cache et affiche le délai mesuré jusqu'au premier son. Interrupteur « Voix de
// Jeffrey » (01/11/2026) : coupé, il ne parle plus nulle part (natif compris) ; serveur, clé et
// vitesse restent enregistrés pour la réactivation.
const VOICE_TEST = "Bonjour Monsieur. Votre séance est prévue à 18h30, et je me permets de vous rappeler le genou : 3/10 hier.";
function VoiceCard() {
  const [v, setV] = useState(voiceSettings);
  const [key, setKey] = useState(voiceKey);
  const [msg, setMsg] = useState("");
  const [testing, setTesting] = useState(false);
  if (!Capacitor.isNativePlatform()) return null;
  const set = (patch) => { const next = { ...v, ...patch }; setV(next); saveVoiceSettings(next); };
  const test = async () => {
    setTesting(true);
    setMsg("");
    const r = await speak(VOICE_TEST, { cache: false });
    setTesting(false);
    if (r.skipped) setMsg(say("voiceMissing"));
    else if (r.ok) setMsg(`Premier son après ${(r.firstAudioMs / 1000).toFixed(1).replace(".", ",")} s · ${r.underruns ? `${r.underruns} coupure${r.underruns > 1 ? "s" : ""}` : "aucune coupure"}.`);
    else if (!r.cancelled) setMsg(say("voiceDown"));
  };
  return (
    <Card>
      <Label style={{ marginBottom: 8 }}>Jeffrey · voix</Label>
      <Pills options={[{ key: true, label: "Activée" }, { key: false, label: "En vacances" }]} value={v.enabled}
        onChange={(on) => { setV({ ...v, enabled: on }); setTesting(false); setVoiceEnabled(on); setMsg(say(on ? "voiceOn" : "voiceOff")); }} />
      {!v.enabled && <Body style={{ fontSize: 13, color: C.text2, margin: "8px 0" }}>{sayStable("voiceOffNote")}</Body>}
      <Body style={{ fontSize: 13, color: C.dim, margin: "8px 0" }}>
        Sa voix vient du serveur, en flux : une question posée au micro reçoit sa réponse à voix
        haute dès la première phrase. Sans réseau, il répond par écrit. Le brief du matin est
        préparé en audio dès qu'il est écrit et se réécoute sans réseau.
      </Body>
      <Field label="Serveur">
        <TextInput value={v.url} onChange={(e) => set({ url: e.target.value.trim() })}
          placeholder={getSync("litellmUrl", "") || "https://…"} style={{ marginBottom: 10 }} />
      </Field>
      <Field label="Clé de la voix">
        <TextInput type="password" value={key} onChange={(e) => { setKey(e.target.value.trim()); saveVoiceKey(e.target.value.trim()); }}
          placeholder="sk-..." style={{ marginBottom: 10 }} />
      </Field>
      <Field label="Vitesse de lecture">
        <Stepper value={v.speed} set={(x) => set({ speed: Math.round(Math.min(1.6, Math.max(0.8, x)) * 100) / 100 })} step={0.05} min={0.8} max={1.6} />
      </Field>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 8, marginTop: 8 }}>
        <Btn variant="outline" disabled={testing || !v.enabled} aria-disabled={!v.enabled} onClick={test}>
          {!v.enabled ? "Tester (voix coupée)" : testing ? "Écoute…" : "Tester"}
        </Btn>
        <Btn variant="plain" disabled={!v.enabled} onClick={() => stopSpeaking()}>Arrêter</Btn>
      </div>
      {msg && <Body style={{ fontSize: 13, color: C.text2, marginTop: 8 }}>{msg}</Body>}
      <Body style={{ fontSize: 12, color: C.dim, marginTop: 8 }}>
        Voix : Pocket TTS de Kyutai, poids français sous licence CC-BY-4.0.
      </Body>
    </Card>
  );
}

const SETTINGS_TABS = [
  { key: "objectifs", label: "Objectifs" },
  { key: "jeffrey", label: "Jeffrey" },
  { key: "appareil", label: "Appareil" },
  // Consommation IA et services (14/12/2026).
  { key: "conso", label: "Conso" },
];
// Onglet ouvert retenu pendant la session (fermer puis rouvrir les Réglages y revient).
let lastSettingsTab = "objectifs";

/* ============================================================
   RÉGLAGES
   ============================================================ */
export function SettingsPanel({ apiKey, setApiKey, model, setModel,
                         aiProvider, setAiProvider, litellmUrl, setLitellmUrl, litellmKey, setLitellmKey, litellmModel, setLitellmModel, onClose, healthSync, onHealthSync,
                         coachProfile, setCoachProfile, coachJournal, setCoachJournal, jeffreyPersona, setJeffreyPersona, targets, saveTargets, buildBriefing,
                         lastAutoBackup, lastCloudBackup, lastOffPhone, onCloudBackupDone, onServerBackupChange, phase, setPhase,
                         basketSchedule, setBasketSchedule }) {
  const [sub, setSubState] = useState(lastSettingsTab);
  const setSub = (v) => { lastSettingsTab = v; setSubState(v); setMsg(""); };
  const [k, setK] = useState(apiKey);
  const [m, setM] = useState(model);
  // Accès Health Connect en arrière-plan pour le widget (28/10/2026), relu à chaque ouverture.
  const [widgetBg, setWidgetBg] = useState(null);
  useEffect(() => { widgetBackgroundStatus().then(setWidgetBg); }, []);
  const [lUrl, setLUrl] = useState(litellmUrl);
  const [lKey, setLKey] = useState(litellmKey);
  const [lModel, setLModel] = useState(litellmModel);
  const [lModels, setLModels] = useState(null);   // liste renvoyée par le serveur, null = pas chargée
  const [lMsg, setLMsg] = useState("");
  const loadModels = async () => {
    setLMsg("Chargement…");
    try {
      const ids = await listLiteLLMModels({ baseUrl: lUrl.trim(), apiKey: lKey.trim() });
      setLModels(ids); setLMsg(ids.length ? "" : "Le serveur ne liste aucun modèle.");
    } catch (e) { setLModels(null); setLMsg(say("modelsFailed", { x: e.message })); }
  };
  const [msg, setMsg] = useState("");
  const [prof, setProf] = useState(coachProfile);
  // 28/11/2026 : contexte modifié ailleurs (à la voix, par JEFFREY) pendant que les Réglages sont
  // ouverts → le champ suit, sinon quitter le champ réécrirait l'ancien texte.
  useEffect(() => { setProf(coachProfile); }, [coachProfile]);
  const [jour, setJour] = useState(coachJournal);
  const [pers, setPers] = useState(jeffreyPersona || "");
  const [persMsg, setPersMsg] = useState("");
  const [briefing, setBriefing] = useState("");   // rempli seulement si la copie auto échoue

  // navigator.clipboard existe dans la WebView Capacitor (origine sécurisée), mais peut
  // échouer selon le contexte : on affiche alors le texte pour une copie manuelle plutôt
  // que de laisser l'utilisateur devant un bouton qui n'a rien fait.
  const doBriefing = async () => {
    const txt = buildBriefing();
    try {
      await navigator.clipboard.writeText(txt);
      setBriefing("");
      setMsg(say("contextCopied"));
    } catch {
      setBriefing(txt);
      setMsg("");
    }
  };
  const doExport = async () => {
    // Écriture et partage : lib/offPhoneExport.js (partagé avec l'écran de secours, 11/11/2026).
    try {
      const { native } = await shareExport();
      onCloudBackupDone?.();
      if (native) setMsg(say("backupSent"));
    } catch (e) {
      const txt = String(e?.message || e);
      setMsg(/cancel/i.test(txt) ? say("backupCancelled") : say("backupFailed", { x: txt }));
    }
  };
  const doImport = (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      // Fichier vérifié avant toute écriture, restauration tout ou rien, puis stockage figé jusqu'au
      // rechargement (store.js, audit du 10/11/2026, point 4).
      let obj;
      try { obj = JSON.parse(reader.result); } catch { setMsg(say("invalidFile")); return; }
      try { importData(obj); setMsg(say("imported")); setTimeout(() => window.location.reload(), 800); }
      catch (err) { setMsg(restoreErrorText(err)); }
    };
    reader.readAsText(file);
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {/* Titre et bouton de fermeture : dans l'en-tête de l'app (AppHeader) depuis U3. */}

      {/* Quatre onglets depuis le 14/12/2026 (« Conso » ajouté). Trois onglets depuis le 29/10/2026 (retour de Yoann : « c'est un peu le bordel ») :
          Objectifs, Jeffrey, Appareil. Dans chaque onglet, l'ordre reste celui du 14/09/2026 (du
          plus utilisé au moins utilisé). « Objectif temporaire » reste retiré de l'écran. */}
      <SubTabs label="Réglages" tabs={SETTINGS_TABS} value={sub} onChange={setSub} />

      {sub === "objectifs" && (<>
      <BasketScheduleCard basketSchedule={basketSchedule} setBasketSchedule={setBasketSchedule} />

      <Card>
        <Label style={{ marginBottom: 8 }}>Phase</Label>
        <Pills options={Object.entries(PHASES).map(([k, v]) => ({ key: k, label: v.label }))} value={phase} onChange={setPhase} small />
        <Body style={{ marginTop: 8, fontSize: 13 }}>{PHASES[phase].msg}</Body>
      </Card>

      <Card>
        <Label style={{ marginBottom: 8 }}>Cibles macro de base</Label>
        <Body style={{ fontSize: 13, color: C.dim, marginBottom: 10 }}>
          Cibles quotidiennes, appliquées partout dans l'app.
        </Body>
        {/* Une colonne (U3 étape 8) : en deux colonnes, le champ ne faisait que 30 px entre ses −/+ de 52 px. */}
        <div style={{ display: "grid", gap: 10, marginBottom: 10 }}>
          <Field label="Protéines (g)"><Stepper value={targets.protein ?? 0} set={(v) => saveTargets({ ...targets, protein: v })} step={5} min={0} int /></Field>
          <Field label="Glucides (g)"><Stepper value={targets.carbs ?? 0} set={(v) => saveTargets({ ...targets, carbs: v })} step={5} min={0} int /></Field>
          <Field label="Lipides (g)"><Stepper value={targets.fat ?? 0} set={(v) => saveTargets({ ...targets, fat: v })} step={5} min={0} int /></Field>
          <Field label="Fibres (g)"><Stepper value={targets.fiber ?? 0} set={(v) => saveTargets({ ...targets, fiber: v })} step={1} min={0} int /></Field>
        </div>
        <Body style={{ fontSize: 12, color: C.dim, marginTop: -2, marginBottom: 8, fontFamily: C.mono }}>
          ≈ {Math.round(kcalFromMacros(targets.protein, targets.carbs, targets.fat, targets.fiber))} kcal
        </Body>
        <Body style={{ fontSize: 13, color: C.dim, marginBottom: 8 }}>
          Poids cible par phase — pilote la tuile Poids et le sous-titre de l'onglet Poids
          selon la phase active ci-dessus.
        </Body>
        {/* Empilé verticalement (07/08/2026, retour de Yoann) : 3 Stepper (chacun déjà
            −/champ/+) sur une seule ligne ne tenaient pas dans la largeur d'une Card,
            débordaient du cadre et laissaient le champ de saisie trop étroit pour taper
            dedans. Une ligne par phase, comme suggéré. */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <Field label="Sèche (kg)">
            <Stepper value={targets.weightCutTarget ?? PHASES.seche.target} set={(v) => saveTargets({ ...targets, weightCutTarget: v })} step={0.5} min={0} />
          </Field>
          <Field label="Maintenance (kg)">
            <Stepper value={targets.weightMaintenance ?? 96} set={(v) => saveTargets({ ...targets, weightMaintenance: v })} step={0.5} min={0} />
          </Field>
          <Field label="Prise (kg)">
            <Stepper value={targets.weightBulkTarget ?? PHASES.prise.target} set={(v) => saveTargets({ ...targets, weightBulkTarget: v })} step={0.5} min={0} />
          </Field>
        </div>
      </Card>

      <Card>
        <Label style={{ marginBottom: 8 }}>Cible eau de base</Label>
        <Body style={{ fontSize: 13, color: C.dim, marginBottom: 10 }}>
          Cible quotidienne hors basket. +0,5 L automatique les jours où une séance Basket est loggée.
        </Body>
        <Field label="Eau (mL)"><Stepper value={targets.water ?? 0} set={(v) => saveTargets({ ...targets, water: v })} step={100} min={0} int /></Field>
      </Card>

      </>)}

      {sub === "jeffrey" && (<>
      <BriefCard />
      <VoiceCard />

      <Card>
        <Label style={{ marginBottom: 8 }}>Jeffrey · personnalité</Label>
        <Body style={{ fontSize: 13, color: C.dim, marginBottom: 8 }}>
          Sa façon de parler. Deux règles passent toujours avant ce texte : le ton ne change jamais
          les faits, et une alerte est toujours dite clairement.
        </Body>
        <textarea rows={8} value={pers} onChange={(e) => { setPers(e.target.value); setPersMsg(""); }}
          onBlur={() => setJeffreyPersona(pers)} aria-label="Personnalité de Jeffrey"
          style={{ ...inputStyle(false), fontFamily: "inherit", fontSize: 13, fontWeight: 400, resize: "vertical", padding: "10px 12px", minHeight: 0, lineHeight: 1.45 }} />
        <Btn variant="outline" style={{ width: "100%", marginTop: 8 }}
          onClick={() => { setPers(JEFFREY_PERSONA); setJeffreyPersona(JEFFREY_PERSONA); setPersMsg(say("personaReset")); }}>
          Rétablir la personnalité d'origine
        </Btn>
        {persMsg && <Body style={{ fontSize: 13, color: C.text2, marginTop: 6 }}>{persMsg}</Body>}
      </Card>

      <Card>
        <Label style={{ marginBottom: 8 }}>Coach IA · contexte permanent</Label>
        <Body style={{ fontSize: 13, color: C.dim, marginBottom: 8 }}>
          Envoyé à chaque analyse comme une contrainte. C'est ici que vit ton objectif en cours.
        </Body>
        <textarea rows={10} value={prof} onChange={(e) => setProf(e.target.value)}
          onBlur={() => setCoachProfile(prof)}
          style={{ ...inputStyle(false), fontFamily: "inherit", fontSize: 13, fontWeight: 400, resize: "vertical", padding: "10px 12px", minHeight: 0, lineHeight: 1.45 }} />
      </Card>

      <Card>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
          <Label>Coach IA · carnet de bord</Label>
          <span style={{ fontFamily: C.mono, fontSize: 12, color: C.dim }}>{(jour || "").length} car.</span>
        </div>
        <Body style={{ fontSize: 13, color: C.dim, marginBottom: 8 }}>
          Écrit par le coach à la fin de chaque analyse : c'est sa mémoire d'une fois sur l'autre.
          Corrige-le s'il note une bêtise, vide-le pour repartir de zéro.
        </Body>
        {(jour || "").trim() ? (
          <>
            <textarea rows={8} value={jour} onChange={(e) => setJour(e.target.value)}
              onBlur={() => setCoachJournal(jour)}
              style={{ ...inputStyle(false), fontFamily: "inherit", fontSize: 13, fontWeight: 400, resize: "vertical", padding: "10px 12px", minHeight: 0, lineHeight: 1.45 }} />
            <Btn variant="danger" onClick={() => { setJour(""); setCoachJournal(""); }} style={{ marginTop: 8, width: "100%" }}>
              Vider le carnet
            </Btn>
          </>
        ) : (
          <Body style={{ fontSize: 13, color: C.muted }}>Vide — il se remplira à ta prochaine analyse.</Body>
        )}
      </Card>

      <Card>
        <Label style={{ marginBottom: 8 }}>Revue de fond dans claude.ai</Label>
        <Body style={{ fontSize: 13, color: C.dim, marginBottom: 8 }}>
          Copie tout ton contexte (profil, carnet, 14 jours de données, séries brutes) pour le coller
          dans une conversation Claude. Plus complet que l'analyse de l'app, et sans consommer de crédits API.
        </Body>
        <Btn variant="outline" onClick={doBriefing} style={{ width: "100%" }}>
          <Copy size={14} style={{ display: "inline", marginRight: 4 }} />Copier le contexte
        </Btn>
        {briefing && (
          <>
            <Body style={{ fontSize: 12, color: C.dim, marginTop: 8 }}>
              Copie automatique refusée par le système : sélectionne tout le texte ci-dessous et copie-le à la main.
            </Body>
            <textarea rows={6} readOnly value={briefing}
              style={{ ...inputStyle(false), fontFamily: C.mono, fontSize: 12, fontWeight: 400, resize: "vertical", padding: "10px 12px", minHeight: 0, marginTop: 6 }} />
          </>
        )}
      </Card>

      </>)}

      {sub === "conso" && <UsagePanel />}

      {sub === "appareil" && (<>
      {Capacitor.isNativePlatform() && (
        <Card>
          <Label style={{ marginBottom: 8 }}>Health Connect · pas, sommeil & macros</Label>
          <Body style={{ fontSize: 12, color: C.text2, marginBottom: 10 }}>
            {healthSync.status === "running" && sayStable("hcRunning")}
            {healthSync.status === "ok" && sayStable("hcOk", { t: new Date(healthSync.at).toLocaleTimeString("fr-FR") })}
            {healthSync.status === "unavailable" && sayStable("hcUnavailable")}
            {healthSync.status === "denied" && sayStable("hcDenied")}
            {healthSync.status === "error" && sayStable("hcError", { x: healthSync.message })}
            {healthSync.status === "idle" && sayStable("hcIdle")}
          </Body>
          <Btn variant="outline" onClick={onHealthSync} style={{ width: "100%" }} disabled={healthSync.status === "running"}>
            Synchroniser maintenant
          </Btn>
          <Body style={{ fontSize: 12, color: C.dim, marginTop: 8 }}>
            Synchronise automatiquement au lancement et à chaque retour au premier plan. Écrase toujours la valeur locale du jour concerné.
          </Body>
          {/* Widget (28/10/2026) : sans cet accès, le widget ne change que quand l'app tourne. */}
          {widgetBg?.supported && (
            <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${C.border}` }}>
              <Label style={{ marginBottom: 6 }}>Widget · pas en arrière-plan</Label>
              {widgetBg.granted ? (
                <Body style={{ fontSize: 13, color: C.text2 }}>
                  Activé : le widget relit tes pas toutes les 30 min environ, sans ouvrir l'app.
                </Body>
              ) : (
                <>
                  <Body style={{ fontSize: 13, color: C.text2, marginBottom: 10 }}>
                    Pour que le widget mette à jour tes pas tout seul (toutes les 30 min environ), autorise l'accès en arrière-plan dans Health Connect.
                  </Body>
                  <Btn variant="primary" style={{ width: "100%" }}
                    onClick={async () => { await requestWidgetBackground(); setWidgetBg(await widgetBackgroundStatus()); }}>
                    Autoriser l'accès en arrière-plan
                  </Btn>
                </>
              )}
            </div>
          )}
        </Card>
      )}

      {/* Fournisseur IA (26/10/2026) : Anthropic direct ou serveur LiteLLM. Le modèle choisi sert
          à toute l'IA de l'app (Coach, Bilan, Carte resto, Photo d'un plat). */}
      <Card>
        <Label style={{ marginBottom: 8 }}>IA · fournisseur et modèle</Label>
        <Pills options={[{ key: "anthropic", label: "Anthropic direct" }, { key: "litellm", label: "LiteLLM" }]}
          value={aiProvider} onChange={(v) => { setAiProvider(v); setMsg(""); }} small />
        <Body style={{ fontSize: 13, color: C.text2, marginTop: 8 }}>
          Dépensé ce mois-ci : <span style={{ fontFamily: C.mono, color: C.accent }}>{fmtCost(monthSpend())}</span> (Jeffrey, Carte resto, Photo d'un plat, depuis le 29/10/2026).
        </Body>
        <div style={{ height: 12 }} />
        {aiProvider === "litellm" ? (
          <>
            <Label style={{ marginBottom: 6 }}>Adresse du serveur</Label>
            <TextInput type="url" inputMode="url" value={lUrl} onChange={(e) => setLUrl(e.target.value)} placeholder="https://…" style={{ marginBottom: 10 }} />
            <Label style={{ marginBottom: 6 }}>Clé LiteLLM</Label>
            <TextInput type="password" value={lKey} onChange={(e) => setLKey(e.target.value)} placeholder="sk-..." style={{ marginBottom: 10 }} />
            <Label style={{ marginBottom: 6 }}>Modèle</Label>
            <TextInput value={lModel} onChange={(e) => setLModel(e.target.value)} placeholder="anthropic/claude-sonnet-5-5" style={{ marginBottom: 8 }} />
            <Btn variant="plain" onClick={loadModels} disabled={!lUrl.trim() || !lKey.trim()} style={{ width: "100%", marginBottom: 8 }}>
              Charger les modèles du serveur
            </Btn>
            {lMsg && <Body style={{ fontSize: 13, color: C.text2, marginBottom: 8 }}>{lMsg}</Body>}
            {lModels?.length > 0 && (
              <div role="group" aria-label="Modèles du serveur" style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
                {lModels.map((id) => (
                  <button key={id} type="button" className="p-tap p-chip" aria-pressed={lModel === id} onClick={() => setLModel(id)}>{id}</button>
                ))}
              </div>
            )}
            <Btn variant="primary" onClick={() => { setLitellmUrl(lUrl.trim()); setLitellmKey(lKey.trim()); setLitellmModel(lModel.trim()); setMsg(say("settingsSaved")); }} style={{ width: "100%" }}>
              Enregistrer
            </Btn>
            <Body style={{ fontSize: 12, color: C.dim, marginTop: 8 }}>
              Clé stockée uniquement sur cet appareil, envoyée à ton serveur LiteLLM. La lecture d'un lien dans Carte resto n'existe qu'avec un modèle Claude.
            </Body>
          </>
        ) : (
          <>
            <Label style={{ marginBottom: 6 }}>Clé API Anthropic</Label>
            <TextInput type="password" value={k} onChange={(e) => setK(e.target.value)} placeholder="sk-ant-..." style={{ marginBottom: 10 }} />
            <Label style={{ marginBottom: 6 }}>Modèle</Label>
            <TextInput value={m} onChange={(e) => setM(e.target.value)} placeholder="claude-sonnet-5-5" style={{ marginBottom: 12 }} />
            <Btn variant="primary" onClick={() => { setApiKey(k.trim()); setModel(m.trim() || "claude-sonnet-5-5"); setMsg(say("settingsSaved")); }} style={{ width: "100%" }}>
              Enregistrer
            </Btn>
            <Body style={{ fontSize: 12, color: C.dim, marginTop: 8 }}>
              Clé stockée uniquement sur cet appareil, envoyée directement à l'API Anthropic. Chaque analyse consomme des crédits.
            </Body>
          </>
        )}
      </Card>

      <ServerBackupCard onChange={onServerBackupChange} />

      <Card>
        <Label style={{ marginBottom: 8 }}>Sauvegarde des données</Label>
        {/* Bandeau d'alerte : c'est lui, pas le bouton, qui fait que la sauvegarde a lieu. Une copie
            sur le serveur (02/11/2026) compte comme une sauvegarde hors du téléphone. */}
        {isBackupStale(lastOffPhone ?? lastCloudBackup) && (
          <div style={{
            background: C.dangerBg, border: `1.5px solid ${C.danger}`, borderRadius: 8,
            padding: "9px 11px", marginBottom: 10,
          }}>
            <div style={{ fontSize: 13, color: C.danger, fontWeight: 800, textTransform: "uppercase", letterSpacing: 0.5 }}>
              ⚠ Sauvegarde hors du téléphone
            </div>
            <Body style={{ color: C.dangerText, fontSize: 13, marginTop: 3 }}>
              {(lastOffPhone ?? lastCloudBackup)
                ? `Dernière il y a ${daysSinceBackup(lastOffPhone ?? lastCloudBackup)} jours (${fmt(lastOffPhone ?? lastCloudBackup)}).`
                : "Jamais faite."} Perdre ou casser le téléphone effacerait tout l'historique.
            </Body>
          </div>
        )}
        <Btn variant="primary" onClick={doExport} style={{ width: "100%" }}>
          <Download size={14} style={{ display: "inline", marginRight: 4 }} />Sauvegarder hors du téléphone
        </Btn>
        <Body style={{ fontSize: 12, color: C.dim, marginTop: 8 }}>
          {Capacitor.isNativePlatform()
            ? "Ouvre le partage Android : envoie le fichier vers Drive, un mail ou Fichiers. Rappel automatique au bout d'une semaine sans sauvegarde."
            : "Télécharge le fichier JSON complet. Vider les données du navigateur effacerait l'app."}
          {lastCloudBackup && !isBackupStale(lastCloudBackup) ? ` Dernière : ${fmt(lastCloudBackup)}.` : ""}
        </Body>
        <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px solid ${C.divider}` }}>
          <label>
            <span style={{
              display: "block", textAlign: "center", background: C.card, color: C.accent,
              border: `1.5px solid ${C.accent}`, borderRadius: 8, padding: "9px 12px",
              fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: 0.5, cursor: "pointer",
            }}><Upload size={14} style={{ display: "inline", marginRight: 4 }} />Restaurer un fichier</span>
            <input type="file" accept="application/json" onChange={doImport} style={{ display: "none" }} />
          </label>
        </div>
        <StorageUsageLine />
        {Capacitor.isNativePlatform() && (
          <Body style={{ fontSize: 12, color: C.dim, marginTop: 8 }}>
            Sauvegarde auto locale (dossier Documents/Protocole) : {lastAutoBackup ? `dernière le ${fmt(lastAutoBackup)}` : "pas encore faite"}.
            Ne remplace pas celle ci-dessus : elle reste sur le téléphone, donc elle disparaît avec lui.
          </Body>
        )}
      </Card>

      </>)}

      {msg && <Body style={{ color: C.accent, fontSize: 12 }}>{msg}</Body>}
      <Body style={{ fontSize: 12, color: C.dim, textAlign: "center", fontFamily: C.mono }}>Protocole v{APP_VERSION}</Body>
    </div>
  );
}

// Place occupée par les données de l'app (audit du 10/11/2026, point 3). Le plafond n'a pas été
// mesuré sur ce téléphone : 5 millions de caractères est la valeur habituelle d'une WebView.
const USAGE_LABELS = { foodLog: "journal alimentaire", jeffreyLog: "conversations de Jeffrey", trainingLog: "séances" };
const millions = (n) => (n / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: 2 });
// 0,92 million ; 2,4 millions ; sous 100 000 : en milliers (« 0 million » ne dit rien).
const fmtChars = (n) => (n >= 1e5 ? `${millions(n)} ${n >= 2e6 ? "millions" : "million"}` : (Math.round(n / 1000) <= 1 ? "1 millier" : `${Math.round(n / 1000)} milliers`));
function StorageUsageLine() {
  const [u] = useState(() => storageUsage(3));
  const pct = Math.round((u.chars / STORAGE_USUAL_LIMIT_CHARS) * 100);
  return (
    <Body style={{ fontSize: 12, color: pct >= 80 ? C.danger : C.dim, marginTop: 8 }}>
      Place occupée : {fmtChars(u.chars)} de caractères, environ {pct} % du plafond habituel d'une WebView
      ({millions(STORAGE_USUAL_LIMIT_CHARS)} millions, non mesuré sur ce téléphone).
      {u.top.length ? ` Plus gros : ${u.top.map((x) => `${USAGE_LABELS[x.key] || x.key} ${fmtChars(x.chars)}`).join(", ")}.` : ""}
    </Body>
  );
}
