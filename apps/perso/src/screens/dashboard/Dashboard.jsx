// Extrait d'App.jsx le 25/10/2026 (chantier U, étape U0) ; refait en design system v2 à
// l'étape 4 d'U3 (25/10/2026), onglet « Bord » / écran « Tableau de bord » : Énergie et Poids en tête (ordre gardé, choix de Yoann),
// puis Calories · Pas · Eau, Prochaine séance, Constats repliés, Palier seulement s'il y a une
// proposition. Forme refaite le 23/12/2026 (piste B, lot 3) : la séance du jour en grand, qui porte le
// bilan du matin. Les grosses tuiles, un temps remplacées par une bande, sont revenues le 24/12/2026
// (demande de Yoann).
import { useState, useEffect, useMemo } from "react";
import { AlertTriangle, Play } from "lucide-react";
import { getSync } from "../../store.js";
import { isBackupStale, daysSinceBackup } from "../../cloudBackup.js";
import { TEMPLATES } from "@rawcare/core/session/templates";
import { computeEnergyScore, scoreLabel } from "@rawcare/core/energy";
import { computeFreeInsights } from "@rawcare/core/insights";
import { PHASES, targetsForDate, kcalFromMacros, kcalOfEntry, tdeeNow, waterTargetFor } from "@rawcare/core/targets";
import { nextSessions } from "@rawcare/core/nextSession";
import { buildSession } from "@rawcare/core/session/adaptation";
import { today, fmt } from "../../ui.jsx";
import { T, COLORS } from "../../design/tokens.js";
import { progressColor } from "../../lib/progress.js";
import { Panel, Button } from "../../design/primitives.jsx";
import { scoreColor, STEPS_TARGET } from "../../lib/helpers.js";
import { weightView, nightNote as nightNoteOf } from "../../lib/bordView.js";
import { MorningCheck, morningDone } from "./MorningCheck.jsx";
import { AdaptSummary, ConsultAdvice } from "../douleurs/Adaptation.jsx";
import { WhyNot } from "./WhyNot.jsx";
import { InsightsCard } from "./InsightsCard.jsx";
import { PalierCard } from "./PalierCard.jsx";

const mono = { fontFamily: T.f.num, fontVariantNumeric: "tabular-nums" };
const n0 = (v) => v.toLocaleString("fr-FR");
const PLAN_MAX = 7;
const comma = (v) => String(v).replace(/(\d)\.(\d)/g, "$1,$2");
const plain = (c) => (c === COLORS.accent ? T.c.text : c);

function Bar({ pct, color = T.c.accent }) {
  return (
    <span aria-hidden="true" style={{ display: "block", background: T.c.raised, borderRadius: 99, height: 6, overflow: "hidden" }}>
      <span style={{ display: "block", background: color, width: `${Math.max(0, Math.min(100, pct))}%`, height: "100%", borderRadius: 99 }} />
    </span>
  );
}

/** Tuile vers l'écran de détail. `big` : les deux de tête (Énergie, Poids). `extra` : ligne colorée. */
function Tile({ label, value, unit, note, extra, bar, barColor, onClick, big = false, valueColor = T.c.text }) {
  return (
    <button type="button" className="p-tap p-card" onClick={onClick} style={{
      display: "grid", gap: 4, alignContent: "start", minWidth: 0, textAlign: "left",
      padding: big ? 14 : 12, color: T.c.text, fontFamily: T.f.body,
    }}>
      <span className="p-label" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{label}</span>
      <span style={{ display: "flex", alignItems: "baseline", gap: 4, flexWrap: "wrap" }}>
        <span style={{ ...mono, fontSize: big ? 34 : 22, fontWeight: 700, lineHeight: 1.05, color: valueColor }}>{value}</span>
        {unit && <span style={{ fontSize: 13, color: T.c.text2, fontWeight: 600 }}>{unit}</span>}
      </span>
      {extra && <span style={{ fontSize: 14, fontWeight: 700, color: extra.col }}>{extra.txt}</span>}
      {note && <span style={{ fontSize: 13, color: T.c.text2, lineHeight: 1.3 }}>{note}</span>}
      {bar != null && <Bar pct={bar} color={barColor} />}
    </button>
  );
}

/** Les exercices de la séance proposée, tels que le carnet les ouvrira (`buildSession`). Un exercice
 *  retiré par une douleur reste écrit, barré. */
