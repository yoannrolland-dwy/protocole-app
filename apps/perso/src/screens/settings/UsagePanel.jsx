// Réglages › Conso (14/12/2026) : consommation IA et services de PROTOCOLE. Calcul pur dans
// packages/core/src/aiUsage.js ; compteur par requête branché dans claudeApi.js (lib/aiUsage.js).
// Usage observé, coût estimé au tarif API et montant facturé restent séparés ; une valeur absente
// s'écrit « inconnu ». Aucune clé ni adresse n'est affichée, seulement leur présence.
import { useEffect, useMemo, useState } from "react";
import { summarizeUsage, sumRows, parisDay } from "@rawcare/core/aiUsage";
import { C, Card, Label, Body, Pills, Btn, TextInput } from "../../design/compat.jsx";
import { getSync } from "../../store.js";
import { buildUsageDemo } from "../../lib/usageDemo.js";
import { usageKey, usageCache, usageStale, cachedServerUsage, fetchServerUsage, saveUsageKey, removeUsageKey } from "../../lib/usageServer.js";
import { backupRequest } from "../../lib/backupNative.js";
import { fmtCost, monthSpend } from "../../lib/ai.js";

const nf = (x, d = 0) => (x == null ? "inconnu" : x.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d }));
const num = (x) => (x == null ? "inconnu" : Number.isInteger(x) ? nf(x) : nf(x, 1));
const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
const kTok = (x) => (x == null ? "inconnu" : x >= 1e6 ? `${nf(x / 1e6, 2)} M` : x >= 1e3 ? `${nf(x / 1e3, 1)} k` : nf(x));
const usd = (cents) => (cents == null ? "inconnu" : `${nf(cents / 100, cents < 100 ? 3 : 2)} $`);
// Pluriel français : 0 et 1 au singulier (« 0 erreur », « 1 requête »).
const pl = (n, w) => (n > 1 ? `${w}s` : w);
const dm = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : "?");
const longDay = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" });

const FEATURE = {
  jeffrey: "Conversation avec Jeffrey", brief: "Brief du matin", point: "« Faites-moi le point »", bilan: "Bilan 3 mois",
  memoire: "Versement au carnet (demandé par JEFFREY)", photo: "Photo d'un plat", resto: "Carte resto",
  voix: "Voix de Jeffrey", serveur: "Texte vu par le serveur", autre: "Autre",
};
const KIND = { texte: "texte", image: "image", web: "lecture web", voix: "voix" };
const PROVIDER = { litellm: "LiteLLM", anthropic: "Anthropic direct", inconnu: "fournisseur inconnu" };

const Mono = ({ children, color = C.text }) => <span style={{ fontFamily: C.mono, color, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{children}</span>;
const Line = ({ label, children }) => (
  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14, color: C.text2, padding: "3px 0" }}>
    <span>{label}</span><span style={{ textAlign: "right" }}>{children}</span>
  </div>
);
const Note = ({ children }) => <Body style={{ fontSize: 13, color: C.dim, marginTop: 8 }}>{children}</Body>;

/** « 5 mesurés, 1 reconstitué, 1 indisponible » d'après les comptes de jours. */
function coverText(counts) {
  const s = (n) => (n > 1 ? "s" : "");
  const parts = [];
  if (counts.serveur) parts.push(`${counts.serveur} vu${s(counts.serveur)} par le serveur`);
  if (counts.mesure) parts.push(`${counts.mesure} mesuré${s(counts.mesure)}`);
  if (counts.partiel) parts.push(`${counts.partiel} reconstitué${s(counts.partiel)} (partiel)`);
  if (counts.indispo) parts.push(`${counts.indispo} indisponible${s(counts.indispo)}`);
  return parts.join(", ") || "aucun jour";
}

/**
 * Voix d'une période (vue par le serveur seulement) : « 12 » si tous les jours sont couverts, sinon
 * le détail des jours couverts, observés et indisponibles ; jamais 0 pour un jour sans observation.
 */
