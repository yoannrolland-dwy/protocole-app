// Bande des cinq mesures du jour, en haut du Bord (piste B, lot 3, 23/12/2026) : énergie et poids en
// tête (ordre gardé, choix de Yoann), puis calories, pas, eau. Chaque mesure ouvre son écran. Couleurs
// inchangées : le niveau pour l'énergie, l'avancement (lib/progress.js) pour les trois autres.
import { T, COLORS } from "../../design/tokens.js";

const plain = (c) => (c === COLORS.accent ? T.c.text : c);

/** `items` : [{ key, label, value, sub, color, pct, onClick, name }]. */
export function MeasureStrip({ items, note }) {
  return (
    <section aria-label="Mesures du jour" style={{ display: "grid", gap: 6 }}>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${items.length}, auto)`, justifyContent: "space-between", margin: "0 -4px" }}>
        {items.map((m) => (
          <button key={m.key} type="button" className="p-tap" onClick={m.onClick} aria-label={m.name} style={{
            display: "grid", gap: 2, alignContent: "start", padding: "4px 4px 6px", background: "none", border: "none", textAlign: "left", fontFamily: "inherit", color: T.c.text,
          }}>
            <span className="p-num" style={{ fontSize: 20, lineHeight: 1.1, letterSpacing: "-0.04em", color: plain(m.color ?? COLORS.text), whiteSpace: "nowrap" }}>{m.value}</span>
            <span style={{ fontSize: 13, fontWeight: 600, color: T.c.text2, whiteSpace: "nowrap" }}>{m.label}</span>
            {m.pct != null ? (
              <span aria-hidden="true" style={{ display: "block", height: 4, marginTop: 3, borderRadius: 99, background: T.c.raised, overflow: "hidden" }}>
                <span style={{ display: "block", height: "100%", width: `${Math.max(0, Math.min(100, m.pct))}%`, background: m.color, borderRadius: 99 }} />
              </span>
            ) : m.sub && <span style={{ fontSize: 12, fontWeight: 700, color: m.subColor ?? T.c.text2, whiteSpace: "nowrap" }}>{m.sub}</span>}
          </button>
        ))}
      </div>
      {note && <div className="p-sec" style={{ lineHeight: 1.4 }}>{note}</div>}
    </section>
  );
}