function Plan({ type, training, hsrWeek, painLog, knee, basketSchedule, dark }) {
  const { exos, adaptation } = useMemo(() => buildSession({ type, training, hsrWeek, painLog, knee, basketSchedule, date: today() }),
    [type, training, hsrWeek, painLog, knee, basketSchedule]);
  const out = adaptation?.retires ?? [];
  if (!exos.length && !out.length) return null;
  // Soins de fin de séance : nommés sur leur propre ligne, sinon ils se perdent dans « et N autres ».
  // En Mobilité ils ouvrent la séance : ils restent dans la liste.
  const care = exos[0]?.soin ? [] : exos.filter((e) => e.soin);
  const main = care.length ? exos.filter((e) => !e.soin) : exos;
  const room = Math.max(3, PLAN_MAX - out.length);
  const shown = main.slice(0, main.length > room + 1 ? room : main.length);
  return (
    <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 6, fontSize: 15, fontWeight: 600, lineHeight: 1.3 }}>
      {out.map((r) => <li key={r.nom} style={{ color: T.c.muted }}><s>{r.nom}</s><span style={{ fontSize: 13, fontWeight: 500 }}> · retiré</span></li>)}
      {shown.map((e, i) => (
        <li key={`${e.nom}-${i}`}>{e.nom}
          {e.adapte ? <span style={{ fontSize: 13, fontWeight: 600, color: dark ? T.c.warn : "inherit" }}> · adapté</span>
            : e.opt ? <span style={{ fontSize: 13, fontWeight: 500, color: dark ? T.c.muted : "inherit" }}> · en option</span> : null}
        </li>
      ))}
      {main.length > shown.length && <li style={{ fontWeight: 500, color: dark ? T.c.text2 : "inherit" }}>et {main.length - shown.length} autres</li>}
      {care.length > 0 && <li style={{ fontSize: 14, fontWeight: 500, color: dark ? T.c.text2 : "inherit" }}><b style={{ color: dark ? T.c.warn : "inherit" }}>Soins</b> : {care.map((e) => e.nom).join(", ")}</li>}
    </ul>
  );
}

const Score = ({ v, style }) => (v == null ? null : <span style={{ ...mono, fontSize: 14, whiteSpace: "nowrap", ...style }}>score {v}</span>);
const Reason = ({ children }) => <div style={{ fontSize: 14, color: T.c.text2, lineHeight: 1.4 }}>{children}</div>;
const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);