function voiceDays(v, days) {
  const s = (n) => (n > 1 ? "s" : "");
  if (v.covered === days) return "";
  const parts = [];
  if (v.covered) parts.push(`${v.covered} j couvert${s(v.covered)}`);
  if (v.observed) parts.push(`${v.observed} j observé${s(v.observed)}`);
  const rest = days - v.covered - v.observed;
  if (rest > 0) parts.push(`${rest} indisponible${s(rest)}`);
  return ` (${parts.join(", ")})`;
}
/**
 * Texte vu par le serveur hors de sa couverture (16/12/2026) : « Serveur · 3 requêtes observées
 * (2 j observés, 1 indisponible) ». Jamais additionné : le téléphone reste le chiffre retenu ces
 * jours-là. "" quand toute la période est couverte ; « Serveur · indisponible » sans aucune ligne.
 */
function serverTextLine(t) {
  if (!t || !t.outside) return "";
  const s = (n) => (n > 1 ? "s" : "");
  if (!t.observed) return "Serveur · indisponible";
  const parts = [`${t.observed} j observé${s(t.observed)}`];
  if (t.indispo) parts.push(`${t.indispo} indisponible${s(t.indispo)}`);
  if (t.todayPartial) parts.push("aujourd'hui partiel");
  return `Serveur · ${nf(t.totals.n)} ${pl(t.totals.n, "requête")} ${pl(t.totals.n, "observée")} (${parts.join(", ")})`;
}

const voiceSeenAt = (v) => v.covered > 0 || v.observed > 0;
const voiceText = (v, days) => (voiceSeenAt(v) ? `voix ${nf(v.totals.n)}${voiceDays(v, days)}` : "voix : indisponible");

/** Coût estimé d'un total : connu, partiel (« + ? ») ou inconnu. */
function costText(t) {
  if (!t || !t.n) return "0 $";
  if (!t.centsN) return "inconnu";
  return t.centsMissing ? `${usd(t.cents)} + ?` : usd(t.cents);
}

/** Requêtes reconstituées (`rec`) : réussite, erreurs, reprises et jetons inconnus pour elles. */
function Totals({ t }) {
  const none = t.n > 0 && t.rec === t.n;
  const u = (x) => (none ? "inconnu" : num(x));
  return (<>
    <Line label="Requêtes"><Mono>{num(t.n)}</Mono>{t.rec > 0 && !none ? <span style={{ color: C.dim }}> dont {num(t.rec)} reconstituées</span> : null}</Line>
    <Line label={t.rec > 0 && !none ? "Réussies · erreurs (mesurées)" : "Réussies · erreurs"}><Mono>{u(t.ok)} · {u(t.err)}</Mono></Line>
    <Line label="Reprises · relances"><Mono>{u(t.rep)} · {u(t.rel)}</Mono></Line>
    {t.net > 0 && <Line label="Sans réponse (hors ligne)"><Mono>{num(t.net)}</Mono></Line>}
    <Line label="Jetons entrée · sortie"><Mono>{t.tokN ? `${kTok(t.tin)} · ${kTok(t.tout)}${t.tokMissing ? " + ?" : ""}` : t.n ? "inconnu" : "0 · 0"}</Mono></Line>
    <Line label="Coût estimé (tarif API)"><Mono>{costText(t)}</Mono></Line>
  </>);
}

const when = (iso) => {
  const d = new Date(iso);
  return `${d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", timeZone: "Europe/Paris" })} à ${d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })}`;
};

/**
 * Relevé du serveur LiteLLM (16/12/2026) : jeton de consultation (jamais affiché ni exporté),
 * date du relevé gardé, dernier échec. Logique dans lib/usageServer.js.
 */
