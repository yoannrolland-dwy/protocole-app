// Lignes de séries du carnet (lot 2a, 23/12/2026) : sorties telles quelles de MuscuLogger.jsx.
import { useRef } from "react";
import { Check, Plus, Minus } from "lucide-react";
import { lastRemovable, showsWeight } from "@rawcare/core/session/engine";
import { T } from "../../../design/tokens.js";
import { mono } from "./style.js";

const GRID = "28px minmax(0, 1fr) minmax(0, 1fr) 52px";
const GRID_NO_KG = "28px minmax(0, 1fr) 52px"; // sans colonne Poids (séance simple)
export const setGrid = (kg) => (kg ? GRID : GRID_NO_KG);

// Champ d'une série : 52 px, gros chiffres, clavier numérique, unité discrète à droite.
function SetField({ value, onChange, unit, inputMode, placeholder, label, inputRef, onEnter, done }) {
  return (
    <div style={{ position: "relative", minWidth: 0 }}>
      <input ref={inputRef} type="text" inputMode={inputMode} enterKeyHint={onEnter ? "next" : "done"} value={value}
        placeholder={placeholder} aria-label={label} className="p-field"
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => onChange(e.target.value.replace(",", "."))}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onEnter ? onEnter() : e.currentTarget.blur(); } }}
        style={{ textAlign: "center", fontSize: 20, paddingRight: 30, paddingLeft: 8,
          ...(done ? { background: "transparent", borderStyle: "dashed" } : {}) }} />
      <span aria-hidden="true" style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", fontSize: 12, color: T.c.muted, pointerEvents: "none" }}>{unit}</span>
    </div>
  );
}

export function SetRows({ s: carnet, e, ei, leg: legFilter = null }) {
  const { type, painRed, light, recordIdx, upd, toggle } = carnet;
  // Entrée sur les reps → champ poids de la même série.
  const poidsRefs = useRef({});
  // Douleur hors base aujourd'hui : le record est calculé et enregistré normalement, il
  // n'est simplement pas mis en avant (voir painOutOfBase dans training.js).
  const recs = painRed || light ? new Set() : recordIdx(e);
  const kg = showsWeight(type, e);
  return e.series
  .map((s, si) => ({ s, si }))
  .filter(({ s }) => legFilter == null || s.leg === legFilter)
  .map(({ s, si }, n) => (
    <div key={si} style={{ display: "grid", gridTemplateColumns: setGrid(kg), gap: 8, alignItems: "center" }}>
      <span style={{ ...mono, fontSize: 15, textAlign: "center", color: recs.has(si) ? T.c.accent : T.c.text2, fontWeight: 700 }}>
        {n + 1}{recs.has(si) && <span style={{ fontSize: 12 }}>★</span>}
      </span>
      <SetField value={s.val} inputMode="numeric" placeholder={e.mode === "temps" ? "sec" : e.target}
        unit={e.mode === "temps" ? "s" : "reps"} label={`Série ${n + 1}, ${e.mode === "temps" ? "secondes" : "répétitions"}`}
        done={s.fait} onChange={(v) => upd(ei, si, "val", v)} onEnter={kg ? () => poidsRefs.current[`${ei}-${si}`]?.focus() : undefined} />
      {kg && (
        <SetField value={s.poids} inputMode="decimal" placeholder="kg" unit="kg" label={`Série ${n + 1}, poids`}
          done={s.fait} inputRef={(el) => { poidsRefs.current[`${ei}-${si}`] = el; }}
          onChange={(v) => upd(ei, si, "poids", v)} />
      )}
      <button type="button" className="p-tap" onClick={() => toggle(ei, si)} aria-pressed={s.fait}
        aria-label={s.fait ? `Série ${n + 1} faite, décocher` : `Valider la série ${n + 1}`}
        style={{
          width: 52, height: 52, borderRadius: 10, display: "grid", placeItems: "center",
          background: s.fait ? T.c.accent : "transparent", color: s.fait ? T.c.onAccent : T.c.text2,
          border: `2px solid ${s.fait ? T.c.accent : T.c.line}`,
        }}><Check size={24} strokeWidth={3} aria-hidden="true" /></button>
    </div>
  ));
}

// « + Série / − Série » plus discrets (27/10/2026, retour de Yoann : trop gros) : 44 px de haut
// (cible tactile minimale) au lieu de 52, texte 14 px, simple contour, largeur du contenu.
const setBtnStyle = {
  display: "inline-flex", alignItems: "center", gap: 6, minHeight: 44, padding: "0 14px", borderRadius: 10,
  background: "transparent", border: `1px solid ${T.c.line}`, color: T.c.text2, fontSize: 14, fontWeight: 600, fontFamily: "inherit",
};
export function SetButtons({ s, e, ei, leg = null }) {
  const { addSetTo, rmLastSet } = s;
  return (
    <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
      <button type="button" className="p-tap" style={setBtnStyle} onClick={() => addSetTo(ei, leg)}>
        <Plus size={16} aria-hidden="true" />Série{leg ? ` ${leg}` : ""}
      </button>
      <button type="button" className="p-tap" style={setBtnStyle} disabled={lastRemovable(e, leg) < 0} onClick={() => rmLastSet(ei, leg)}
        aria-label={`Retirer la dernière série${leg ? ` ${leg === "G" ? "gauche" : "droite"}` : ""} non cochée`}>
        <Minus size={16} aria-hidden="true" />Série{leg ? ` ${leg}` : ""}
      </button>
    </div>
  );
}
