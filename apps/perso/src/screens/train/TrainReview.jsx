// Séance › Analyser (piste B, lot 5, 23/12/2026) : un exercice et sa courbe, les séries de la semaine par
// muscle, puis le détail derrière une ligne. Aucun calcul neuf : training.js et volume.js.
import { useMemo, useState } from "react";
import { ResponsiveContainer, LineChart, Line, YAxis } from "recharts";
import { splitExerciseList, exerciseSessions, exerciseTrend, isTimeMode, setLabel } from "@rawcare/core/training";
import { groupOf, muscleVolume, EXCLUDED_GROUPS, MUSCLE_STATE_LABELS } from "@rawcare/core/volume";
import { T, COLORS } from "../../design/tokens.js";
import { Panel, LinkRow } from "../../design/primitives.jsx";
import { trendColor } from "../../lib/helpers.js";
import { sayStable } from "../../lib/jeffrey.js";

const stateColor = (st) => (st === "top" ? T.c.accent : st === "pas_assez" ? T.c.warn : T.c.muted);
let lastPick = null; // exercice choisi, gardé pendant la session

export function TrainReview({ training, onOpen }) {
  const list = useMemo(() => splitExerciseList(training).active.filter((e) => e.count > 1), [training]);
  const [pick, setPick] = useState(lastPick);
  // D'office : l'exercice le plus fait, hors mobilité et cardio.
  const usual = useMemo(() => [...list].filter((e) => !EXCLUDED_GROUPS.has(groupOf(e))).sort((a, b) => b.count - a.count)[0] ?? list[0], [list]);
  const nom = list.some((e) => e.nom === pick) ? pick : usual?.nom;
  // Séances normales seulement, comme la tendance et la courbe de Progrès.
  const sessions = useMemo(() => (nom ? exerciseSessions(training, nom) : []), [training, nom]);
  const last = sessions.at(-1);
  const trend = exerciseTrend(sessions);
  const { muscles } = useMemo(() => muscleVolume(training), [training]);
  return (
    <>
      <Panel aria-label="Progrès d'un exercice">
        {last ? (
          <>
            <select className="p-field" aria-label="Exercice affiché" value={nom} onChange={(e) => { lastPick = e.target.value; setPick(e.target.value); }}
              style={{ width: "100%", minHeight: 52, fontSize: 16, fontWeight: 600, textOverflow: "ellipsis" }}>
              {list.map((e) => <option key={e.nom} value={e.nom}>{e.nom}</option>)}
            </select>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <span className="p-num" style={{ fontSize: 30, letterSpacing: "-0.04em" }}>{setLabel(last.best, last.mode)}</span>
              <span style={{ fontSize: 15, fontWeight: 600, color: trendColor(trend.key) }}>{trend.label}</span>
            </div>
            <span className="p-sec" style={{ marginTop: -10 }}>{isTimeMode(last.mode) ? "Tenue la plus longue" : "Meilleure série"} de la dernière séance, {sessions.length} séance{sessions.length > 1 ? "s" : ""} en tout</span>
            {sessions.length > 1 && (
              <div style={{ height: 110 }} aria-hidden="true">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={sessions.map((s) => ({ v: s.score }))} margin={{ top: 8, right: 8, left: 8, bottom: 8 }}>
                    <YAxis hide domain={["dataMin", "dataMax"]} />
                    <Line type="monotone" dataKey="v" stroke={COLORS.accent} strokeWidth={3} isAnimationActive={false}
                      dot={({ cx, cy, index }) => (index === sessions.length - 1 ? <circle key={index} cx={cx} cy={cy} r={6} fill={COLORS.accent} /> : <g key={index} />)} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </>
        ) : <div className="p-sec">{sayStable("noSession")}</div>}
      </Panel>
      <Panel aria-label="Séries des 7 derniers jours" style={{ gap: 10 }}>
        <strong style={{ fontSize: 16 }}>Séries, 7 derniers jours</strong>
        {muscles.filter((m) => m.zone).map((m) => (
          <div key={m.muscle} style={{ display: "grid", gridTemplateColumns: "112px minmax(0, 1fr) auto", alignItems: "center", gap: 10, fontSize: 14 }}
            aria-label={`${m.libelle} : ${m.series} séries, ${MUSCLE_STATE_LABELS[m.etat]}`}>
            <span style={{ color: T.c.text2 }}>{m.libelle}</span>
            <span aria-hidden="true" style={{ height: 8, borderRadius: 99, background: T.c.raised, overflow: "hidden" }}>
              <span style={{ display: "block", height: "100%", borderRadius: 99, width: `${Math.min(100, (m.series / (m.zone.max ?? m.zone.min)) * 100)}%`, background: stateColor(m.etat) }} />
            </span>
            <span className="p-num" style={{ fontSize: 15, minWidth: 62, textAlign: "right", whiteSpace: "nowrap" }}>{String(m.series).replace(".", ",")}<span style={{ fontSize: 12, fontWeight: 400, color: T.c.text2 }}>/{m.zone.max != null ? `${m.zone.min}-${m.zone.max}` : `${m.zone.min}+`}</span></span>
          </div>
        ))}
      </Panel>
      <LinkRow title="Progrès par exercice" note="Courbe, plateau et séances de chacun" onClick={() => onOpen("progression")} />
      <LinkRow title="Force et volume" note="Force par groupe, séries en détail" onClick={() => onOpen("force")} />
      <LinkRow title="Journal des séances" note="Relire, corriger, supprimer" value={training.length || null} onClick={() => onOpen("historique")} />
      <LinkRow title="Repères" note="Planning idéal, autour de la séance, basket" onClick={() => onOpen("reperes")} />
    </>
  );
}