export function Dashboard({ weight, sleep, knee, rhr, naps, macros, steps, targets, training, phase, setTab, lastCloudBackup, openSettings, basketSchedule, planFor, palier, onApplyPalier, saveKnee, painLog, savePain, hsrWeek, onStart }) {
  // Recomposition (chantier R) : pas de poids cible, la tuile montre la moyenne 7 j et son
  // delta hebdo à la place (même calcul que l'onglet Poids et le Coach IA). Textes et couleurs
  // dans lib/bordView.js depuis le 17/11/2026, partagés avec la montre.
  const wv = weightView(weight, phase, targets, today());

  const energy = useMemo(() => computeEnergyScore(today(), { rhrLog: rhr, sleepLog: sleep, stepsLog: steps, napLog: naps }), [rhr, sleep, steps, naps]);

  const mToday = macros.find((m) => m.date === today());
  const kcalToday = mToday ? Math.round(kcalOfEntry(mToday)) : null;

  // Recommandeur temporel (chantier S, S2, 04/10/2026) : « Aujourd'hui » (ce qui reste faisable à
  // cette heure) + « Demain » (prévision), via `nextSessions` (packages/core/src/nextSession.js).
  // `clock` force un recalcul toutes les 5 min : l'heure change même sans nouvelle donnée
  // (un créneau se ferme à 12h/14h). Le retour au premier plan re-rend déjà le Dashboard.
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setClock(Date.now()), 5 * 60 * 1000); return () => clearInterval(id); }, []);
  // Carnet ouvert (10/12/2026) : un Lower en cours aujourd'hui écarte le bas du corps demain.
  const draftNow = getSync("trainingDraft", null);
  const draftKey = draftNow?.type ? `${draftNow.date}|${draftNow.type}` : "";
  const next = useMemo(() => nextSessions({
    now: new Date(clock),
    base: { training, knee, sleep, targets, basketSchedule, energy, painLog, hsrWeek },
    planFor,
    draft: getSync("trainingDraft", null),
  }), [training, knee, sleep, targets, basketSchedule, energy, painLog, hsrWeek, clock, draftKey]);
  const { suggestions, avoid } = next.today;

  const stepsToday = steps.find((s) => s.date === today())?.count ?? 0;
  const waterToday = mToday?.water ?? 0;
  const basketToday = training.some((t) => t.type === "Basket" && t.date === today());
  const waterTgt = waterTargetFor(targets.water, basketToday);
  const kcalTgt = (() => { const a = targetsForDate(today(), targets); return Math.round(kcalFromMacros(a.protein, a.carbs, a.fat, a.fiber)); })();

  // Constats gratuits (07/09/2026, point 1 du chantier IA) : réutilise le même calcul TDEE
  // que la carte Macros (lecture fraîche de foodLog/overrides via getSync, jamais mise en
  // cache) pour ne jamais afficher un chiffre différent de celui de l'onglet Macro.
  const tdeeForInsights = useMemo(
    () => tdeeNow({ foodLog: getSync("foodLog", []), overrides: getSync("foodOverrides", {}), macros, weight, targets }),
    [macros, weight, targets]
  );
  const insights = useMemo(
    () => computeFreeInsights({ training, weight, macros, sleep, rhr, steps, knee, targets, tdeeResult: tdeeForInsights, kcalTargetToday: kcalTgt, todayDate: today() }),
    [training, weight, macros, sleep, rhr, steps, knee, targets, tdeeForInsights, kcalTgt]
  );

  // Poids : delta à la cible (sèche/prise) ou tendance hebdo (recomposition), voir weightView.
  const nightNote = nightNoteOf(sleep, today());
  const top = suggestions[0];
  // Carte de la séance : citron seulement quand le bilan est fait, que rien ne change la séance et
  // qu'elle peut démarrer. Sinon elle reste sombre, pour laisser voir le bilan ou l'alerte.
  const [editing, setEditing] = useState(false);
  const asked = !morningDone(painLog, knee) || editing;
  const closed = next.today.status === "closed";
  const canStart = !closed && !!top && !!TEMPLATES[top.type];
  const bright = !asked && canStart && !top.adaptation;
  const tomorrow = next.tomorrow.suggestions;
  const dayName = cap(new Date(next.tomorrow.date + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }));
  const kc = progressColor(kcalToday, kcalTgt, "limit"), st = progressColor(stepsToday, STEPS_TARGET, "goal"), wa = progressColor(waterToday, waterTgt, "goal");
  const ok = energy.status === "ok";

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 12, fontFamily: T.f.body, color: T.c.text }}>
      {/* Sauvegarde externe périmée : le rappel doit être là où l'app s'ouvre, pas seulement
          enterré dans les Réglages — c'est lui qui fait que la sauvegarde a lieu. */}
      {isBackupStale(lastCloudBackup) && (
        <button type="button" className="p-tap p-card p-card--danger" onClick={openSettings} style={{
          display: "grid", gap: 4, textAlign: "left", fontFamily: "inherit", color: T.c.text,
        }}>
          <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 700, color: T.c.danger }}>
            <AlertTriangle size={18} aria-hidden="true" />Sauvegarde hors du téléphone
          </span>
          <span style={{ fontSize: 13, color: T.c.text2 }}>
            {lastCloudBackup ? `Dernière il y a ${daysSinceBackup(lastCloudBackup)} jours (${fmt(lastCloudBackup)}).` : "Jamais faite."} Toucher ici pour sauvegarder.
          </span>
        </button>
      )}

      {/* Énergie et Poids en grand : ce que Yoann regarde en premier le matin. La couleur est portée par
          le libellé, la même que dans Corps ; la pesée reste la valeur principale, la moyenne 7 j en note. */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
        <Tile big label="Énergie" onClick={() => setTab("sleep")} value={ok ? energy.total : "—"} unit={ok ? "/100" : ""}
          extra={ok ? { txt: scoreLabel(energy.total), col: scoreColor(energy.total) } : null}
          note={ok ? nightNote : `pas assez de données, ${nightNote}`} />
        <Tile big label={wv.label} onClick={() => setTab("weight")} value={comma(wv.value)} unit="kg" extra={wv.extra && { ...wv.extra, txt: comma(wv.extra.txt) }}
          note={weight.length ? comma(wv.note) : "à noter"} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
        <Tile label="Kcal" onClick={() => setTab("macro")} value={kcalToday != null ? n0(kcalToday) : "—"} note={`/ ${n0(kcalTgt)}`}
          bar={kcalToday != null ? (kcalToday / kcalTgt) * 100 : 0} barColor={kc} valueColor={plain(kc)} />
        <Tile label="Pas" onClick={() => setTab("steps")} value={n0(stepsToday)} note={`/ ${n0(STEPS_TARGET)}`}
          bar={(stepsToday / STEPS_TARGET) * 100} barColor={st} valueColor={plain(st)} />
        <Tile label="Eau" onClick={() => setTab("macro")} value={(waterToday / 1000).toFixed(2).replace(".", ",")} unit="L"
          note={`/ ${comma((waterTgt / 1000).toFixed(1))} L${basketToday ? " ·\u00a0basket" : ""}`} bar={(waterToday / waterTgt) * 100} barColor={wa} valueColor={plain(wa)} />
      </div>

      {/* La séance du jour : le bilan d'abord, puis la séance en grand (lot 3). */}
      <Panel tone={bright ? "accent" : undefined} aria-label="Séance du jour" style={{ gap: 14 }}>
        {!asked && <MorningCheck {...{ knee, saveKnee, painLog, savePain, editing, setEditing }} onDark={!bright} />}
        {closed ? (
          <div style={{ fontSize: 16, lineHeight: 1.4 }}>{next.today.note}</div>
        ) : (
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: asked ? 24 : 38, fontWeight: 700, letterSpacing: "-0.03em", lineHeight: 1.05, minWidth: 0 }}>{top?.type ?? "—"}</h2>
            <Score v={top?.score} style={{ color: bright ? "inherit" : T.c.text2 }} />
          </div>
        )}
        {asked && <MorningCheck {...{ knee, saveKnee, painLog, savePain, editing, setEditing }} />}
        {!asked && canStart && <Plan type={top.type} {...{ training, hsrWeek, painLog, knee, basketSchedule }} dark={!bright} />}
        {/* T3 : ouvrir directement le carnet du type proposé (pas de bouton pour Repos, qui n'est pas
            un gabarit, ni quand la journée est fermée). */}
        {canStart && (
          <Button variant={bright ? "ink" : "primary"} block onClick={() => onStart(top.type)} style={{ minHeight: 58, fontSize: 18 }}>
            <Play size={20} aria-hidden="true" />Démarrer {top.type}
          </Button>
        )}
        {!closed && !asked && top && (bright ? <div style={{ fontSize: 14, lineHeight: 1.4 }}>{top.reason}</div> : <Reason>{top.reason}</Reason>)}
        {!closed && !asked && <AdaptSummary s={top} />}
      </Panel>
      <ConsultAdvice painLog={painLog} date={today()} />

      {(suggestions.length > 1 || avoid.length > 0 || next.today.notProposed?.length > 0 || (asked && !closed)) && (
        <Panel aria-label="Autres choix aujourd'hui">
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Autres choix aujourd'hui</h3>
          {asked && !closed && top && <Reason><b style={{ color: T.c.text }}>{top.type}</b> : {top.reason}</Reason>}
          {suggestions.slice(1).map((r) => (
            <div key={r.type} style={{ display: "grid", gap: 2 }}>
              <span style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
                <span style={{ fontSize: 16, fontWeight: 700 }}>{r.type}</span>
                <Score v={r.score} style={{ color: T.c.text2 }} />
              </span>
              <Reason>{r.reason}</Reason>
              <AdaptSummary s={r} />
            </div>
          ))}
          {avoid.length > 0 && (
            <div role="group" aria-label="À éviter aujourd'hui" style={{ display: "grid", gap: 8 }}>
              {avoid.map((a) => (
                <div key={a.type} style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                  <AlertTriangle size={18} color={T.c.danger} style={{ marginTop: 1, flexShrink: 0 }} aria-hidden="true" />
                  <div>
                    <div style={{ fontSize: 15, color: T.c.danger, fontWeight: 700 }}>À éviter : {a.type}</div>
                    <Reason>{a.reason}</Reason>
                  </div>
                </div>
              ))}
            </div>
          )}
          <WhyNot items={(next.today.notProposed || []).filter((x) => x.kind !== "avoid" && x.kind !== "closed")} />
        </Panel>
      )}

      {/* Demain (S2) : toujours affiché — prévision, sous réserve du genou et de la nuit. */}
      <Panel aria-label="Demain">
        <div style={{ display: "grid", gap: 4 }}>
          <span className="p-sec">Demain, {dayName.toLowerCase()}</span>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
            <span style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>{tomorrow[0]?.type ?? "—"}</span>
            <Score v={tomorrow[0]?.score} style={{ color: T.c.text2 }} />
          </div>
          {tomorrow[0] && <Reason>{tomorrow[0].reason}</Reason>}
          <AdaptSummary s={tomorrow[0]} />
        </div>
        {/* Alternatives de demain (05/10/2026) : `nextSessions` en calcule 3 et « Pourquoi pas
            les autres ? » les considère affichées — sans cette ligne, la 2e et la 3e (ex.
            l'escalade) n'apparaissaient nulle part. */}
        {tomorrow.length > 1 && <Reason>Sinon : {tomorrow.slice(1).map((s) => `${s.type} (${s.score})`).join(", ")}</Reason>}
        {next.tomorrow.avoid.length > 0 && (
          <div style={{ fontSize: 14, color: T.c.danger, lineHeight: 1.4 }}>À éviter : {next.tomorrow.avoid.map((a) => a.type).join(", ")}</div>
        )}
        <WhyNot items={next.tomorrow.notProposed} />
      </Panel>

      {/* Constats gratuits (repliés : Yoann ne les regarde pas le matin, moments d'usage U1) */}
      <InsightsCard insights={insights} />

      {/* Palier de la semaine (R3) — recomposition seulement, et seulement s'il y a une proposition */}
      {PHASES[phase]?.noTarget && palier?.result && <PalierCard palier={palier} targets={targets} weight={weight} macros={macros} onApply={onApplyPalier} />}

    </div>
  );
}
