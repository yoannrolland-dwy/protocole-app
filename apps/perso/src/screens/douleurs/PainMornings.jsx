// Les 14 derniers matins, zone par zone (piste B, lot 5, 23/12/2026). Lecture seule de `painLog` et
// `kneeLog`. Le genou garde sa note de 0 à 10 ; les autres zones ont trois niveaux, dits par la hauteur
// autant que par la couleur. Un matin sans bilan est un point : ce n'est pas « rien ».
import { ADAPT_ZONES, entryOf, levelWord } from "@rawcare/core/douleurs";
import { shiftDateKey } from "@rawcare/core/dateUtils";
import { today, fmt } from "../../ui.jsx";
import { T } from "../../design/tokens.js";
import { Panel } from "../../design/primitives.jsx";

const HEIGHT = [4, 10, 18, 26];
const COLOR = [T.c.line, T.c.warn, T.c.warn, T.c.danger];

function Mark({ v }) {
  if (v == null) return <span aria-hidden="true" style={{ color: T.c.muted, lineHeight: "26px" }}>·</span>;
  return <span aria-hidden="true" style={{ width: "100%", maxWidth: 12, height: HEIGHT[v], borderRadius: 4, background: COLOR[v] }} />;
}

export function PainMornings({ painLog, knee }) {
  const days = Array.from({ length: 14 }, (_, i) => shiftDateKey(today(), i - 13));
  const row = { display: "grid", gridTemplateColumns: "repeat(14, minmax(0, 1fr))", gap: 3, height: 26, alignItems: "end", justifyItems: "center" };
  const kneeOf = (d) => knee.find((k) => k.date === d);
  return (
    <Panel aria-label="Les 14 derniers matins">
      <strong style={{ fontSize: 16 }}>Les 14 derniers matins</strong>
      {ADAPT_ZONES.map((z) => {
        const vals = days.map((d) => { const e = entryOf(painLog, d); return e ? e.zones?.[z.key] ?? 0 : null; });
        const said = days.map((d, i) => (vals[i] ? `${fmt(d)} ${levelWord(vals[i])}` : null)).filter(Boolean).join(", ");
        return (
          <div key={z.key} style={{ display: "grid", gap: 4 }}>
            <span style={{ fontSize: 14, color: T.c.text2 }}>{z.label}</span>
            <div role="img" aria-label={`${z.label} : ${said || "aucune douleur notée"}`} style={row}>{vals.map((v, i) => <Mark key={days[i]} v={v} />)}</div>
          </div>
        );
      })}
      <div style={{ display: "grid", gap: 4 }}>
        <span style={{ fontSize: 14, color: T.c.text2 }}>Genou, de 0 à 10</span>
        <div style={{ ...row, alignItems: "center" }}>
          {days.map((d) => {
            const k = kneeOf(d);
            const off = k && (k.baseline === false || k.pain >= 6);
            return <span key={d} className="p-num" aria-label={k ? `${fmt(d)} : ${k.pain} sur 10` : undefined} style={{ fontSize: 13, color: !k ? T.c.muted : off ? T.c.danger : k.pain ? T.c.text : T.c.text2 }}>{k ? k.pain : "·"}</span>;
          })}
        </div>
      </div>
      <div className="p-sec" style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px", alignItems: "end" }}>
        {["rien", "un peu", "moyen", "fort"].map((w, v) => (
          <span key={w} style={{ display: "inline-flex", alignItems: "end", gap: 5 }}><span aria-hidden="true" style={{ width: 8, height: HEIGHT[v] * 0.6, borderRadius: 3, background: COLOR[v] }} />{w}</span>
        ))}
        <span>· pas de bilan</span>
      </div>
    </Panel>
  );
}
