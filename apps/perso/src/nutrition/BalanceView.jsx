// Nutrition › Analyser (piste B, lots 4 et 5, 23/12/2026) : ce que tu manges face à ce que tu dépenses,
// sur une page, puis le palier de la semaine. Le détail (l'ancien onglet Analyse) s'ouvre par une ligne,
// inchangé. Aucun calcul neuf : moyennes de nutritionStats.js, dépense de tdee.js.
import { PHASES, tdeeNow } from "@rawcare/core/targets";
import { macroAverages, dailyKcal } from "@rawcare/core/nutritionStats";
import { getSync } from "../store.js";
import { today } from "../ui.jsx";
import { T } from "../design/tokens.js";
import { Panel, LinkRow } from "../design/primitives.jsx";
import { progressColor } from "../lib/progress.js";
import { PalierCard } from "../screens/dashboard/PalierCard.jsx";
import { sayStable } from "../lib/jeffrey.js";

const n0 = (v) => Math.round(v).toLocaleString("fr-FR");
const letter = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "narrow" });
const H = 92;

export function BalanceView({ macros, targets, weight, phase, palier, onApplyPalier, onOpen }) {
  const { cur } = macroAverages(macros);
  const days = dailyKcal(macros, targets, { days: 8, targetHistory: getSync("targetHistory", []) }).slice(0, 7);
  const tdee = tdeeNow({ foodLog: getSync("foodLog", []), overrides: getSync("foodOverrides", {}), macros, weight, targets });
  const spent = tdee.status === "ok" ? tdee.tdee : null;
  const gap = spent != null && cur?.kcal != null ? cur.kcal - spent : null;
  const max = Math.max(...days.map((d) => Math.max(d.kcal ?? 0, d.target ?? 0)), spent ?? 0, 1);
  const y = (v) => Math.round((v / max) * H);
  return (
    <>
      <Panel aria-label="Calories mangées, 7 derniers jours">
        <span className="p-sec">Mangé par jour, 7 derniers jours terminés</span>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: -8 }}>
          <span className="p-num" style={{ fontSize: 44, letterSpacing: "-0.04em", lineHeight: 1.1 }}>{cur?.kcal != null ? n0(cur.kcal) : "—"}</span>
          <span style={{ fontSize: 15, color: T.c.text2 }}>kcal</span>
        </div>
        {cur ? (
          <div style={{ position: "relative", paddingTop: 6 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
              {days.map((d) => (
                <div key={d.date} style={{ flex: 1, minWidth: 0, display: "grid", gap: 6, justifyItems: "center" }} aria-label={`${d.date} : ${d.kcal != null ? `${n0(d.kcal)} kcal` : "rien de noté"}`}>
                  <div style={{ height: H, width: "100%", display: "flex", alignItems: "flex-end" }}>
                    <div style={{ width: "100%", height: d.kcal != null ? Math.max(4, y(d.kcal)) : 4, borderRadius: 8, background: d.kcal == null ? T.c.raised : d.kcal > d.target ? progressColor(d.kcal, d.target, "limit") : T.c.accent }} />
                  </div>
                  <span style={{ fontSize: 13, color: T.c.text2, textTransform: "uppercase" }}>{letter(d.date)}</span>
                </div>
              ))}
            </div>
            {spent != null && <div aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, top: 6 + H - y(spent), borderTop: `2px dashed ${T.c.text2}` }} />}
          </div>
        ) : <div className="p-sec">{sayStable("noData")}</div>}
        {spent != null && <span className="p-sec">Trait : ta dépense, {n0(spent)} kcal par jour.</span>}
        {gap != null && (
          <div style={{ fontSize: 15, lineHeight: 1.4 }}>
            {Math.abs(gap) < 25 ? "Tu manges autant que tu dépenses." : <>Tu manges <b className="p-num">{n0(Math.abs(gap))} kcal</b> de {gap < 0 ? "moins" : "plus"} que tu ne dépenses.</>}
          </div>
        )}
      </Panel>
      <LinkRow title="Dépense en détail" note={spent != null ? "Estimation, semaines, fenêtres, recomposition" : tdee.reason ?? "Pas encore assez de données"} value={spent != null ? n0(spent) : null} onClick={() => onOpen("depense")} />
      <LinkRow title="Calories en détail" note="Semaines, macros, 21 jours, repas, régularité" onClick={() => onOpen("calories")} />
      {PHASES[phase]?.noTarget && palier?.result && <PalierCard palier={palier} targets={targets} weight={weight} macros={macros} onApply={onApplyPalier} />}
    </>
  );
}
