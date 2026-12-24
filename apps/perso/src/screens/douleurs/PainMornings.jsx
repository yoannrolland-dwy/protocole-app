// Évolution des douleurs du matin, de 0 à 10, zone par zone (24/12/2026, à la demande de Yoann : « suivre
// l'évolution de la douleur au fil du temps »). Lecture seule de `painLog` ; le genou a sa courbe juste en
// dessous (PainTab). Un matin sans bilan coupe la ligne : ce n'est pas « rien ». Un matin d'avant les notes
// n'a que son mot : il est écrit sous la courbe, jamais placé sur l'échelle.
import { useState } from "react";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { ADAPT_ZONES, entryOf, levelWord, zoneOf } from "@rawcare/core/douleurs";
import { shiftDateKey } from "@rawcare/core/dateUtils";
import { today, fmt } from "../../ui.jsx";
import { chartAxis, tooltipStyle, tooltipItemStyle } from "../../design/compat.jsx";
import { T } from "../../design/tokens.js";
import { Panel, Chip } from "../../design/primitives.jsx";

const RANGES = [{ days: 30, label: "30 jours" }, { days: 90, label: "3 mois" }];

function ZoneCurve({ zone, rows, days }) {
  const noted = rows.filter((r) => r.note != null);
  const words = rows.filter((r) => r.mot);
  const last = noted.at(-1);
  const old = words.length > 0 && <div className="p-sec">Avant les notes sur 10 : {words.map((r) => `${r.date} ${r.mot}`).join(", ")}</div>;
  if (!noted.some((r) => r.note > 0)) {
    return (
      <div style={{ display: "grid", gap: 4 }}>
        <div style={{ fontSize: 15 }}><strong>{zone.label}</strong><span style={{ color: T.c.text2 }}> · {noted.length ? "aucune douleur notée" : "pas encore de note"}</span></div>
        {old}
      </div>
    );
  }
  return (
    <div style={{ display: "grid", gap: 6, gridTemplateColumns: "minmax(0, 1fr)" }}>
      <div style={{ fontSize: 15 }}><strong>{zone.label}</strong><span style={{ color: T.c.text2 }}> · {last.note}/10 le {last.date}</span></div>
      <div role="img" aria-label={`${zone.label}, notes sur 10 : ${noted.map((r) => `${r.date} ${r.note}`).join(", ")}`} style={{ height: 120 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 6, right: 8, left: -28, bottom: 0 }}>
            <CartesianGrid stroke={T.c.lineSoft} vertical={false} />
            <XAxis dataKey="date" tick={chartAxis} minTickGap={36} interval="preserveEnd" />
            {/* Graduations aux paliers : 1 à 3, 4 à 6, 7 à 10. */}
            <YAxis domain={[0, 10]} ticks={[0, 4, 7, 10]} interval={0} tick={chartAxis} />
            <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: T.c.text2 }} itemStyle={tooltipItemStyle} formatter={(v) => [`${v}/10`, zone.label]} />
            <Line type="linear" dataKey="note" stroke={T.c.warn} strokeWidth={2} isAnimationActive={false}
              dot={{ r: days > 30 ? 2 : 3, fill: T.c.warn, strokeWidth: 0 }} activeDot={{ r: 5 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {old}
    </div>
  );
}

export function PainMornings({ painLog }) {
  const [days, setDays] = useState(30);
  const dates = Array.from({ length: days }, (_, i) => shiftDateKey(today(), i - days + 1));
  const rowsOf = (key) => dates.map((d) => {
    const { niveau, note } = zoneOf(entryOf(painLog, d), key);
    return { date: fmt(d), note, mot: note == null ? levelWord(niveau) : "" };
  });
  return (
    <Panel aria-label="Évolution des douleurs du matin" style={{ gap: 16 }}>
      <strong style={{ fontSize: 16 }}>Douleurs du matin, de 0 à 10</strong>
      <div role="group" aria-label="Période" style={{ display: "flex", gap: 6 }}>
        {RANGES.map((r) => <Chip key={r.days} on={days === r.days} onClick={() => setDays(r.days)} style={{ flex: 1, justifyContent: "center" }}>{r.label}</Chip>)}
      </div>
      {ADAPT_ZONES.map((z) => <ZoneCurve key={z.key} zone={z} rows={rowsOf(z.key)} days={days} />)}
    </Panel>
  );
}