function ServerUsageCard({ hasKey, busy, onSave, onRefresh, onRemove }) {
  const [key, setKey] = useState("");
  const cache = usageCache();
  const failedLast = cache.errorAt && (!cache.at || cache.errorAt > cache.at);
  return (
    <Card>
      <Label style={{ marginBottom: 6 }}>Relevé du serveur LiteLLM</Label>
      <Body style={{ fontSize: 13, color: C.text2, marginBottom: 8 }}>
        {!hasKey ? "Sans jeton de consultation, les chiffres viennent du seul téléphone. Le jeton se demande à Codex ; il n'est jamais affiché ni exporté."
          : cache.at ? `Relevé récupéré le ${when(cache.at)}. Le serveur prépare un nouveau relevé chaque matin à 6 h.`
            : busy ? "Demande du relevé en cours…" : "Pas encore de relevé reçu."}
        {hasKey && failedLast && <span style={{ color: C.warn }}>{` Dernier essai le ${when(cache.errorAt)} : ${cache.error}.${cache.at ? " Le relevé affiché reste le précédent." : " Les chiffres viennent du seul téléphone."}`}</span>}
      </Body>
      <Label style={{ marginBottom: 6 }}>{hasKey ? "Jeton de consultation · posé" : "Jeton de consultation"}</Label>
      <TextInput type="password" value={key} onChange={(e) => setKey(e.target.value)}
        placeholder={hasKey ? "Laisser vide pour le garder" : "Collez le jeton ici"} style={{ marginBottom: 10 }} />
      <Btn variant="primary" disabled={busy || !key.trim()} onClick={() => { onSave(key); setKey(""); }} style={{ width: "100%" }}>Enregistrer</Btn>
      {hasKey && (
        <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
          <Btn variant="outline" disabled={busy} onClick={onRefresh} style={{ width: "100%" }}>{busy ? "Demande en cours…" : "Actualiser le relevé"}</Btn>
          <Btn variant="plain" disabled={busy} onClick={onRemove} style={{ width: "100%" }}>Retirer le jeton</Btn>
        </div>
      )}
    </Card>
  );
}

export function UsagePanel() {
  const [mode, setMode] = useState("reel");
  const demo = mode === "demo";
  const [hasUsageKey, setHasUsageKey] = useState(() => !!usageKey());
  const [fetching, setFetching] = useState(false);
  const [tick, setTick] = useState(0); // relevé gardé changé : recalculer
  const refreshServer = async () => {
    setFetching(true);
    await fetchServerUsage(backupRequest);
    setFetching(false);
    setTick((t) => t + 1);
  };
  // À l'ouverture : redemander le relevé s'il manque ou date de plus d'une heure.
  useEffect(() => { if (usageStale()) refreshServer(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const sum = useMemo(() => {
    const now = new Date();
    if (demo) return summarizeUsage({ ...buildUsageDemo(now), now });
    return summarizeUsage({ local: getSync("aiUsage", null), jeffreyLog: getSync("jeffreyLog", {}), server: cachedServerUsage(), now });
  }, [demo, tick]);

  const provider = getSync("aiProvider", "anthropic") === "litellm" ? "litellm" : "anthropic";
  const textModel = provider === "litellm" ? getSync("litellmModel", "") : getSync("model", "claude-sonnet-5-5");
  const avg = sum.average;
  const liteRoutes = sum.byRoute.filter((r) => r.sample.provider === "litellm");
  const directRoutes = sum.byRoute.filter((r) => r.sample.provider !== "litellm");
  const direct = { ...sumRows(directRoutes), deduced: directRoutes.some((r) => r.deduced) };
  const serverDays = sum.weeks.flatMap((w) => w.views).filter((v) => v.status === "serveur");
  const control = serverDays.length ? {
    phone: serverDays.reduce((a, v) => a + (v.control || 0), 0),
    server: serverDays.reduce((a, v) => a + v.rows.filter((r) => r.provider === "litellm" && r.kind !== "voix").reduce((b, r) => b + r.n, 0), 0),
  } : null;
  const voiceRoute = liteRoutes.find((r) => r.sample.kind === "voix");
  const seen = sum.voiceSeen;
  const texteRange = sum.server?.ranges?.texte || null;
  const voixRange = sum.server?.ranges?.voix || null;
  const observedList = seen.observedDays.map(dm).join(", ");

  return (<>
    <Card>
      <Label style={{ marginBottom: 8 }}>Consommation IA et services</Label>
      <Pills options={[{ key: "reel", label: "Mes chiffres" }, { key: "demo", label: "Démonstration" }]} value={mode} onChange={setMode} small />
      {demo && (
        <div role="note" style={{ marginTop: 10, padding: "8px 10px", border: `1.5px solid ${C.warn}`, borderRadius: 8, color: C.warn, fontSize: 14, fontWeight: 700 }}>
          DÉMONSTRATION : chiffres inventés, rien n'est lu sur le téléphone ni sur le serveur.
        </div>
      )}
      <Body style={{ fontSize: 13, color: C.text2, marginTop: 10 }}>
        Période couverte (heure de Paris) :{" "}
        {sum.measuredFrom ? <>compteur du téléphone depuis le <Mono>{dm(sum.measuredFrom)}</Mono></> : "compteur du téléphone pas encore démarré"}
        {sum.reconstructedFrom && <>, Jeffrey reconstitué (partiel) à partir du <Mono>{dm(sum.reconstructedFrom)}</Mono></>}
        {!sum.server ? (demo || hasUsageKey ? ", relevé du serveur LiteLLM pas encore reçu" : ", serveur LiteLLM non lu (pas de jeton)") : (<>
          , serveur LiteLLM{sum.server.generatedAt ? <> (relevé daté du <Mono>{dm(parisDay(new Date(sum.server.generatedAt)))}</Mono>)</> : null} :{" "}
          {texteRange ? <>texte du <Mono>{dm(texteRange.from)}</Mono> au <Mono>{dm(texteRange.to || sum.today)}</Mono></> : "texte non couvert (compté par le téléphone)"},{" "}
          {voixRange ? <>voix du <Mono>{dm(voixRange.from)}</Mono> au <Mono>{dm(voixRange.to || sum.today)}</Mono></>
            : sum.server.observed?.voix?.length ? "voix observée certains jours seulement" : "voix indisponible"}
        </>)}.
      </Body>
      {/* Compteur du mois (`aiSpend`), venu de Réglages › Appareil le 23/12/2026 : un seul endroit pour la dépense. */}
      {!demo && (
        <div style={{ marginTop: 10, paddingTop: 8, borderTop: `1px solid ${C.border}` }}>
          <Line label="Dépensé ce mois-ci"><Mono color={C.accent}>{fmtCost(monthSpend())}</Mono></Line>
          <div style={{ fontSize: 13, color: C.dim }}>Coût calculé par le téléphone à chaque appel : photo d'un plat, carte resto, analyses et carnet demandés par JEFFREY. Remis à zéro chaque mois.</div>
        </div>
      )}
    </Card>

    <Card accentLeft>
      <Label style={{ marginBottom: 6 }}>Moyenne par semaine · 4 dernières semaines complètes</Label>
      <Body style={{ fontSize: 13, color: C.dim, marginBottom: 8 }}>Du lundi <Mono>{dm(sum.window.from)}</Mono> au dimanche <Mono>{dm(sum.window.to)}</Mono>.</Body>
      {avg ? (<>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 6 }}>
          <span style={{ fontFamily: C.mono, fontSize: 34, fontWeight: 700, color: C.accent }}>{num(r1(avg.n))}</span>
          <span style={{ fontSize: 14, color: C.text2 }}>requêtes aux modèles / semaine</span>
        </div>
        <Line label="Réussies · erreurs"><Mono>{num(r1(avg.ok))} · {num(r1(avg.err))}</Mono></Line>
        <Line label="Reprises · relances"><Mono>{num(r1(avg.rep))} · {num(r1(avg.rel))}</Mono></Line>
        {avg.net > 0 && <Line label="Sans réponse (hors ligne)"><Mono>{num(r1(avg.net))}</Mono></Line>}
        <Line label="Jetons entrée · sortie"><Mono>{avg.tin == null ? "inconnu" : `${kTok(avg.tin)} · ${kTok(avg.tout)}${avg.tokPartial ? " + ?" : ""}`}</Mono></Line>
        <div style={{ marginTop: 10, paddingTop: 8, borderTop: `1px solid ${C.border}` }}>
          <Line label="Usage observé"><Mono>{num(r1(avg.n))} req.</Mono></Line>
          <Line label="Coût estimé au tarif API"><Mono>{avg.cents == null ? "inconnu" : `${usd(avg.cents)}${avg.centsPartial ? " + ?" : ""}`}</Mono></Line>
          <Line label="Montant réellement facturé"><Mono>inconnu</Mono></Line>
        </div>
        <Note>Calculée sur {avg.covered} jour{avg.covered > 1 ? "s" : ""} couvert{avg.covered > 1 ? "s" : ""} sur 28 ({coverText(avg.counts)}), ramenés à 7 jours. « + ? » : une partie du coût ou des jetons est inconnue, jamais comptée pour 0.{avg.counts.partiel > 0 && (avg.exactDays ? ` Réussites, erreurs, reprises et jetons : moyennés sur les ${avg.exactDays} jours mesurés seulement (la reconstitution ne les connaît pas).` : " Réussites, erreurs, reprises et jetons : inconnus (jours seulement reconstitués).")} « Sans réponse » : tentative restée sans aucune réponse (hors ligne), comptée à part. Annulations : l'app n'en fait pas.</Note>
      </>) : (
        <Body style={{ fontSize: 14, color: C.text2 }}>Indisponible : aucun jour de ces 4 semaines n'est couvert. Le compteur démarre avec cette version ; la moyenne se remplira semaine après semaine.</Body>
      )}
      {/* Voix : vue par le serveur seulement, montrée même quand la moyenne du texte est indisponible. */}
      <div style={{ marginTop: 8, paddingTop: 8, borderTop: `1px solid ${C.border}` }}>
        <Line label="Voix de Jeffrey">{sum.voiceAverage
          ? <><Mono>{num(r1(sum.voiceAverage.n))}</Mono> phrases{sum.voiceAverage.chars != null && <> · <Mono>{nf(sum.voiceAverage.chars)}</Mono> caractères</>} / semaine</>
          : seen.observed ? "moyenne inconnue" : sum.server ? "indisponible" : "non mesurée"}</Line>
        {sum.voiceAverage && <div style={{ fontSize: 13, color: C.dim }}>Sur {sum.voiceAverage.covered} jour{sum.voiceAverage.covered > 1 ? "s" : ""} couvert{sum.voiceAverage.covered > 1 ? "s" : ""} par le serveur, ramenés à 7 jours.</div>}
        {seen.observed > 0 && <div style={{ fontSize: 13, color: C.dim }}>
          {sum.voiceAverage ? "En plus, hors des jours couverts : " : "Relevé partiel du serveur : "}
          <Mono>{num(seen.observedN)}</Mono> phrases observées sur {seen.observed} jour{seen.observed > 1 ? "s" : ""} (<Mono>{observedList}</Mono>) depuis le <Mono>{dm(sum.detail.from)}</Mono>. Les autres jours sont indisponibles, pas à 0 ; aucune moyenne n'est tirée de ces seuls jours.
        </div>}
      </div>
    </Card>

    <Card>
      <Label style={{ marginBottom: 8 }}>Détail par semaine</Label>
      {sum.weeks.map((w) => (
        <div key={w.start} style={{ padding: "6px 0", borderTop: `1px solid ${C.borderDim}` }}>
          <Line label={<>Du <Mono>{dm(w.start)}</Mono> au <Mono>{dm(w.end)}</Mono></>}>
            {w.covered ? <><Mono>{num(w.totals.n)}</Mono> req. · <Mono>{costText(w.totals)}</Mono></> : <span style={{ color: C.dim }}>indisponible</span>}
          </Line>
          <div style={{ fontSize: 13, color: C.dim }}>{coverText(w.counts)}{w.totals.err ? ` · ${w.totals.err} erreur${w.totals.err > 1 ? "s" : ""}` : ""}{sum.server ? ` · ${voiceText(w.voice, 7)}` : ""}</div>
          {serverTextLine(w.serverText) && <div style={{ fontSize: 13, color: C.dim }}>{serverTextLine(w.serverText)}</div>}
        </div>
      ))}
    </Card>

    <Card>
      <Label style={{ marginBottom: 6 }}>7 derniers jours</Label>
      <Body style={{ fontSize: 13, color: C.dim, marginBottom: 6 }}>Du <Mono>{dm(sum.last7.from)}</Mono> à aujourd'hui compris · {coverText(sum.last7.counts)}. Aujourd'hui est en cours : partiel.</Body>
      {sum.last7.covered ? <Totals t={sum.last7.totals} /> : <Body style={{ fontSize: 14, color: C.text2 }}>Indisponible.</Body>}
      {serverTextLine(sum.last7.serverText) && <Note>{serverTextLine(sum.last7.serverText)} : hors de la plage couverte par le serveur, montré pour comparer ; les totaux ci-dessus restent ceux du téléphone.</Note>}
      <Line label="Voix de Jeffrey">{!sum.server ? "non mesurée" : voiceSeenAt(sum.last7.voice) ? `${nf(sum.last7.voice.totals.n)} phrases${voiceDays(sum.last7.voice, 7)}` : "indisponible"}</Line>
    </Card>

    <Card>
      <Label style={{ marginBottom: 6 }}>Jour le plus chargé</Label>
      {sum.peak ? (
        <Body style={{ fontSize: 15, color: C.text }}>
          {longDay(sum.peak.day).replace(/^./, (c) => c.toUpperCase())} : <Mono color={C.accent}>{num(sum.peak.n)}</Mono> {pl(sum.peak.n, "requête")} aux modèles
          {sum.peak.voix ? <span style={{ color: C.text2 }}> (et <Mono>{num(sum.peak.voix)}</Mono> phrases de voix{sum.peak.voixStatus === "observe" ? " observées" : ""})</span> : null}
          {sum.peak.status === "partiel" && <span style={{ color: C.dim }}> (reconstitué, partiel)</span>}
        </Body>
      ) : <Body style={{ fontSize: 14, color: C.text2 }}>Aucune requête sur la période couverte.</Body>}
    </Card>

    <Card>
      <Label style={{ marginBottom: 6 }}>LiteLLM · PROTOCOLE</Label>
      <Body style={{ fontSize: 13, color: C.text2, marginBottom: 8 }}>
        Réglage actuel du texte : <b>{PROVIDER[provider]}</b>{textModel ? <>, modèle <Mono>{textModel}</Mono></> : ", modèle non choisi"}.
        La voix de Jeffrey n'est plus dans PROTOCOLE depuis le 20/12/2026 (appli JEFFREY).
      </Body>
      <Label style={{ marginBottom: 4 }}>Par modèle et type · depuis le {dm(sum.detail.from)}</Label>
      {liteRoutes.length ? liteRoutes.map((r) => (
        <div key={r.key} style={{ padding: "6px 0", borderTop: `1px solid ${C.borderDim}` }}>
          <div style={{ fontSize: 14, color: C.text }}><Mono>{r.sample.model}</Mono> · {KIND[r.sample.kind] || r.sample.kind}</div>
          <div style={{ fontSize: 13, color: C.text2 }}>
            <Mono>{num(r.n)}</Mono> req.{r.rec === r.n
              ? <> (reconstituées : réussite et erreurs inconnues)</>
              : <> (<Mono>{num(r.ok)}</Mono> {pl(r.ok, "réussie")}, <Mono>{num(r.err)}</Mono> {pl(r.err, "erreur")}, <Mono>{num(r.rep)}</Mono> {pl(r.rep, "reprise")}{r.rec ? <>, <Mono>{num(r.rec)}</Mono> {pl(r.rec, "reconstituée")}</> : null})</>}
            {r.sample.kind === "voix"
              ? <> · <Mono>{r.chars == null ? "?" : nf(r.chars)}</Mono> caractères</>
              : <> · jetons <Mono>{r.tokN ? `${kTok(r.tin)} / ${kTok(r.tout)}` : "inconnus"}</Mono></>}
            {" "}· coût estimé <Mono>{costText(r)}</Mono>
            {r.deduced && <span style={{ color: C.dim }}> · en partie reconstitué, fournisseur déduit du nom du modèle</span>}
          </div>
        </div>
      )) : <Body style={{ fontSize: 14, color: C.text2 }}>Aucune requête LiteLLM sur cette période.</Body>}
      {!voiceRoute && <Note>Voix de Jeffrey : non mesurée sur le téléphone (la synthèse part de la partie Android). Ses chiffres viendront du serveur LiteLLM, à brancher.</Note>}
      {voiceRoute && seen.observed > 0 && <Note>Voix : {seen.covered ? "hors de la plage couverte par le serveur" : "relevé partiel du serveur"}, observée sur {seen.observed} jour{seen.observed > 1 ? "s" : ""} (<Mono>{observedList}</Mono>){sum.server?.lastEntry ? <>, dernière entrée du relevé (tous types) le <Mono>{dm(sum.server.lastEntry)}</Mono></> : null}. Les jours sans observation sont indisponibles, pas à 0.{texteRange ? "" : " Texte : non couvert par ce relevé, compté par le téléphone."}</Note>}
      {texteRange && <Note>Les jours où le texte est couvert, le serveur range la photo d'un plat et la carte resto avec le texte ; leur détail par usage vient du téléphone (carte « Par usage »).</Note>}
      {control && <Note>Contrôle : le serveur compte <Mono>{num(control.server)}</Mono> {pl(control.server, "requête")} texte sur ses jours, le téléphone <Mono>{num(control.phone)}</Mono>. Seul le serveur est retenu ces jours-là.</Note>}
      {Object.entries(sum.upstream).map(([p, u]) => (
        <Note key={p}>Service derrière LiteLLM : {p === "anthropic" ? "Anthropic" : p}, <Mono>{num(u.n)}</Mono> {pl(u.n, "requête")}, déjà {pl(u.n, "comptée")} ci-dessus (incluses, non ajoutées).</Note>
      ))}
      <Label style={{ marginTop: 12, marginBottom: 4 }}>Quota</Label>
      {sum.quotas.length ? sum.quotas.map((q, i) => (
        <Line key={i} label={q.route}>{q.limite == null ? (q.unite || "inconnu") : <Mono>{nf(q.limite)} {q.unite}</Mono>}</Line>
      )) : <Body style={{ fontSize: 13, color: C.text2 }}>Inconnu : aucune source fiable pour l'instant (à fournir par le serveur).</Body>}
      <Line label="Montant réellement facturé">inconnu</Line>
    </Card>

    <Card>
      <Label style={{ marginBottom: 6 }}>Par usage · depuis le {dm(sum.detail.from)}</Label>
      <Body style={{ fontSize: 13, color: C.dim, marginBottom: 6 }}>D'après le compteur du téléphone (le serveur ne sait pas pourquoi une requête est partie), plus la voix vue par le serveur.</Body>
      {sum.byFeature.length ? sum.byFeature.map((f) => (
        <Line key={f.key} label={FEATURE[f.key] || f.key}><Mono>{num(f.n)}</Mono> · <Mono>{f.key === "voix" && !f.centsN ? "coût inconnu" : costText(f)}</Mono></Line>
      )) : <Body style={{ fontSize: 14, color: C.text2 }}>Rien sur cette période.</Body>}
      <Note>Dont tâches automatiques ou app fermée (brief, versement au carnet, réponses depuis la notification, demandes de JEFFREY) : <Mono>{num(sum.automatic.n)}</Mono> {pl(sum.automatic.n, "requête")}, coût estimé <Mono>{costText(sum.automatic)}</Mono>.{sum.byRoute.some((r) => r.rec) ? " Les jours reconstitués ne distinguent pas le brief de la conversation." : ""}</Note>
    </Card>

    <Card>
      <Label style={{ marginBottom: 6 }}>Hors LiteLLM</Label>
      <Line label="Anthropic direct (texte)">{direct.n ? <><Mono>{num(direct.n)}</Mono> req. · <Mono>{costText(direct)}</Mono>{direct.deduced ? " (en partie déduit)" : ""}</> : "aucune requête"}</Line>
      <Line label="Dictée (reconnaissance Android)">sur le téléphone, non mesurée</Line>
      <Line label="Open Food Facts (scan, recherche)">gratuit, non compté</Line>
      <Line label="Open-Meteo (météo du brief)">gratuit, non compté</Line>
      <Line label="Sauvegarde serveur Oracle">3 fois par jour, sans IA, non comptée</Line>
      <Line label="Health Connect">sur le téléphone, sans réseau</Line>
      <Note>Anthropic direct : {sum.measuredFrom ? <>compté par le téléphone depuis le {dm(sum.measuredFrom)}</> : "pas encore compté par le téléphone"}, facturé sur la console Anthropic (montant inconnu ici). Les autres services n'ont ni clé payante ni compteur dans l'app.</Note>
    </Card>

    {!demo && (
      <ServerUsageCard hasKey={hasUsageKey} busy={fetching}
        onSave={(k) => { saveUsageKey(k); setHasUsageKey(!!usageKey()); refreshServer(); }}
        onRefresh={refreshServer}
        onRemove={() => { removeUsageKey(); setHasUsageKey(false); setTick((t) => t + 1); }} />
    )}
  </>);
}
